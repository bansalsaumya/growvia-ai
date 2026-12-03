import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { buildMetaAuthUrl, isMetaConfigured } from "@/lib/social/meta";
import { signOAuthState } from "@/lib/social/crypto";
import type { LoginMethod } from "@/types/social";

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
    const methodParam = req.nextUrl.searchParams.get("method");
    const method: LoginMethod =
      methodParam === "instagram_login" ? "instagram_login" : "facebook_login";

    if (!brandId) {
      return NextResponse.json(
        { error: "brandId query parameter is required." },
        { status: 400 }
      );
    }

    // Verify brand ownership
    const { data: brand } = await supabase
      .from("brands")
      .select("id")
      .eq("id", brandId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    if (!isMetaConfigured()) {
      const baseUrl = process.env.APP_BASE_URL || req.nextUrl.origin;
      return NextResponse.redirect(
        `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(
          "Meta Developer App credentials (META_APP_ID, META_APP_SECRET, META_REDIRECT_URI) are not configured yet."
        )}`
      );
    }

    const state = signOAuthState({
      ownerId: user.id,
      brandId,
      method,
      nonce: crypto.randomUUID(),
    });

    const authUrl = buildMetaAuthUrl({ method, state });
    return NextResponse.redirect(authUrl);
  } catch (err) {
    const baseUrl = process.env.APP_BASE_URL || req.nextUrl.origin;
    const msg = err instanceof Error ? err.message : "Failed to start Meta OAuth";
    return NextResponse.redirect(
      `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(msg)}`
    );
  }
}

