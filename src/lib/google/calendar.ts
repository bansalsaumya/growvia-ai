import { google } from "googleapis";
import { getAuthorizedGoogleClient } from "@/lib/google/oauth";

export async function getCalendarBusySlots(
  ownerId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<Array<{ start: string; end: string }>> {
  const { oauth2Client } = await getAuthorizedGoogleClient(ownerId);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  const res = await calendar.freebusy.query({
    requestBody: {
      timeMin: timeMinIso,
      timeMax: timeMaxIso,
      items: [{ id: "primary" }],
    },
  });

  const busy = res.data.calendars?.primary?.busy ?? [];
  return busy
    .filter((b) => b.start && b.end)
    .map((b) => ({ start: b.start!, end: b.end! }));
}

export async function createCalendarMeeting(params: {
  ownerId: string;
  summary: string;
  description: string;
  startTimeIso: string;
  durationMinutes?: number;
  attendeeEmail?: string | null;
}): Promise<{ eventId: string; htmlLink: string | null }> {
  const { oauth2Client } = await getAuthorizedGoogleClient(params.ownerId);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  const start = new Date(params.startTimeIso);
  const end = new Date(
    start.getTime() + (params.durationMinutes ?? 30) * 60 * 1000
  );

  const attendees = params.attendeeEmail
    ? [{ email: params.attendeeEmail }]
    : undefined;

  const event = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: params.summary,
      description: params.description,
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
      attendees,
    },
  });

  return {
    eventId: event.data.id || "",
    htmlLink: event.data.htmlLink || null,
  };
}

