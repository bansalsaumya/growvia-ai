import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { decryptToken } from "@/lib/social/crypto";
import { getUserSettings } from "@/lib/settings";
import { generateAIJson } from "@/lib/ai/provider";
import { z } from "zod";

const GRAPH_VERSION = process.env.META_GRAPH_API_VERSION || "v22.0";

const commentAnalysisSchema = z.object({
  category: z.enum([
    "product_enquiry",
    "price_enquiry",
    "general_question",
    "positive_feedback",
    "complaint",
    "spam",
    "other",
  ]),
  is_business_enquiry: z.boolean(),
  suggested_reply: z.string(),
});

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const brandId = req.nextUrl.searchParams.get("brandId");
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const [commentsRes, enquiriesRes] = await Promise.all([
      supabase
        .from("social_comments")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("social_enquiries")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("captured_at", { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      comments: commentsRes.data ?? [],
      enquiries: enquiriesRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load comments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { action, brandId, commentId, replyText } = body;
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const admin = createServiceRoleClient();
    const { data: igAccount } = await admin
      .from("social_accounts")
      .select("*")
      .eq("owner_id", user.id)
      .eq("brand_id", brandId)
      .eq("platform", "instagram")
      .eq("connection_status", "connected")
      .maybeSingle();

    if (!igAccount) {
      return NextResponse.json(
        {
          error:
            "No connected Instagram account found. Connect Instagram in Connected Accounts first.",
        },
        { status: 400 }
      );
    }

    const { data: cred } = await admin
      .from("social_account_credentials")
      .select("access_token_encrypted")
      .eq("social_account_id", igAccount.id)
      .single();

    if (!cred?.access_token_encrypted) {
      return NextResponse.json(
        { error: "OAuth token missing. Please reauthorize." },
        { status: 401 }
      );
    }

    const accessToken = decryptToken(cred.access_token_encrypted);
    const host =
      igAccount.login_method === "instagram_login"
        ? "https://graph.instagram.com"
        : "https://graph.facebook.com";

    if (action === "reply") {
      if (!commentId || !replyText) {
        return NextResponse.json(
          { error: "commentId and replyText are required" },
          { status: 400 }
        );
      }
      const { data: commentRow } = await supabase
        .from("social_comments")
        .select("*")
        .eq("id", commentId)
        .eq("owner_id", user.id)
        .single();

      if (!commentRow) {
        return NextResponse.json({ error: "Comment not found" }, { status: 404 });
      }

      const resp = await fetch(
        `${host}/${GRAPH_VERSION}/${commentRow.external_comment_id}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: replyText,
            access_token: accessToken,
          }),
        }
      );
      const json = await resp.json();
      if (!resp.ok || json.error) {
        return NextResponse.json(
          { error: json.error?.message || "Failed to send comment reply" },
          { status: 400 }
        );
      }

      await supabase
        .from("social_comments")
        .update({ reply_status: "sent", suggested_reply: replyText })
        .eq("id", commentRow.id);

      return NextResponse.json({ ok: true });
    }

    if (action === "sync") {
      const [brandRes, brainRes, postsRes, settings] = await Promise.all([
        supabase
          .from("brands")
          .select("*")
          .eq("id", brandId)
          .eq("owner_id", user.id)
          .single(),
        supabase
          .from("brand_knowledge")
          .select("*")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId)
          .maybeSingle(),
        supabase
          .from("social_posts")
          .select("external_post_id")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId)
          .limit(10),
        getUserSettings(user.id),
      ]);

      const posts = postsRes.data ?? [];
      let synced = 0;
      let enquiriesCaptured = 0;

      for (const p of posts) {
        const cResp = await fetch(
          `${host}/${GRAPH_VERSION}/${p.external_post_id}/comments?fields=id,text,username,timestamp&limit=20&access_token=${encodeURIComponent(
            accessToken
          )}`
        );
        if (!cResp.ok) continue;
        const cJson = await cResp.json();
        const items = Array.isArray(cJson.data) ? cJson.data : [];

        for (const item of items) {
          if (!item.id || !item.text) continue;
          const { data: existing } = await supabase
            .from("social_comments")
            .select("id")
            .eq("brand_id", brandId)
            .eq("platform", "instagram")
            .eq("external_comment_id", String(item.id))
            .maybeSingle();
          if (existing) continue;

          const aiRes = await generateAIJson(
            {
              provider: settings.ai_provider,
              systemPrompt: `Classify this Instagram comment for ${brandRes.data?.business_name || "the brand"} and draft a helpful reply using brand knowledge. Never invent phone numbers or emails.`,
              userPrompt: JSON.stringify({
                comment_text: item.text,
                username: item.username || "",
                brand_contact: brandRes.data?.contact_number || "",
                brand_knowledge: brainRes.data ?? null,
              }),
              temperature: 0.3,
              maxTokens: 400,
            },
            commentAnalysisSchema
          );

          await supabase.from("social_comments").insert({
            owner_id: user.id,
            brand_id: brandId,
            platform: "instagram",
            external_comment_id: String(item.id),
            external_post_id: p.external_post_id,
            author_username: String(item.username || ""),
            comment_text: String(item.text),
            category: aiRes.data.category,
            suggested_reply: aiRes.data.suggested_reply,
            reply_status: "pending",
            commented_at: item.timestamp || new Date().toISOString(),
          });
          synced++;

          if (aiRes.data.is_business_enquiry) {
            // Capture genuine business enquiry into Growvia Leads CRM (without inventing email/phone)
            const handle = item.username ? `@${item.username}` : "Instagram User";
            const { data: leadRow } = await supabase
              .from("leads")
              .insert({
                owner_id: user.id,
                business_name: `${handle} (IG Enquiry)`,
                industry: brandRes.data?.industry || "Social Enquiry",
                country: "India",
                city: brandRes.data?.location || "",
                instagram_url: item.username
                  ? `https://www.instagram.com/${item.username}/`
                  : null,
                source_url: `https://www.instagram.com/p/${p.external_post_id}/`,
                verification_status: "partial",
                website_status: "no_website",
                lead_score: 70,
                lead_status: "interested",
                assigned_agent: "social_manager",
                notes: `Brand: ${brandRes.data?.business_name}\nEnquiry: ${item.text}`,
              })
              .select("id")
              .maybeSingle();

            await supabase.from("social_enquiries").insert({
              owner_id: user.id,
              brand_id: brandId,
              lead_id: leadRow?.id ?? null,
              source_platform: "instagram",
              source_post_ref: p.external_post_id,
              author_handle: handle,
              enquiry_message: String(item.text),
              followup_status: "new",
            });
            enquiriesCaptured++;
          }
        }
      }

      return NextResponse.json({ ok: true, synced, enquiriesCaptured });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Comments sync failed" },
      { status: 500 }
    );
  }
}
