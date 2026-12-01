import { google } from "googleapis";
import { createServiceRoleClient } from "@/lib/supabase/server";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
];

export function createGoogleOAuthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Google OAuth credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI) are not configured."
    );
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function getGoogleAuthUrl(state: string) {
  const oauth2Client = createGoogleOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES,
    state,
  });
}

export async function getAuthorizedGoogleClient(ownerId: string) {
  const admin = createServiceRoleClient();
  const { data: tokenRow, error } = await admin
    .from("google_oauth_tokens")
    .select("*")
    .eq("owner_id", ownerId)
    .single();

  if (error || !tokenRow || !tokenRow.refresh_token) {
    throw new Error(
      "Google account is not connected. Please authorize Gmail and Calendar in Settings."
    );
  }

  const oauth2Client = createGoogleOAuthClient();
  oauth2Client.setCredentials({
    access_token: tokenRow.access_token ?? undefined,
    refresh_token: tokenRow.refresh_token,
    expiry_date: tokenRow.expiry_date ?? undefined,
  });

  oauth2Client.on("tokens", async (tokens) => {
    const updatePayload: Record<string, unknown> = {};
    if (tokens.access_token) updatePayload.access_token = tokens.access_token;
    if (tokens.refresh_token) updatePayload.refresh_token = tokens.refresh_token;
    if (tokens.expiry_date) updatePayload.expiry_date = tokens.expiry_date;

    if (Object.keys(updatePayload).length > 0) {
      await admin
        .from("google_oauth_tokens")
        .update(updatePayload)
        .eq("owner_id", ownerId);
    }
  });

  return {
    oauth2Client,
    googleEmail: tokenRow.google_email as string | null,
  };
}

