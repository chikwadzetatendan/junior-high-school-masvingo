/* Event fliers: an auto-design engine that composes branded artwork from the
   event details, plus storage for fliers designed here or uploaded by staff.
   Files are delivered by worker/media.js at /media/fliers/<name>. */

import { getSettings, logActivity } from "./db.js";

const NAVY = "#1a2a63";
const NAVY_DEEP = "#101a40";
const GOLD = "#c6a35b";
const GOLD_LIGHT = "#e3cb9b";
const CREAM = "#f7f3e8";
const MUTED = "#c3c9da";

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

const W = 1600;
const H = 1000;
const MAX_BYTES = 5 * 1024 * 1024;
const UPLOAD_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/svg+xml": "svg" };
const STYLES = ["classic", "split", "bold"];
const FLIER_PREFIX = "/media/fliers/";

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
const bad = (message, status = 400) => json({ error: message }, status);
const clean = (value, max = 300) => String(value ?? "").trim().slice(0, max);

const xml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

/* Assets are read once per isolate: a flier design re-uses the same photos. */
const assetCache = new Map();

async function assetDataUrl(env, path) {
  if (!env.ASSETS || !path) return null;
  if (assetCache.has(path)) return assetCache.get(path);
  const pending = (async () => {
    try {
      const response = await env.ASSETS.fetch(new URL(path, "https://school.local"));
      if (!response.ok) return null;
      const type = response.headers.get("content-type") || "image/jpeg";
      return `data:${type.split(";")[0]};base64,${toBase64(await response.arrayBuffer())}`;
    } catch {
      return null;
    }
  })();
  if (assetCache.size > 12) assetCache.clear();
  assetCache.set(path, pending);
  return pending;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

function dateParts(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { day: "", month: "", year: "", weekday: "" };
  return {
    day: String(date.getUTCDate()).padStart(2, "0"),
    month: MONTHS[date.getUTCMonth()],
    year: String(date.getUTCFullYear()),
    weekday: WEEKDAYS[date.getUTCDay()],
  };
}

function timeLabel(value) {
  const match = /T(\d{2}):(\d{2})/.exec(String(value || ""));
  if (!match) return "All day";
  let hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? "pm" : "am";
  hours = hours % 12 || 12;
  return `${hours}${minutes === "00" ? "" : `:${minutes}`}${suffix}`;
}

function wrapLines(text, maxChars, maxLines) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  return lines;
}

function text(x, y, value, options = {}) {
  const {
    size = 24,
    fill = CREAM,
    font = SERIF,
    weight = 400,
    spacing = 0,
    anchor = "start",
    opacity = 1,
  } = options;
  return `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}" opacity="${opacity}">${xml(value)}</text>`;
}

function schoolMark(env) {
  return {
    name: "Junior High School",
    motto: "After Instruction, We Soar",
  };
}

function crestGroup(x, y, radius, dataUrl) {
  const inner = radius * 0.62;
  return `
    <circle cx="${x}" cy="${y}" r="${radius}" fill="${CREAM}" opacity="0.96"/>
    <circle cx="${x}" cy="${y}" r="${radius + 5}" fill="none" stroke="${GOLD}" stroke-width="2" opacity="0.85"/>
    ${
      dataUrl
        ? `<image href="${dataUrl}" x="${x - inner}" y="${y - inner}" width="${inner * 2}" height="${inner * 2}" preserveAspectRatio="xMidYMid meet"/>`
        : text(x, y + radius * 0.22, "JHS", { size: radius * 0.6, fill: NAVY, anchor: "middle" })
    }`;
}

function photoLayer(photo, height = H, y = 0) {
  return photo
    ? `<image href="${photo}" x="0" y="${y}" width="${W}" height="${height}" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="0" y="${y}" width="${W}" height="${height}" fill="${NAVY_DEEP}"/>`;
}

function classicDesign({ event, school, photo, crest }) {
  const date = dateParts(event.starts_at);
  const titleLines = wrapLines(event.title, 25, 2);
  const meta = [
    `${timeLabel(event.starts_at)}${event.ends_at ? ` – ${timeLabel(event.ends_at)}` : ""}`,
    event.location,
  ]
    .filter(Boolean)
    .join("   ·   ");

  return `
    <defs>
      <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${NAVY_DEEP}" stop-opacity="0.72"/>
        <stop offset="42%" stop-color="${NAVY_DEEP}" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="${NAVY_DEEP}" stop-opacity="0.55"/>
      </linearGradient>
      <linearGradient id="band" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${NAVY}" stop-opacity="0.97"/>
        <stop offset="100%" stop-color="${NAVY_DEEP}" stop-opacity="0.94"/>
      </linearGradient>
    </defs>
    ${photoLayer(photo)}
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#shade)"/>
    ${crestGroup(110, 112, 52, crest)}
    ${text(190, 104, school.name.toUpperCase(), { size: 32, font: SANS, weight: 700, spacing: 7 })}
    ${text(192, 146, school.motto, { size: 21, fill: MUTED, opacity: 0.9 })}
    <rect x="0" y="628" width="${W}" height="372" fill="url(#band)"/>
    <rect x="0" y="628" width="${W}" height="6" fill="${GOLD}"/>
    ${text(96, 700, date.weekday, { size: 19, font: SANS, weight: 700, spacing: 6, fill: GOLD })}
    ${text(92, 872, date.day, { size: 180, fill: CREAM })}
    ${text(98, 924, `${date.month} ${date.year}`, { size: 26, font: SANS, weight: 700, spacing: 7, fill: GOLD_LIGHT })}
    <rect x="398" y="700" width="2" height="230" fill="${GOLD}" opacity="0.45"/>
    ${titleLines
      .map((line, index) => text(452, 762 + index * 70, line, { size: 60, fill: CREAM }))
      .join("")}
    ${text(454, 930, meta, { size: 25, font: SANS, fill: GOLD_LIGHT })}
  `;
}

function splitDesign({ event, school, photo, crest }) {
  const date = dateParts(event.starts_at);
  const titleLines = wrapLines(event.title, 19, 3);
  const venueLines = wrapLines(event.location, 30, 2);
  const when = `${timeLabel(event.starts_at)}${event.ends_at ? ` – ${timeLabel(event.ends_at)}` : ""}`;

  return `
    <defs>
      <linearGradient id="splitShade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${NAVY_DEEP}" stop-opacity="0.55"/>
        <stop offset="25%" stop-color="${NAVY_DEEP}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${W}" height="${H}" fill="${CREAM}"/>
    ${
      photo
        ? `<image href="${photo}" x="660" y="0" width="940" height="${H}" preserveAspectRatio="xMidYMid slice"/>`
        : `<rect x="660" y="0" width="940" height="${H}" fill="${NAVY_DEEP}"/>`
    }
    <rect x="660" y="0" width="940" height="${H}" fill="url(#splitShade)"/>
    <rect x="0" y="0" width="660" height="${H}" fill="${NAVY}"/>
    <rect x="657" y="0" width="6" height="${H}" fill="${GOLD}"/>
    ${crestGroup(108, 112, 46, crest)}
    ${text(174, 100, school.name.toUpperCase(), { size: 27, font: SANS, weight: 700, spacing: 5, fill: CREAM })}
    ${text(176, 136, school.motto, { size: 18, fill: MUTED })}
    <rect x="84" y="208" width="76" height="3" fill="${GOLD}"/>
    ${text(84, 268, "UPCOMING EVENT", { size: 19, font: SANS, weight: 700, spacing: 6, fill: GOLD })}
    ${text(74, 476, date.day, { size: 190, fill: CREAM })}
    ${text(84, 536, `${date.month} ${date.year}`, { size: 28, font: SANS, weight: 700, spacing: 7, fill: GOLD_LIGHT })}
    ${text(84, 578, date.weekday, { size: 18, font: SANS, weight: 700, spacing: 5, fill: MUTED })}
    ${titleLines.map((line, index) => text(84, 664 + index * 58, line, { size: 48, fill: CREAM })).join("")}
    ${text(84, 880, when, { size: 24, font: SANS, weight: 700, fill: GOLD_LIGHT })}
    ${venueLines.map((line, index) => text(84, 916 + index * 30, line, { size: 22, font: SANS, fill: MUTED })).join("")}
  `;
}

function boldDesign({ event, school, photo, crest }) {
  const date = dateParts(event.starts_at);
  const titleLines = wrapLines(event.title, 21, 2);
  const meta = [
    `${timeLabel(event.starts_at)}${event.ends_at ? ` – ${timeLabel(event.ends_at)}` : ""}`,
    event.location,
  ]
    .filter(Boolean)
    .join("   ·   ");

  return `
    <defs>
      <linearGradient id="topShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${NAVY_DEEP}" stop-opacity="0.8"/>
        <stop offset="55%" stop-color="${NAVY_DEEP}" stop-opacity="0.05"/>
      </linearGradient>
    </defs>
    ${photoLayer(photo)}
    <rect x="0" y="0" width="${W}" height="620" fill="url(#topShade)"/>
    ${crestGroup(108, 108, 45, crest)}
    ${text(174, 96, school.name.toUpperCase(), { size: 27, font: SANS, weight: 700, spacing: 6, fill: CREAM })}
    ${text(176, 132, "UPCOMING EVENT", { size: 18, font: SANS, weight: 700, spacing: 6, fill: GOLD })}
    <rect x="0" y="610" width="${W}" height="390" fill="${CREAM}"/>
    <rect x="0" y="610" width="${W}" height="6" fill="${GOLD}"/>
    ${text(84, 912, date.day, { size: 210, fill: GOLD })}
    ${text(96, 958, `${date.month} ${date.year}`, { size: 26, font: SANS, weight: 700, spacing: 7, fill: NAVY })}
    ${titleLines.map((line, index) => text(458, 748 + index * 62, line, { size: 54, fill: NAVY })).join("")}
    ${text(460, 900, meta, { size: 24, font: SANS, fill: "#5b6478" })}
  `;
}

export function buildFlierSvg({ event, school, style, photo, crest }) {
  const body =
    style === "split"
      ? splitDesign({ event, school, photo, crest })
      : style === "bold"
        ? boldDesign({ event, school, photo, crest })
        : classicDesign({ event, school, photo, crest });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${xml(event.title)}">
    <title>${xml(event.title)}</title>
    ${body}
  </svg>`;
}

async function removeFlier(env, imageUrl) {
  if (!env.FILES || typeof imageUrl !== "string" || !imageUrl.startsWith(FLIER_PREFIX)) return;
  const name = imageUrl.slice(FLIER_PREFIX.length);
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(name)) return;
  try {
    await env.FILES.delete(`fliers/${name}`);
  } catch {
    /* a missing object is fine */
  }
}

async function saveFlierImage(env, eventId, contentType, bytes) {
  const extension = UPLOAD_TYPES[contentType] || "jpg";
  const name = `event-${eventId}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  await env.FILES.put(`fliers/${name}`, bytes, {
    httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" },
  });
  return `${FLIER_PREFIX}${name}`;
}

/* POST /api/admin/events/:id/flier/design */
export async function designEventFlier(request, env, id, actor) {
  if (!env.FILES) return bad("File storage is not configured.", 500);
  const event = await env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(id).first();
  if (!event) return bad("That event no longer exists.", 404);

  const payload = (await readJson(request)) || {};
  const style = STYLES.includes(payload.style) ? payload.style : "classic";
  const requested = clean(payload.photo, 300);
  const photoPath = /^\/assets\/[a-zA-Z0-9/_.-]+\.(jpg|jpeg|png|webp)$/i.test(requested)
    ? requested
    : /^\/assets\/[a-zA-Z0-9/_.-]+\.(jpg|jpeg|png|webp)$/i.test(event.image_url || "")
      ? event.image_url
      : "/assets/photos/campus-learners.jpg";

  const settings = await getSettings(env, ["school_name", "motto"]);
  const school = {
    name: clean(settings.school_name, 80) || schoolMark(env).name,
    motto: clean(settings.motto, 120) || schoolMark(env).motto,
  };

  const [photo, crest] = await Promise.all([
    assetDataUrl(env, photoPath),
    assetDataUrl(env, "/assets/logo.webp"),
  ]);

  const svg = buildFlierSvg({ event, school, style, photo, crest });
  const previous = event.image_url;
  const imageUrl = await saveFlierImage(env, id, "image/svg+xml", svg);
  await env.DB.prepare("UPDATE events SET image_url = ? WHERE id = ?").bind(imageUrl, id).run();
  await removeFlier(env, previous);
  await logActivity(env, actor || "portal", `Auto-designed the flier for “${event.title}” (${style} style)`);

  return json({ ok: true, image_url: imageUrl, style, photo: photoPath });
}

/* POST /api/admin/events/:id/flier (multipart form-data, field "file") */
export async function uploadEventFlier(request, env, id, actor) {
  if (!env.FILES) return bad("File storage is not configured.", 500);
  const event = await env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(id).first();
  if (!event) return bad("That event no longer exists.", 404);

  let form;
  try {
    form = await request.formData();
  } catch {
    return bad("Send the flier as a form upload.");
  }
  const file = form.get("file");
  if (!file || typeof file === "string") return bad("Choose an image file for the flier.");
  const extension = UPLOAD_TYPES[file.type];
  if (!extension) return bad("Fliers must be a JPG, PNG or WebP image.");
  if (file.size > MAX_BYTES) return bad("That image is larger than 5 MB. Please compress it first.");

  const previous = event.image_url;
  const imageUrl = await saveFlierImage(env, id, file.type, await file.arrayBuffer());
  await env.DB.prepare("UPDATE events SET image_url = ? WHERE id = ?").bind(imageUrl, id).run();
  await removeFlier(env, previous);
  await logActivity(env, actor || "portal", `Uploaded a new flier for “${event.title}”`);

  return json({ ok: true, image_url: imageUrl });
}

export async function deleteEventFlier(env, imageUrl) {
  await removeFlier(env, imageUrl);
}

