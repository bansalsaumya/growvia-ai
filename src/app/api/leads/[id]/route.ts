import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const updateLeadSchema = z.object({
  lead_status: z
    .enum([
      "new",
      "audited",
      "draft_ready",
      "contacted",
      "replied",
      "interested",
      "meeting_booked",
      "proposal_sent",
      "converted",
      "not_interested",
      "do_not_contact",
    ])
    .optional(),
  notes: z.string().max(5000).optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [leadRes, auditsRes, messagesRes, convsRes, followupsRes, proposalsRes, meetingsRes] =
      await Promise.all([
        supabase
          .from("leads")
          .select("*")
          .eq("id", id)
          .eq("owner_id", user.id)
          .single(),
        supabase
          .from("audits")
          .select("*")
          .eq("lead_id", id)
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("messages")
          .select("*")
          .eq("lead_id", id)
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("conversations")
          .select("*")
          .eq("lead_id", id)
          .eq("owner_id", user.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("followups")
          .select("*")
          .eq("lead_id", id)
          .eq("owner_id", user.id)
          .order("followup_date", { ascending: true }),
        supabase
          .from("proposals")
          .select("*")
          .eq("lead_id", id)
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("meetings")
          .select("*")
          .eq("lead_id", id)
          .eq("owner_id", user.id)
          .order("meeting_date", { ascending: true }),
      ]);

    if (leadRes.error || !leadRes.data) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({
      lead: leadRes.data,
      audits: auditsRes.data ?? [],
      messages: messagesRes.data ?? [],
      conversations: convsRes.data ?? [],
      followups: followupsRes.data ?? [],
      proposals: proposalsRes.data ?? [],
      meetings: meetingsRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load lead" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = updateLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("leads")
      .update(parsed.data)
      .eq("id", id)
      .eq("owner_id", user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // If marked do_not_contact and has email, add to suppression list
    if (parsed.data.lead_status === "do_not_contact" && data.email) {
      await supabase.from("suppression_list").upsert(
        {
          owner_id: user.id,
          email: data.email.toLowerCase(),
          reason: "marked_do_not_contact",
        },
        { onConflict: "owner_id,email" }
      );
    }

    return NextResponse.json({ lead: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update lead" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { error } = await supabase
      .from("leads")
      .delete()
      .eq("id", id)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete lead" },
      { status: 500 }
    );
  }
}

