import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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

    const envStatus = {
      metaConfigured: Boolean(
        process.env.META_APP_ID &&
          process.env.META_APP_SECRET &&
          process.env.META_REDIRECT_URI
      ),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      storageConfigured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      encryptionConfigured: Boolean(process.env.SOCIAL_TOKEN_ENCRYPTION_KEY),
      videoWorkerConfigured: Boolean(process.env.VIDEO_WORKER_URL),
      externalVideoApiConfigured: Boolean(process.env.VIDEO_GENERATION_API_KEY),
    };

    if (!brandId) {
      return NextResponse.json({
        envStatus,
        brandSummary: null,
      });
    }

    const [accountsRes, brainRes, ideasRes, draftsRes, jobsRes, enquiriesRes] =
      await Promise.all([
        supabase
          .from("social_accounts")
          .select("id, platform, connection_status, username, followers_count, last_synced_at")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId),
        supabase
          .from("brand_knowledge")
          .select("id, is_approved, last_analyzed_at")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId)
          .maybeSingle(),
        supabase
          .from("content_ideas")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", user.id)
          .eq("brand_id", brandId),
        supabase
          .from("content_drafts")
          .select("id, approval_status")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId),
        supabase
          .from("publishing_jobs")
          .select("id, job_status")
          .eq("owner_id", user.id)
          .eq("brand_id", brandId),
        supabase
          .from("social_enquiries")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", user.id)
          .eq("brand_id", brandId),
      ]);

    const accounts = accountsRes.data ?? [];
    const drafts = draftsRes.data ?? [];
    const jobs = jobsRes.data ?? [];

    return NextResponse.json({
      envStatus,
      brandSummary: {
        accounts,
        hasConnectedAccount: accounts.some(
          (a) => a.connection_status === "connected"
        ),
        hasBrandBrain: Boolean(brainRes.data),
        brandBrainApproved: Boolean(brainRes.data?.is_approved),
        ideasCount: ideasRes.count ?? 0,
        pendingApprovals: drafts.filter(
          (d) => d.approval_status === "ready_for_review"
        ).length,
        scheduledCount: jobs.filter((j) => j.job_status === "queued").length,
        publishedCount: jobs.filter((j) => j.job_status === "published").length,
        enquiriesCount: enquiriesRes.count ?? 0,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load status" },
      { status: 500 }
    );
  }
}

