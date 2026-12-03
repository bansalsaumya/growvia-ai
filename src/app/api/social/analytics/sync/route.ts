import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { decryptToken } from "@/lib/social/crypto";
import { fetchInstagramMediaAndInsights } from "@/lib/social/meta";
import type { LoginMethod } from "@/types/social";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { brandId } = await req.json();
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const { data: igAccount } = await supabase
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
            "No connected Instagram account found for this brand. Connect Instagram in Connected Accounts first.",
        },
        { status: 400 }
      );
    }

    const admin = createServiceRoleClient();
    const { data: cred } = await admin
      .from("social_account_credentials")
      .select("access_token_encrypted")
      .eq("social_account_id", igAccount.id)
      .eq("owner_id", user.id)
      .single();

    if (!cred?.access_token_encrypted) {
      return NextResponse.json(
        { error: "Access credentials missing. Please reauthorize in Connected Accounts." },
        { status: 401 }
      );
    }

    const accessToken = decryptToken(cred.access_token_encrypted);
    const method = (igAccount.login_method || "facebook_login") as LoginMethod;

    const { media, accountInsights } = await fetchInstagramMediaAndInsights({
      igUserId: igAccount.account_id,
      accessToken,
      method,
    });

    for (const item of media) {
      await admin.from("social_posts").upsert(
        {
          owner_id: user.id,
          brand_id: brandId,
          social_account_id: igAccount.id,
          platform: "instagram",
          external_post_id: item.id,
          media_type: item.media_type,
          media_product_type: item.media_product_type,
          caption: item.caption,
          permalink: item.permalink,
          thumbnail_url: item.thumbnail_url,
          published_at: item.timestamp,
          reach: item.reach,
          views: item.views,
          likes: item.like_count,
          comments_count: item.comments_count,
          shares: item.shares,
          saves: item.saves,
        },
        { onConflict: "brand_id,platform,external_post_id" }
      );
    }

    const totalLikes = media.reduce((acc, m) => acc + (m.like_count ?? 0), 0);
    const totalComments = media.reduce(
      (acc, m) => acc + (m.comments_count ?? 0),
      0
    );
    const totalShares = media.reduce((acc, m) => acc + (m.shares ?? 0), 0);
    const totalSaves = media.reduce((acc, m) => acc + (m.saves ?? 0), 0);
    const totalEngagement = totalLikes + totalComments + totalShares + totalSaves;

    const today = new Date().toISOString().slice(0, 10);
    await admin.from("social_media_metrics").upsert(
      {
        owner_id: user.id,
        brand_id: brandId,
        social_account_id: igAccount.id,
        metric_date: today,
        followers_count: igAccount.followers_count,
        reach: accountInsights.reach,
        views: accountInsights.views,
        engagement: totalEngagement,
        likes: totalLikes,
        comments: totalComments,
        shares: totalShares,
        saves: totalSaves,
        profile_views: accountInsights.profile_views,
        website_clicks: accountInsights.website_clicks,
      },
      { onConflict: "social_account_id,metric_date" }
    );

    await admin
      .from("social_accounts")
      .update({ last_synced_at: new Date().toISOString(), last_error: null })
      .eq("id", igAccount.id);

    return NextResponse.json({
      ok: true,
      syncedPosts: media.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Analytics sync failed" },
      { status: 500 }
    );
  }
}

