import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const suppressSchema = z.object({
  email: z.string().email(),
  reason: z.string().min(1).max(200).default("manual_opt_out"),
});

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [messagesRes, logsRes, repliesRes, suppressionRes] = await Promise.all([
      supabase
        .from("messages")
        .select("*, leads(business_name, email, lead_status)")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(60),
      supabase
        .from("email_logs")
        .select("*, leads(business_name)")
        .eq("owner_id", user.id)
        .order("sent_at", { ascending: false, nullsFirst: false })
        .limit(60),
      supabase
        .from("conversations")
        .select("*, leads(business_name, email)")
        .eq("owner_id", user.id)
        .eq("sender_type", "lead")
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("suppression_list")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    return NextResponse.json({
      messages: messagesRes.data ?? [],
      emailLogs: logsRes.data ?? [],
      replies: repliesRes.data ?? [],
      suppressionList: suppressionRes.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load email center" },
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
    const parsed = suppressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("suppression_list")
      .upsert(
        {
          owner_id: user.id,
          email: parsed.data.email.toLowerCase(),
          reason: parsed.data.reason,
        },
        { onConflict: "owner_id,email" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ entry: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add suppression" },
      { status: 500 }
    );
  }
}

