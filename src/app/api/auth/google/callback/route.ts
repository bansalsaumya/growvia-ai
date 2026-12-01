import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { createGoogleOAuthClient } from "@/lib/google/oauth";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const errorParam = searchParams.get("error");
  const settingsUrl = new URL("/settings", request.url);

  if (errorParam) {
    settingsUrl.searchParams.set("google_error", errorParam);
    return NextResponse.redirect(settingsUrl);
  }

  const savedState = request.cookies.get("google_oauth_state")?.value;
  if (!code || !state || !savedState || state !== savedState) {
    settingsUrl.searchParams.set("google_error", "Invalid OAuth state.");
    return NextResponse.redirect(settingsUrl);
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const oauth2Client = createGoogleOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
    const userInfo = await oauth2.userinfo.get();
    const googleEmail = userInfo.data.email ?? null;

    const admin = createServiceRoleClient();
    const payload: Record<string, unknown> = {
      owner_id: user.id,
      google_email: googleEmail,
      access_token: tokens.access_token ?? null,
      expiry_date: tokens.expiry_date ?? null,
      scope: tokens.scope ?? null,
    };
    if (tokens.refresh_token) {
      payload.refresh_token = tokens.refresh_token;
    }

    const { error: upsertErr } = await admin
      .from("google_oauth_tokens")
      .upsert(payload, { onConflict: "owner_id" });

    if (upsertErr) {
      throw new Error(`Failed to save Google tokens: ${upsertErr.message}`);
    }

    const response = NextResponse.redirect(
      new URL("/settings?google_connected=1", request.url)
    );
    response.cookies.delete("google_oauth_state");
    return response;
  } catch (err) {
    settingsUrl.searchParams.set(
      "google_error",
      err instanceof Error ? err.message : "OAuth callback failed"
    );
    return NextResponse.redirect(settingsUrl);
  }
}

