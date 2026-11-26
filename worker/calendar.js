/* A subscribable calendar feed of the school's events. Times are written as
   floating local wall-clock values, matching the per-event downloads, so a
   parent in any timezone sees the same school times. */

const pad2 = (value) => String(value).padStart(2, "0");

const clean = (value) =>
  String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/[;,]/g, (match) => `\\${match}`)
    .replace(/\r?\n/g, "\\n");

function parts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(value || ""));
  if (!match) return null;
  return { date: `${match[1]}${match[2]}${match[3]}`, time: match[4] ? `${match[4]}${match[5]}00` : null };
}

const stamp = (date) =>
  `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;

export function buildCalendar(events, origin) {
  const now = stamp(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Junior High School Masvingo//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Junior High School Masvingo events",
    "X-WR-TIMEZONE:Africa/Harare",
  ];

  for (const event of events) {
    const start = parts(event.starts_at);
    if (!start) continue;
    const allDay = !start.time;
    const end = parts(event.ends_at);
    lines.push(
      "BEGIN:VEVENT",
      `UID:jhs-event-${event.id}@juniorhighschool.ac.zw`,
      `DTSTAMP:${now}`,
      `${allDay ? "DTSTART;VALUE=DATE" : "DTSTART"}:${allDay ? start.date : `${start.date}T${start.time}`}`,
    );
    if (end) {
      const endAllDay = !end.time;
      lines.push(`${allDay || endAllDay ? "DTEND;VALUE=DATE" : "DTEND"}:${endAllDay ? end.date : `${end.date}T${end.time}`}`);
    }
    lines.push(`SUMMARY:${clean(event.title || "School event")}`);
    if (event.location) lines.push(`LOCATION:${clean(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${clean(event.description)}`);
    lines.push(`URL:${origin}/events`, "END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
