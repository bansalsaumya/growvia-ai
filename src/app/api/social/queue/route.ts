import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publishDraftToMeta } from "@/lib/social/publisher";
import type { SocialPlatform } from "@/types/social";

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

    const [draftsRes, jobsRes] = await Promise.all([
      supabase
        .from("content_drafts")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false }),
      supabase
        .from("publishing_jobs")
        .select("*, content_drafts(title, format)")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("scheduled_for", { ascending: false }),
    ]);

    return NextResponse.json({
      drafts: draftsRes.data ?? [],
      jobs: jobsRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load queue" },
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

    const { action, brandId, draftId, jobId, platform = "instagram", scheduledFor } =
      await req.json();

    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    if (action === "retry" && jobId) {
      const { data: job } = await supabase
        .from("publishing_jobs")
        .select("*, content_drafts(*)")
        .eq("id", jobId)
        .eq("owner_id", user.id)
        .single();

      if (!job || !job.content_drafts) {
        return NextResponse.json({ error: "Job not found" }, { status: 404 });
      }

      try {
        const res = await publishDraftToMeta({
          ownerId: user.id,
          brandId,
          draft: job.content_drafts,
          platform: job.platform as SocialPlatform,
        });

        await supabase
          .from("publishing_jobs")
          .update({
            job_status: "published",
            attempts: (job.attempts || 0) + 1,
            external_post_id: res.externalPostId,
            published_url: res.publishedUrl,
            error_message: null,
          })
          .eq("id", job.id);

        await supabase
          .from("content_drafts")
          .update({
            approval_status: "published",
            published_permalink: res.publishedUrl,
          })
          .eq("id", job.draft_id);

        return NextResponse.json({ ok: true, publishedUrl: res.publishedUrl });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Retry failed";
        await supabase
          .from("publishing_jobs")
          .update({
            job_status: "failed",
            attempts: (job.attempts || 0) + 1,
            error_message: msg,
          })
          .eq("id", job.id);
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    if (!draftId) {
      return NextResponse.json({ error: "draftId is required" }, { status: 400 });
    }

    const { data: draft } = await supabase
      .from("content_drafts")
      .select("*")
      .eq("id", draftId)
      .eq("owner_id", user.id)
      .single();

    if (!draft) {
      return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    }

    if (draft.approval_status !== "approved" && draft.approval_status !== "scheduled") {
      return NextResponse.json(
        { error: "Draft must be explicitly approved before scheduling or publishing." },
        { status: 400 }
      );
    }

    const targetPlatform: SocialPlatform =
      platform === "facebook" ? "facebook" : "instagram";

    if (action === "schedule") {
      const schedIso = scheduledFor
        ? new Date(scheduledFor).toISOString()
        : new Date(Date.now() + 3600000).toISOString();

      const idempotencyKey = `${draft.id}:${targetPlatform}:${schedIso.slice(0, 16)}`;
      const { data: job, error: jobErr } = await supabase
        .from("publishing_jobs")
        .upsert(
          {
            owner_id: user.id,
            brand_id: brandId,
            draft_id: draft.id,
            platform: targetPlatform,
            scheduled_for: schedIso,
            timezone: "Asia/Kolkata",
            job_status: "queued",
            idempotency_key: idempotencyKey,
          },
          { onConflict: "idempotency_key" }
        )
        .select()
        .single();

      if (jobErr) {
        return NextResponse.json({ error: jobErr.message }, { status: 500 });
      }

      await supabase
        .from("content_drafts")
        .update({ approval_status: "scheduled" })
        .eq("id", draft.id);

      return NextResponse.json({ ok: true, job });
    }

    if (action === "publish_now") {
      const idempotencyKey = `${draft.id}:${targetPlatform}:now:${Date.now()}`;
      const { data: job } = await supabase
        .from("publishing_jobs")
        .insert({
          owner_id: user.id,
          brand_id: brandId,
          draft_id: draft.id,
          platform: targetPlatform,
          scheduled_for: new Date().toISOString(),
          timezone: "Asia/Kolkata",
          job_status: "processing",
          attempts: 1,
          idempotency_key: idempotencyKey,
        })
        .select()
        .single();

      try {
        const res = await publishDraftToMeta({
          ownerId: user.id,
          brandId,
          draft,
          platform: targetPlatform,
        });

        if (job) {
          await supabase
            .from("publishing_jobs")
            .update({
              job_status: "published",
              external_post_id: res.externalPostId,
              published_url: res.publishedUrl,
            })
            .eq("id", job.id);
        }

        await supabase
          .from("content_drafts")
          .update({
            approval_status: "published",
            published_permalink: res.publishedUrl,
          })
          .eq("id", draft.id);

        return NextResponse.json({ ok: true, publishedUrl: res.publishedUrl });
      } catch (pubErr) {
        const msg = pubErr instanceof Error ? pubErr.message : "Publishing failed";
        if (job) {
          await supabase
            .from("publishing_jobs")
            .update({ job_status: "failed", error_message: msg })
            .eq("id", job.id);
        }
        await supabase
          .from("content_drafts")
          .update({ approval_status: "failed" })
          .eq("id", draft.id);
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Queue action failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const jobId = req.nextUrl.searchParams.get("jobId");
    if (!jobId) {
      return NextResponse.json({ error: "jobId is required" }, { status: 400 });
    }

    const { error } = await supabase
      .from("publishing_jobs")
      .update({ job_status: "cancelled" })
      .eq("id", jobId)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cancel failed" },
      { status: 500 }
    );
  }
}
