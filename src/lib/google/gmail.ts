import { google } from "googleapis";
import * as cheerio from "cheerio";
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

type GmailPayloadPart = {
  mimeType?: string | null;
  body?: { data?: string | null };
  parts?: GmailPayloadPart[];
};

function findPartBody(
  parts: GmailPayloadPart[] | undefined,
  mimeType: string
): string | null {
  if (!parts) return null;
  for (const part of parts) {
    if (part.mimeType === mimeType && part.body?.data) {
      return Buffer.from(part.body.data, "base64url").toString("utf-8");
    }
    if (part.parts) {
      const nested = findPartBody(part.parts, mimeType);
      if (nested) return nested;
    }
  }
  return null;
}

function decodeBody(payload: GmailPayloadPart): string {
  if (payload.body?.data) {
    const raw = Buffer.from(payload.body.data, "base64url").toString("utf-8");
    if (payload.mimeType === "text/html") {
      return cheerio.load(raw).text().replace(/\s+/g, " ").trim();
    }
    return raw;
  }
  const plain = findPartBody(payload.parts, "text/plain");
  if (plain) return plain;

  const html = findPartBody(payload.parts, "text/html");
  if (html) {
    return cheerio.load(html).text().replace(/\s+/g, " ").trim();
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

