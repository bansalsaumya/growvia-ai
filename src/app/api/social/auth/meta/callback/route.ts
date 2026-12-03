import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { encryptToken, verifyOAuthState } from "@/lib/social/crypto";
import {
  exchangeMetaCodeForToken,
  FACEBOOK_LOGIN_SCOPES,
  fetchMetaConnectedProfiles,
  INSTAGRAM_LOGIN_SCOPES,
} from "@/lib/social/meta";
import type { LoginMethod } from "@/types/social";

export async function GET(req: NextRequest) {
  const baseUrl = process.env.APP_BASE_URL || req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError =
    req.nextUrl.searchParams.get("error_description") ||
    req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(oauthError)}`
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(
        "Missing OAuth code or state parameter."
      )}`
    );
  }

  const parsedState = verifyOAuthState(state);
  if (!parsedState || !parsedState.ownerId || !parsedState.brandId) {
    return NextResponse.redirect(
      `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(
        "Invalid or tampered OAuth state."
      )}`
    );
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.id !== parsedState.ownerId) {
      return NextResponse.redirect(
        `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(
          "Session mismatch. Please log in and try again."
        )}`
      );
    }

    const method: LoginMethod =
      parsedState.method === "instagram_login"
        ? "instagram_login"
        : "facebook_login";

    const { accessToken, expiresInSeconds } = await exchangeMetaCodeForToken({
      code,
      method,
    });
    const expiresAt = new Date(
      Date.now() + expiresInSeconds * 1000
    ).toISOString();

    const profiles = await fetchMetaConnectedProfiles({ accessToken, method });
    const admin = createServiceRoleClient();
    const scopes =
      method === "instagram_login"
        ? INSTAGRAM_LOGIN_SCOPES
        : FACEBOOK_LOGIN_SCOPES;

    if (profiles.instagram) {
      const { data: savedIg, error: igErr } = await admin
        .from("social_accounts")
        .upsert(
          {
            owner_id: user.id,
            brand_id: parsedState.brandId,
            platform: "instagram",
            login_method: method,
            account_id: profiles.instagram.id,
            account_name: profiles.instagram.name,
            username: profiles.instagram.username,
            account_type: profiles.instagram.accountType,
            profile_picture_url: profiles.instagram.profilePictureUrl,
            followers_count: profiles.instagram.followersCount,
            media_count: profiles.instagram.mediaCount,
            granted_scopes: scopes,
            connection_status: "connected",
            token_expires_at: expiresAt,
            last_error: null,
          },
          { onConflict: "brand_id,platform" }
        )
        .select("id")
        .single();

      if (igErr || !savedIg) {
        throw new Error(igErr?.message || "Failed to save Instagram account.");
      }

      const tokenToStore =
        profiles.facebookPage?.pageAccessToken || accessToken;
      await admin.from("social_account_credentials").upsert(
        {
          owner_id: user.id,
          brand_id: parsedState.brandId,
          social_account_id: savedIg.id,
          access_token_encrypted: encryptToken(tokenToStore),
          expires_at: expiresAt,
        },
        { onConflict: "social_account_id" }
      );
    }

    if (profiles.facebookPage) {
      const { data: savedFb, error: fbErr } = await admin
        .from("social_accounts")
        .upsert(
          {
            owner_id: user.id,
            brand_id: parsedState.brandId,
            platform: "facebook",
            login_method: "facebook_login",
            account_id: profiles.facebookPage.id,
            account_name: profiles.facebookPage.name,
            username: profiles.facebookPage.name,
            account_type: "PAGE",
            followers_count: profiles.facebookPage.followersCount,
            granted_scopes: FACEBOOK_LOGIN_SCOPES,
            connection_status: "connected",
            token_expires_at: expiresAt,
            last_error: null,
          },
          { onConflict: "brand_id,platform" }
        )
        .select("id")
        .single();

      if (!fbErr && savedFb) {
        const fbToken =
          profiles.facebookPage.pageAccessToken || accessToken;
        await admin.from("social_account_credentials").upsert(
          {
            owner_id: user.id,
            brand_id: parsedState.brandId,
            social_account_id: savedFb.id,
            access_token_encrypted: encryptToken(fbToken),
            expires_at: expiresAt,
          },
          { onConflict: "social_account_id" }
        );
      }
    }

    return NextResponse.redirect(
      `${baseUrl}/social/accounts?meta_connected=1`
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to complete Meta OAuth";
    return NextResponse.redirect(
      `${baseUrl}/social/accounts?meta_error=${encodeURIComponent(msg)}`
    );
  }
}

