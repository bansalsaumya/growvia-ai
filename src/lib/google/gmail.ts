import { google } from "googleapis";
import { getAuthorizedGoogleClient } from "@/lib/google/oauth";

function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sendGmailMessage(params: {
  ownerId: string;
  to: string;
  subject: string;
  body: string;
  threadId?: string | null;
}): Promise<{ messageId: string; threadId: string | null }> {
  const { oauth2Client, googleEmail } = await getAuthorizedGoogleClient(
    params.ownerId
  );
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });

  const headers = [
    `From: ${googleEmail || "me"}`,
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    params.body,
  ];

  const raw = encodeBase64Url(headers.join("\r\n"));
  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: {
      raw,
      threadId: params.threadId ?? undefined,
    },
  });

  return {
    messageId: res.data.id || "",
    threadId: res.data.threadId || null,
  };
}

export interface InboxReply {
  messageId: string;
  threadId: string;
  fromEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
}

function extractEmailAddress(headerValue: string): string {
  const match = headerValue.match(/<([^>]+)>/);
  if (match && match[1]) return match[1].trim().toLowerCase();
  return headerValue.trim().toLowerCase();
}

function decodeBody(payload: {
  body?: { data?: string | null };
  parts?: Array<{ mimeType?: string | null; body?: { data?: string | null } }>;
}): string {
  if (payload.body?.data) {
    return Buffer.from(payload.body.data, "base64url").toString("utf-8");
  }
  if (payload.parts) {
    const plain = payload.parts.find((p) => p.mimeType === "text/plain");
    if (plain?.body?.data) {
      return Buffer.from(plain.body.data, "base64url").toString("utf-8");
    }
  }
  return "";
}

export async function fetchRecentInboxMessages(
  ownerId: string,
  maxResults = 15
): Promise<InboxReply[]> {
  const { oauth2Client, googleEmail } = await getAuthorizedGoogleClient(ownerId);
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });

  const listRes = await gmail.users.messages.list({
    userId: "me",
    q: "in:inbox -from:me",
    maxResults,
  });

  const messages = listRes.data.messages ?? [];
  const results: InboxReply[] = [];

  for (const item of messages) {
    if (!item.id) continue;
    const detail = await gmail.users.messages.get({
      userId: "me",
      id: item.id,
      format: "full",
    });

    const headers = detail.data.payload?.headers ?? [];
    const fromRaw =
      headers.find((h) => h.name?.toLowerCase() === "from")?.value || "";
    const subject =
      headers.find((h) => h.name?.toLowerCase() === "subject")?.value || "";
    const dateRaw =
      headers.find((h) => h.name?.toLowerCase() === "date")?.value || "";

    const fromEmail = extractEmailAddress(fromRaw);
    if (!fromEmail || (googleEmail && fromEmail === googleEmail.toLowerCase())) {
      continue;
    }

    const body = decodeBody(detail.data.payload ?? {});
    results.push({
      messageId: detail.data.id || item.id,
      threadId: detail.data.threadId || "",
      fromEmail,
      subject,
      body: body.slice(0, 3000),
      receivedAt: dateRaw
        ? new Date(dateRaw).toISOString()
        : new Date().toISOString(),
    });
  }

  return results;
}

