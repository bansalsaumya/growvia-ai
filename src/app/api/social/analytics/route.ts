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
    if (!brandId) {
      return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    }

    const range = req.nextUrl.searchParams.get("range") || "30d";
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");

    const now = new Date();
    let startDate = new Date(now);
    if (range === "7d") startDate.setDate(now.getDate() - 7);
    else if (range === "90d") startDate.setDate(now.getDate() - 90);
    else if (range === "custom" && fromParam) startDate = new Date(fromParam);
    else startDate.setDate(now.getDate() - 30);

    const endDate = range === "custom" && toParam ? new Date(toParam) : now;
    const fromStr = startDate.toISOString().slice(0, 10);
    const toStr = endDate.toISOString().slice(0, 10);

    const [accountsRes, metricsRes, postsRes] = await Promise.all([
      supabase
        .from("social_accounts")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId),
      supabase
        .from("social_media_metrics")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .gte("metric_date", fromStr)
        .lte("metric_date", toStr)
        .order("metric_date", { ascending: true }),
      supabase
        .from("social_posts")
        .select("*")
        .eq("owner_id", user.id)
        .eq("brand_id", brandId)
        .order("published_at", { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      accounts: accountsRes.data ?? [],
      metrics: metricsRes.data ?? [],
      posts: postsRes.data ?? [],
      dateRange: { from: fromStr, to: toStr },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load analytics" },
      { status: 500 }
    );
  }
}

