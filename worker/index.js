import { ensureDb, getSettings, setSetting, PUBLIC_SETTINGS, logActivity } from "./db.js";
import { designEventFlier, uploadEventFlier, deleteEventFlier } from "./flier.js";
import { uploadStaffPhoto, removeStaffPhoto } from "./people.js";
import { serveMedia, removeImage } from "./media.js";
import { buildCalendar } from "./calendar.js";
import { withSecurityHeaders, isSameOriginRequest, clientKey, rateLimit, clearRateLimit, tooMany } from "./security.js";
import {
  hashPassword,
  verifyPassword,
  createSession,
  getSession,
  destroySession,
  sessionCookie,
  clearedSessionCookie,
} from "./auth.js";

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });

const bad = (message, status = 400) => json({ error: message }, status);

const clean = (value, max = 500) => String(value ?? "").trim().slice(0, max);
const asInt = (value, fallback = 0) => {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? number : fallback;
};
const asBool = (value) => (value === true || value === "true" || value === 1 || value === "1" || value === "on" ? 1 : 0);
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

const slugify = (value) =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);

const MAX_JSON_BYTES = 512 * 1024;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

async function readJson(request) {
  if (Number(request.headers.get("content-length") || 0) > MAX_JSON_BYTES) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const strongEnough = (password) =>
  password.length >= 10 && password.length <= 200 && /[a-zA-Z]/.test(password) && /\d/.test(password);
const WEAK_PASSWORD = "Choose a password of at least ten characters, mixing letters and numbers.";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const DOCUMENT_TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
const DOCUMENT_FIELDS = {
  grade7_slip: { kind: "grade7", label: "Grade 7 result slip" },
  form4_results: { kind: "form4", label: "Form 4 results / transcript" },
  other_document: { kind: "other", label: "Supporting document" },
};
const isSixthForm = (form) => /sixth|form five|form six/i.test(form);
const isFormOne = (form) => /form one|form 1\b/i.test(form);

async function readApplicationPayload(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    if (Number(request.headers.get("content-length") || 0) > MAX_UPLOAD_BYTES) return { tooLarge: true };
    const form = await request.formData();
    const payload = {};
    const files = [];
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") {
        payload[key] = value;
      } else if (value && value.size > 0) {
        files.push({ field: key, file: value });
      }
    }
    return { payload, files };
  }
  const payload = await readJson(request);
  return payload ? { payload, files: [] } : null;
}

/* ============================ public API ============================ */

async function publicSite(env) {
  const settings = await getSettings(env, PUBLIC_SETTINGS);
  const announcement = await env.DB.prepare(
    "SELECT id, message, link_label, link_url FROM announcements WHERE active = 1 ORDER BY id DESC LIMIT 1",
  ).first();
  return json({ settings, announcement: announcement || null });
}

async function publicNews(env, url) {
  const limit = Math.min(asInt(url.searchParams.get("limit"), 12), 50);
  const offset = Math.max(asInt(url.searchParams.get("offset"), 0), 0);
  const category = clean(url.searchParams.get("category"), 60);
  const query = clean(url.searchParams.get("q"), 80);

  const where = [];
  const params = [];
  if (category && category !== "All") {
    where.push("category = ?");
    params.push(category);
  }
  if (query) {
    where.push("(title LIKE ? OR excerpt LIKE ? OR body LIKE ?)");
    const like = `%${query}%`;
    params.push(like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const items = await env.DB.prepare(
    `SELECT id, slug, title, category, excerpt, image_url, published_at, featured, views
       FROM news ${clause} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, limit, offset)
    .all();

  const total = await env.DB.prepare(`SELECT COUNT(*) AS count FROM news ${clause}`)
    .bind(...params)
    .first();

  const categories = await env.DB.prepare(
    "SELECT category, COUNT(*) AS count FROM news GROUP BY category ORDER BY category",
  ).all();

  return json({ items: items.results || [], total: Number(total?.count || 0), categories: categories.results || [] });
}

async function publicArticle(env, slug) {
  const article = await env.DB.prepare("SELECT * FROM news WHERE slug = ?").bind(slug).first();
  if (!article) return bad("Article not found", 404);
  await env.DB.prepare("UPDATE news SET views = views + 1 WHERE id = ?").bind(article.id).run();

  const related = await env.DB.prepare(
    `SELECT slug, title, category, published_at FROM news
      WHERE id != ? ORDER BY (category = ?) DESC, published_at DESC LIMIT 3`,
  )
    .bind(article.id, article.category)
    .all();

  return json({ article: { ...article, views: article.views + 1 }, related: related.results || [] });
}

async function publicEvents(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, title, starts_at, ends_at, location, description, image_url FROM events ORDER BY starts_at ASC LIMIT 100",
  ).all();
  return json({ items: results || [] });
}

async function publicStaff(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, role, department, bio, category, photo_url FROM staff ORDER BY sort_order ASC, id ASC",
  ).all();
  return json({ items: results || [] });
}

async function publicTestimonials(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, role, quote, rating FROM testimonials WHERE published = 1 ORDER BY id DESC LIMIT 12",
  ).all();
  return json({ items: results || [] });
}

async function publicFaqs(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, question, answer, category FROM faqs ORDER BY sort_order ASC, id ASC",
  ).all();
  return json({ items: results || [] });
}

async function publicGallery(env) {
  const albums = await env.DB.prepare(
    "SELECT id, slug, title, description, cover_url FROM gallery_albums ORDER BY id ASC",
  ).all();
  const items = await env.DB.prepare(
    "SELECT id, album_id, title, image_url, caption FROM gallery_items ORDER BY sort_order ASC, id ASC",
  ).all();

  const grouped = (albums.results || []).map((album) => ({
    ...album,
    items: (items.results || []).filter((item) => item.album_id === album.id),
  }));
  const loose = (items.results || []).filter((item) => !grouped.some((album) => album.id === item.album_id));

  return json({ albums: grouped, loose });
}

async function publicSearch(env, url) {
  const term = clean(url.searchParams.get("q"), 80);
  if (term.length < 2) return json({ query: term, news: [], events: [], staff: [], faqs: [] });
  const like = `%${term}%`;

  const [news, events, staff, faqs] = await Promise.all([
    env.DB.prepare(
      "SELECT slug, title, category, excerpt FROM news WHERE title LIKE ? OR excerpt LIKE ? OR body LIKE ? ORDER BY published_at DESC LIMIT 6",
    )
      .bind(like, like, like)
      .all(),
    env.DB.prepare(
      "SELECT id, title, starts_at, description FROM events WHERE title LIKE ? OR description LIKE ? ORDER BY starts_at ASC LIMIT 5",
    )
      .bind(like, like)
      .all(),
    env.DB.prepare("SELECT id, name, role, department FROM staff WHERE name LIKE ? OR role LIKE ? LIMIT 5")
      .bind(like, like)
      .all(),
    env.DB.prepare("SELECT id, question, answer FROM faqs WHERE question LIKE ? OR answer LIKE ? LIMIT 5")
      .bind(like, like)
      .all(),
  ]);

  return json({
    query: term,
    news: news.results || [],
    events: events.results || [],
    staff: staff.results || [],
    faqs: faqs.results || [],
  });
}

async function createEnquiry(request, env) {
  const payload = await readJson(request);
  if (!payload) return bad("Invalid request body");
  if (payload.company) return json({ ok: true });

  const name = clean(payload.name, 80);
  const email = clean(payload.email, 120);
  const phone = clean(payload.phone, 40);
  const subject = clean(payload.subject, 80) || "General enquiry";
  const message = clean(payload.message, 2000);

  if (name.length < 2) return bad("Please enter your full name.");
  if (!isEmail(email)) return bad("Please enter a valid email address.");
  if (message.length < 10) return bad("Please tell us a little more in your message.");

  await env.DB.prepare(
    "INSERT INTO enquiries (name, email, phone, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(name, email, phone, subject, message, new Date().toISOString())
    .run();

  return json({ ok: true, message: "Thank you — your message has reached the school office." }, 201);
}

async function subscribe(request, env) {
  const payload = await readJson(request);
  const email = clean(payload?.email, 120).toLowerCase();
  if (!isEmail(email)) return bad("Please enter a valid email address.");

  await env.DB.prepare("INSERT OR IGNORE INTO subscribers (email, created_at) VALUES (?, ?)")
    .bind(email, new Date().toISOString())
    .run();

  return json({ ok: true, message: "You are on the list. School news will arrive in your inbox." }, 201);
}

function applicationRef() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `JHS-${new Date().getFullYear()}-${code}`;
}

async function createApplication(request, env) {
  const data = await readApplicationPayload(request);
  if (!data) return bad("Invalid request body");
  if (data.tooLarge) return bad("That upload is too large. Keep each document under 5 MB.", 413);
  const { payload, files } = data;
  if (payload.company) return json({ ok: true });

  const learnerName = clean(payload.learner_name, 120);
  const guardianName = clean(payload.guardian_name, 120);
  const phone = clean(payload.phone, 40);
  const email = clean(payload.email, 120).toLowerCase();
  const form = clean(payload.form, 40) || "Form One";

  if (learnerName.split(/\s+/).filter(Boolean).length < 2) return bad("Please enter the learner's full name.");
  if (guardianName.length < 2) return bad("Please enter the parent or guardian's name.");
  if (phone.length < 7) return bad("Please enter a contact telephone number.");
  if (!isEmail(email)) return bad("Please enter a valid email address.");
  if (files.length > 3) return bad("Please upload no more than three documents.");

  const requiredField = isFormOne(form) ? "grade7_slip" : isSixthForm(form) ? "form4_results" : null;
  if (requiredField && !files.some((entry) => entry.field === requiredField)) {
    return bad(
      requiredField === "grade7_slip"
        ? "Please attach the learner's Grade 7 result slip."
        : "Please attach the learner's Form Four results or transcript.",
    );
  }

  for (const entry of files) {
    if (!DOCUMENT_FIELDS[entry.field]) return bad("Unknown document type.");
    if (!DOCUMENT_TYPES[entry.file.type]) return bad("Documents must be PDF, JPG or PNG files.");
    if (entry.file.size > MAX_DOCUMENT_BYTES) return bad("Each document must be 5 MB or smaller.");
  }
  if (files.length && !env.FILES) return bad("File storage is not configured on this server.", 500);

  const ref = applicationRef();
  const now = new Date().toISOString();

  const inserted = await env.DB.prepare(
    `INSERT INTO applications
      (ref, learner_name, dob, gender, current_school, grade7_year, guardian_name, relationship, phone, email,
       address, form, subjects, message, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)
     RETURNING id`,
  )
    .bind(
      ref,
      learnerName,
      clean(payload.dob, 20),
      clean(payload.gender, 20),
      clean(payload.current_school, 120),
      clean(payload.grade7_year, 20),
      guardianName,
      clean(payload.relationship, 40),
      phone,
      email,
      clean(payload.address, 200),
      form,
      clean(payload.subjects, 200),
      clean(payload.message, 1500),
      now,
      now,
    )
    .first();

  const applicationId = inserted?.id;
  const saved = [];

  for (const entry of files) {
    const meta = DOCUMENT_FIELDS[entry.field];
    const extension = DOCUMENT_TYPES[entry.file.type];
    const filename = clean(entry.file.name, 160) || `${meta.kind}.${extension}`;
    const key = `applications/${ref}/${meta.kind}-${crypto.randomUUID()}.${extension}`;
    await env.FILES.put(key, await entry.file.arrayBuffer(), {
      metadata: { contentType: entry.file.type },
    });
    await env.DB.prepare(
      `INSERT INTO application_documents
        (application_id, kind, filename, content_type, size, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(applicationId, meta.kind, filename, entry.file.type, entry.file.size, key, now)
      .run();
    saved.push({ kind: meta.kind, filename });
  }

  await logActivity(
    env,
    "website",
    `New ${form} application received (${ref})${saved.length ? ` with ${saved.length} document${saved.length === 1 ? "" : "s"}` : ""}`,
  );

  return json(
    {
      ok: true,
      ref,
      documents: saved,
      message: "Application received. Keep your reference number — the office will contact you within five working days.",
    },
    201,
  );
}

async function applicationStatus(env, url) {
  const ref = clean(url.searchParams.get("ref"), 30).toUpperCase();
  if (!ref) return bad("Enter your application reference.");

  const application = await env.DB.prepare(
    "SELECT ref, learner_name, form, status, created_at, updated_at FROM applications WHERE UPPER(ref) = ?",
  )
    .bind(ref)
    .first();

  if (!application) return bad("No application matches that reference.", 404);
  return json({ application });
}

/* ============================ admin API ============================ */

/* Hashed once per isolate so a missing user costs the same work as a wrong
   password and cannot be told apart by response timing. */
let timingDecoy = null;
async function spendPasswordWork(password) {
  if (!timingDecoy) timingDecoy = await hashPassword(crypto.randomUUID());
  await verifyPassword(password, timingDecoy);
}

async function login(request, env) {
  const payload = await readJson(request);
  if (!payload) return bad("Invalid request body");

  const username = clean(payload.username, 40).toLowerCase();
  const password = String(payload.password ?? "");
  if (!username || !password) return bad("Enter your username and password.");
  if (password.length > 200) return bad("Those credentials do not match our records.", 401);

  const ip = clientKey(request);
  const gate = await rateLimit(env, `login:${ip}`, 10, 15 * 60 * 1000);
  if (!gate.ok) return tooMany(gate.retryAfter, "Too many sign-in attempts. Please wait a few minutes and try again.");
  const userGate = await rateLimit(env, `login-user:${username}`, 8, 15 * 60 * 1000);
  if (!userGate.ok) return tooMany(userGate.retryAfter, "Too many sign-in attempts for this account. Please wait a few minutes.");

  const admin = await env.DB.prepare("SELECT id, username, role, password_hash FROM admins WHERE username = ?")
    .bind(username)
    .first();
  if (!admin) {
    await spendPasswordWork(password);
    return bad("Those credentials do not match our records.", 401);
  }
  if (!(await verifyPassword(password, admin.password_hash))) {
    return bad("Those credentials do not match our records.", 401);
  }

  const token = await createSession(env, admin.id);
  await clearRateLimit(env, `login-user:${username}`);
  await logActivity(env, admin.username, "Signed in to the portal");

  return json(
    { ok: true, user: { username: admin.username, role: admin.role || "admin" } },
    200,
    { "Set-Cookie": sessionCookie(token, 60 * 60 * 24 * 7, new URL(request.url).protocol === "https:") },
  );
}

async function logout(request, env) {
  await destroySession(request, env);
  return json({ ok: true }, 200, {
    "Set-Cookie": clearedSessionCookie(new URL(request.url).protocol === "https:"),
  });
}

async function adminOverview(env) {
  const [news, events, applications, enquiries, subscribers, images, testimonials, faqs, staff] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS count FROM news").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM events").first(),
    env.DB.prepare("SELECT COUNT(*) AS count, SUM(status = 'new') AS fresh FROM applications").first(),
    env.DB.prepare("SELECT COUNT(*) AS count, SUM(status = 'new') AS fresh FROM enquiries").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM subscribers").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM gallery_items").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM testimonials").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM faqs").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM staff").first(),
  ]);

  const trend = await env.DB.prepare(
    `SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS count
       FROM applications GROUP BY month ORDER BY month DESC LIMIT 6`,
  ).all();

  const activity = await env.DB.prepare(
    "SELECT actor, action, created_at FROM activity ORDER BY id DESC LIMIT 8",
  ).all();

  const popular = await env.DB.prepare(
    "SELECT slug, title, views FROM news ORDER BY views DESC LIMIT 5",
  ).all();

  return json({
    counts: {
      news: Number(news?.count || 0),
      events: Number(events?.count || 0),
      applications: Number(applications?.count || 0),
      newApplications: Number(applications?.fresh || 0),
      enquiries: Number(enquiries?.count || 0),
      newEnquiries: Number(enquiries?.fresh || 0),
      subscribers: Number(subscribers?.count || 0),
      images: Number(images?.count || 0),
      testimonials: Number(testimonials?.count || 0),
      faqs: Number(faqs?.count || 0),
      staff: Number(staff?.count || 0),
    },
    trend: (trend.results || []).reverse(),
    activity: activity.results || [],
    popular: popular.results || [],
  });
}

/* ---------- news ---------- */

async function adminListNews(env) {
  const { results } = await env.DB.prepare("SELECT * FROM news ORDER BY published_at DESC, id DESC").all();
  return json({ items: results || [] });
}

async function saveNews(request, env, id) {
  const payload = await readJson(request);
  if (!payload) return bad("Invalid request body");

  const title = clean(payload.title, 160);
  const category = clean(payload.category, 60) || "School News";
  const excerpt = clean(payload.excerpt, 400);
  const body = clean(payload.body, 20000);
  const imageUrl = clean(payload.image_url, 300);
  const publishedAt = clean(payload.published_at, 10) || new Date().toISOString().slice(0, 10);
  const featured = asBool(payload.featured);

  if (title.length < 4) return bad("A headline of at least four characters is required.");
  if (body.length < 20) return bad("Please write the article body.");

  const existing = id ? await env.DB.prepare("SELECT slug FROM news WHERE id = ?").bind(id).first() : null;
  if (id && !existing) return bad("Article not found", 404);

  let slug = slugify(payload.slug || "") || existing?.slug || slugify(title) || `article-${Date.now()}`;
  const clash = await env.DB.prepare("SELECT id FROM news WHERE slug = ? AND id != ?").bind(slug, id || 0).first();
  if (clash) slug = `${slug}-${Date.now().toString().slice(-5)}`;

  if (id) {
    await env.DB.prepare(
      `UPDATE news SET slug = ?, title = ?, category = ?, excerpt = ?, body = ?, image_url = ?, featured = ?, published_at = ?
        WHERE id = ?`,
    )
      .bind(slug, title, category, excerpt, body, imageUrl || null, featured, publishedAt, id)
      .run();
    return json({ ok: true, id, slug });
  }

  const result = await env.DB.prepare(
    `INSERT INTO news (slug, title, category, excerpt, body, image_url, featured, published_at, views, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(slug, title, category, excerpt, body, imageUrl || null, featured, publishedAt, new Date().toISOString())
    .run();

  return json({ ok: true, id: result.meta?.last_row_id, slug }, 201);
}

/* ---------- simple resources ---------- */

const RESOURCES = {
  events: {
    table: "events",
    order: "starts_at ASC",
    label: "event",
    fields: {
      title: { max: 160, required: true },
      starts_at: { max: 24, required: true, pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/ },
      ends_at: { max: 24, pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, nullable: true },
      location: { max: 120 },
      description: { max: 2000 },
      image_url: { max: 400 },
    },
  },
  staff: {
    table: "staff",
    order: "sort_order ASC, id ASC",
    label: "staff profile",
    fields: {
      name: { max: 120, required: true },
      role: { max: 120, required: true },
      department: { max: 80 },
      bio: { max: 800 },
      category: { max: 20, default: "teacher" },
      photo_url: { max: 400 },
      sort_order: { int: true, default: 100 },
    },
  },
  testimonials: {
    table: "testimonials",
    order: "id DESC",
    label: "testimonial",
    fields: {
      name: { max: 120, required: true },
      role: { max: 120 },
      quote: { max: 800, required: true },
      rating: { int: true, default: 5 },
      published: { bool: true, default: 1 },
    },
  },
  faqs: {
    table: "faqs",
    order: "sort_order ASC, id ASC",
    label: "question",
    fields: {
      question: { max: 240, required: true },
      answer: { max: 2000, required: true },
      category: { max: 60, default: "General" },
      sort_order: { int: true, default: 100 },
    },
  },
  announcements: {
    table: "announcements",
    order: "id DESC",
    label: "announcement",
    fields: {
      message: { max: 300, required: true },
      link_label: { max: 40 },
      link_url: { max: 300 },
      active: { bool: true, default: 1 },
    },
  },
  albums: {
    table: "gallery_albums",
    order: "id ASC",
    label: "album",
    slugFrom: "title",
    fields: {
      title: { max: 120, required: true },
      description: { max: 500 },
      cover_url: { max: 300 },
    },
  },
  gallery: {
    table: "gallery_items",
    order: "sort_order ASC, id ASC",
    label: "photo",
    fields: {
      album_id: { int: true, nullable: true },
      title: { max: 160 },
      image_url: { max: 400, required: true },
      caption: { max: 400 },
      sort_order: { int: true, default: 100 },
    },
  },
};

function shapePayload(config, payload) {
  const values = {};
  for (const [field, rules] of Object.entries(config.fields)) {
    const raw = payload[field];
    let value;
    if (rules.int) value = raw === null || raw === "" ? (rules.nullable ? null : rules.default ?? 0) : asInt(raw, rules.default ?? 0);
    else if (rules.bool) value = raw === undefined ? rules.default ?? 0 : asBool(raw);
    else {
      value = clean(raw, rules.max || 200);
      if (!value) value = rules.nullable ? null : rules.default ?? "";
    }
    if (rules.required && (value === "" || value === null)) {
      return { error: `Please fill in the ${field.replace(/_/g, " ")} field.` };
    }
    if (rules.pattern && value && !rules.pattern.test(value)) {
      return { error: `The ${field.replace(/_/g, " ")} value is not valid.` };
    }
    values[field] = value;
  }
  return { values };
}

async function listResource(env, name) {
  const config = RESOURCES[name];
  const { results } = await env.DB.prepare(`SELECT * FROM ${config.table} ORDER BY ${config.order}`).all();
  return json({ items: results || [] });
}

async function saveResource(request, env, name, id) {
  const config = RESOURCES[name];
  const payload = await readJson(request);
  if (!payload) return bad("Invalid request body");

  const { values, error } = shapePayload(config, payload);
  if (error) return bad(error);

  if (config.slugFrom) {
    values.slug = slugify(payload.slug || values[config.slugFrom]) || `${name}-${Date.now()}`;
    const clash = await env.DB.prepare(`SELECT id FROM ${config.table} WHERE slug = ? AND id != ?`)
      .bind(values.slug, id || 0)
      .first();
    if (clash) values.slug = `${values.slug}-${Date.now().toString().slice(-5)}`;
  }

  const columns = Object.keys(values);
  if (id) {
    const exists = await env.DB.prepare(`SELECT id FROM ${config.table} WHERE id = ?`).bind(id).first();
    if (!exists) return bad(`That ${config.label} no longer exists.`, 404);
    const assignments = columns.map((column) => `${column} = ?`).join(", ");
    await env.DB.prepare(`UPDATE ${config.table} SET ${assignments} WHERE id = ?`)
      .bind(...columns.map((column) => values[column]), id)
      .run();
    return json({ ok: true, id });
  }

  if (["gallery", "announcements", "albums", "testimonials", "events"].includes(name)) {
    values.created_at = new Date().toISOString();
  }
  const allColumns = Object.keys(values);
  const placeholders = allColumns.map(() => "?").join(", ");
  const result = await env.DB.prepare(
    `INSERT INTO ${config.table} (${allColumns.join(", ")}) VALUES (${placeholders})`,
  )
    .bind(...allColumns.map((column) => values[column]))
    .run();

  return json({ ok: true, id: result.meta?.last_row_id }, 201);
}

async function deleteResource(env, name, id) {
  const config = RESOURCES[name];
  if (name === "events") {
    const event = await env.DB.prepare("SELECT image_url FROM events WHERE id = ?").bind(id).first();
    if (event?.image_url) await deleteEventFlier(env, event.image_url);
  }
  if (name === "staff") {
    const person = await env.DB.prepare("SELECT photo_url FROM staff WHERE id = ?").bind(id).first();
    if (person?.photo_url) await removeImage(env, person.photo_url);
  }
  await env.DB.prepare(`DELETE FROM ${config.table} WHERE id = ?`).bind(id).run();
  return json({ ok: true });
}

/* ---------- applications, enquiries, subscribers, users ---------- */

async function adminListApplications(env, url) {
  const status = clean(url.searchParams.get("status"), 20);
  const allowed = ["new", "reviewing", "accepted", "waitlisted", "declined"];
  const stmt = allowed.includes(status)
    ? env.DB.prepare("SELECT * FROM applications WHERE status = ? ORDER BY created_at DESC LIMIT 300").bind(status)
    : env.DB.prepare("SELECT * FROM applications ORDER BY created_at DESC LIMIT 300");
  const { results } = await stmt.all();

  const docs = await env.DB.prepare(
    "SELECT id, application_id, kind, filename, content_type, size FROM application_documents ORDER BY id",
  ).all();
  const grouped = new Map();
  for (const doc of docs.results || []) {
    if (!grouped.has(doc.application_id)) grouped.set(doc.application_id, []);
    grouped.get(doc.application_id).push(doc);
  }

  return json({
    items: (results || []).map((item) => ({ ...item, documents: grouped.get(item.id) || [] })),
  });
}

async function deleteApplication(env, id) {
  const docs = await env.DB.prepare(
    "SELECT storage_key FROM application_documents WHERE application_id = ?",
  )
    .bind(id)
    .all();
  if (env.FILES) {
    for (const doc of docs.results || []) {
      try {
        await env.FILES.delete(doc.storage_key);
      } catch {
        /* storage may already be empty */
      }
    }
  }
  await env.DB.prepare("DELETE FROM application_documents WHERE application_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM applications WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function adminDocument(env, id) {
  const doc = await env.DB.prepare("SELECT * FROM application_documents WHERE id = ?").bind(id).first();
  if (!doc) return bad("Document not found.", 404);
  if (!env.FILES) return bad("File storage is not configured on this server.", 500);

  const bytes = await env.FILES.get(doc.storage_key, "arrayBuffer");
  if (!bytes) return bad("The stored document could not be found.", 404);

  const safeName = String(doc.filename || "document").replace(/[^a-zA-Z0-9._-]+/g, "-");
  const contentType = Object.values(DOCUMENT_TYPES).some((ext) => doc.content_type === `image/${ext}`) || doc.content_type === "application/pdf"
    ? doc.content_type
    : "application/octet-stream";
  return new Response(bytes, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function updateApplication(request, env, id, actor) {
  const payload = await readJson(request);
  const status = clean(payload?.status, 20);
  const allowed = ["new", "reviewing", "accepted", "waitlisted", "declined"];
  if (!allowed.includes(status)) return bad("Unknown application status.");

  const application = await env.DB.prepare("SELECT ref FROM applications WHERE id = ?").bind(id).first();
  if (!application) return bad("Application not found", 404);

  await env.DB.prepare("UPDATE applications SET status = ?, updated_at = ? WHERE id = ?")
    .bind(status, new Date().toISOString(), id)
    .run();
  await logActivity(env, actor, `Marked application ${application.ref} as ${status}`);
  return json({ ok: true });
}

async function adminListEnquiries(env, url) {
  const status = clean(url.searchParams.get("status"), 20);
  const stmt =
    status === "new" || status === "handled"
      ? env.DB.prepare("SELECT * FROM enquiries WHERE status = ? ORDER BY created_at DESC LIMIT 300").bind(status)
      : env.DB.prepare("SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 300");
  const { results } = await stmt.all();
  return json({ items: results || [] });
}

async function updateEnquiry(request, env, id) {
  const payload = await readJson(request);
  const status = clean(payload?.status, 16);
  if (!["new", "handled"].includes(status)) return bad("Unknown enquiry status.");
  const exists = await env.DB.prepare("SELECT id FROM enquiries WHERE id = ?").bind(id).first();
  if (!exists) return bad("Enquiry not found", 404);
  await env.DB.prepare("UPDATE enquiries SET status = ? WHERE id = ?").bind(status, id).run();
  return json({ ok: true });
}

async function adminListSubscribers(env) {
  const { results } = await env.DB.prepare("SELECT id, email, created_at FROM subscribers ORDER BY created_at DESC").all();
  return json({ items: results || [] });
}

async function adminListUsers(env) {
  const { results } = await env.DB.prepare("SELECT id, username, role, created_at FROM admins ORDER BY id ASC").all();
  return json({ items: results || [] });
}

async function createUser(request, env, actor) {
  const payload = await readJson(request);
  const username = clean(payload?.username, 40).toLowerCase();
  const password = String(payload?.password ?? "");
  const role = clean(payload?.role, 20) === "editor" ? "editor" : "admin";

  if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
    return bad("Usernames need at least three characters: letters, numbers, dots or dashes.");
  }
  if (!strongEnough(password)) return bad(WEAK_PASSWORD);

  const exists = await env.DB.prepare("SELECT id FROM admins WHERE username = ?").bind(username).first();
  if (exists) return bad("That username is already in use.", 409);

  const hash = await hashPassword(password);
  await env.DB.prepare("INSERT INTO admins (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)")
    .bind(username, hash, role, new Date().toISOString())
    .run();
  await logActivity(env, actor, `Created portal user ${username}`);
  return json({ ok: true }, 201);
}

async function deleteUser(env, id, session) {
  if (Number(id) === Number(session.adminId)) return bad("You cannot delete the account you are signed in with.");
  const user = await env.DB.prepare("SELECT username, role FROM admins WHERE id = ?").bind(id).first();
  if (!user) return bad("User not found", 404);
  const admins = await env.DB.prepare("SELECT COUNT(*) AS count FROM admins WHERE role = 'admin'").first();
  if (user.role === "admin" && Number(admins?.count || 0) <= 1) return bad("At least one administrator must remain.");
  await env.DB.prepare("DELETE FROM admins WHERE id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM sessions WHERE admin_id = ?").bind(id).run();
  return json({ ok: true });
}

async function updateSettings(request, env, actor) {
  const payload = await readJson(request);
  if (!payload || typeof payload !== "object") return bad("Invalid request body");

  const updates = Object.entries(payload).filter(
    ([key, value]) => PUBLIC_SETTINGS.includes(key) && typeof value === "string",
  );
  if (!updates.length) return bad("No recognised settings were supplied.");

  for (const [key, value] of updates) {
    await setSetting(env, key, clean(value, key === "head_message" ? 2000 : 400));
  }
  await logActivity(env, actor, "Updated school details");
  return json({ ok: true, settings: await getSettings(env, PUBLIC_SETTINGS) });
}

async function changePassword(request, env, session) {
  const payload = await readJson(request);
  const current = String(payload?.current_password ?? "");
  const next = String(payload?.new_password ?? "");
  if (!strongEnough(next)) return bad(WEAK_PASSWORD);
  if (next === current) return bad("Choose a password you have not used here before.");

  const admin = await env.DB.prepare("SELECT password_hash FROM admins WHERE id = ?").bind(session.adminId).first();
  if (!admin || !(await verifyPassword(current, admin.password_hash))) {
    return bad("Your current password is incorrect.", 403);
  }

  await env.DB.prepare("UPDATE admins SET password_hash = ? WHERE id = ?")
    .bind(await hashPassword(next), session.adminId)
    .run();
  await env.DB.prepare("DELETE FROM sessions WHERE admin_id = ? AND token != ?")
    .bind(session.adminId, session.token)
    .run();
  return json({ ok: true });
}

/* ---------- admin routing ---------- */

async function handleAdmin(request, env, path, url) {
  const method = request.method.toUpperCase();

  if (method === "POST" && path[1] === "login") return login(request, env);
  if (method === "POST" && path[1] === "logout") return logout(request, env);

  const session = await getSession(request, env);
  if (!session) return bad("Please sign in to the staff portal.", 401);

  if (method === "GET" && path[1] === "me") return json({ user: { username: session.username, role: session.role } });
  if (method === "GET" && path[1] === "overview") return adminOverview(env);

  if (path[1] === "news") {
    if (method === "GET" && !path[2]) return adminListNews(env);
    if (method === "POST" && !path[2]) return saveNews(request, env, null);
    if (method === "PUT" && path[2]) return saveNews(request, env, Number(path[2]));
    if (method === "DELETE" && path[2]) {
      await env.DB.prepare("DELETE FROM news WHERE id = ?").bind(Number(path[2])).run();
      return json({ ok: true });
    }
  }

  if (path[1] === "staff" && path[2] && path[3] === "photo") {
    const id = Number(path[2]);
    if (method === "POST") return uploadStaffPhoto(request, env, id, session.username);
    if (method === "DELETE") return removeStaffPhoto(env, id, session.username);
  }

  if (path[1] === "events" && path[2] && path[3] === "flier") {
    const id = Number(path[2]);
    if (path[4] === "design" && method === "POST") return designEventFlier(request, env, id, session.username);
    if (!path[4] && method === "POST") return uploadEventFlier(request, env, id, session.username);
  }

  if (Object.prototype.hasOwnProperty.call(RESOURCES, path[1])) {
    const name = path[1];
    if (method === "GET" && !path[2]) return listResource(env, name);
    if (method === "POST" && !path[2]) return saveResource(request, env, name, null);
    if (method === "PUT" && path[2]) return saveResource(request, env, name, Number(path[2]));
    if (method === "DELETE" && path[2]) return deleteResource(env, name, Number(path[2]));
  }

  if (path[1] === "documents" && method === "GET" && path[2]) return adminDocument(env, Number(path[2]));

  if (path[1] === "applications") {
    if (method === "GET" && !path[2]) return adminListApplications(env, url);
    if (method === "PATCH" && path[2]) return updateApplication(request, env, Number(path[2]), session.username);
    if (method === "DELETE" && path[2]) return deleteApplication(env, Number(path[2]));
  }

  if (path[1] === "enquiries") {
    if (method === "GET" && !path[2]) return adminListEnquiries(env, url);
    if (method === "PATCH" && path[2]) return updateEnquiry(request, env, Number(path[2]));
    if (method === "DELETE" && path[2]) {
      await env.DB.prepare("DELETE FROM enquiries WHERE id = ?").bind(Number(path[2])).run();
      return json({ ok: true });
    }
  }

  if (path[1] === "subscribers") {
    if (method === "GET") return adminListSubscribers(env);
    if (method === "DELETE" && path[2]) {
      await env.DB.prepare("DELETE FROM subscribers WHERE id = ?").bind(Number(path[2])).run();
      return json({ ok: true });
    }
  }

  if (path[1] === "users") {
    if (session.role !== "admin") return bad("Only administrators can manage portal users.", 403);
    if (method === "GET") return adminListUsers(env);
    if (method === "POST") return createUser(request, env, session.username);
    if (method === "DELETE" && path[2]) return deleteUser(env, Number(path[2]), session);
  }

  if (method === "PUT" && path[1] === "settings") return updateSettings(request, env, session.username);
  if (method === "POST" && path[1] === "password") return changePassword(request, env, session);

  return bad("Unknown portal endpoint", 404);
}

/* ---------- public routing ---------- */

async function handleApi(request, env, url) {
  const method = request.method.toUpperCase();
  const path = url.pathname.split("/").filter(Boolean).slice(1);

  if (path[0] === "admin") return handleAdmin(request, env, path, url);

  if (method === "GET" && path[0] === "site") return publicSite(env);
  if (method === "GET" && path[0] === "settings") return json({ settings: await getSettings(env, PUBLIC_SETTINGS) });
  if (method === "GET" && path[0] === "news") {
    return path[1] ? publicArticle(env, decodeURIComponent(path[1])) : publicNews(env, url);
  }
  if (method === "GET" && path[0] === "events") return publicEvents(env);
  if (method === "GET" && path[0] === "staff") return publicStaff(env);
  if (method === "GET" && path[0] === "testimonials") return publicTestimonials(env);
  if (method === "GET" && path[0] === "faqs") return publicFaqs(env);
  if (method === "GET" && path[0] === "gallery") return publicGallery(env);
  if (method === "GET" && path[0] === "search") return publicSearch(env, url);

  /* Public write endpoints are throttled per connection so the forms cannot be
     used to flood the office inbox or the database. */
  const ip = clientKey(request);

  if (method === "POST" && path[0] === "enquiries") {
    const gate = await rateLimit(env, `enquiry:${ip}`, 5, 60 * 60 * 1000);
    if (!gate.ok) return tooMany(gate.retryAfter, "Too many messages from this connection. Please try again a little later.");
    return createEnquiry(request, env);
  }
  if (method === "POST" && path[0] === "subscribers") {
    const gate = await rateLimit(env, `subscribe:${ip}`, 10, 60 * 60 * 1000);
    if (!gate.ok) return tooMany(gate.retryAfter, "Too many sign-ups from this connection. Please try again later.");
    return subscribe(request, env);
  }
  if (method === "POST" && path[0] === "applications") {
    const gate = await rateLimit(env, `application:${ip}`, 6, 60 * 60 * 1000);
    if (!gate.ok) return tooMany(gate.retryAfter, "Several applications have just been sent from this connection. Please try again later or call the office.");
    return createApplication(request, env);
  }
  if (method === "GET" && path[0] === "applications" && path[1] === "status") {
    const gate = await rateLimit(env, `status:${ip}`, 30, 60 * 60 * 1000);
    if (!gate.ok) return tooMany(gate.retryAfter, "Too many reference look-ups. Please try again in a little while.");
    return applicationStatus(env, url);
  }

  return bad("Not found", 404);
}

async function route(request, env, url) {
    if (url.pathname.startsWith("/api/")) {
      const verby = request.method.toUpperCase();
      if (verby !== "GET" && verby !== "HEAD" && !isSameOriginRequest(request)) {
        return json({ error: "That request was blocked for security reasons." }, 403);
      }
      try {
        await ensureDb(env);
        return await handleApi(request, env, url);
      } catch (error) {
        console.error("API error:", error?.stack || error);
        return json({ error: "The school server could not complete that request." }, 500);
      }
    }

    if (url.pathname === "/events.ics") {
      try {
        await ensureDb(env);
        const { results } = await env.DB.prepare(
          "SELECT id, title, starts_at, ends_at, location, description FROM events ORDER BY starts_at ASC",
        ).all();
        return new Response(buildCalendar(results || [], url.origin), {
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": 'attachment; filename="junior-high-school-events.ics"',
            "Cache-Control": "public, max-age=300",
          },
        });
      } catch (error) {
        console.error("Calendar error:", error?.stack || error);
        return new Response("The calendar is unavailable.", { status: 500 });
      }
    }

    const media = /^\/media\/(fliers|people)\/(.+)$/.exec(url.pathname);
    if (media) {
      await ensureDb(env);
      return serveMedia(env, media[1], decodeURIComponent(media[2]));
    }

    if (!env.ASSETS) return new Response("Static assets are not configured.", { status: 500 });

    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;

    const path = url.pathname.replace(/\/+$/, "");
    if (!path.includes(".")) {
      if (path === "/admin" || path.startsWith("/admin/")) {
        return env.ASSETS.fetch(new URL("/admin.html", url).toString());
      }
      return env.ASSETS.fetch(new URL("/index.html", url).toString());
    }

    return asset;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    try {
      response = await route(request, env, url);
    } catch (error) {
      console.error("Unhandled error:", error?.stack || error);
      response = new Response("The school website is temporarily unavailable.", {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    return withSecurityHeaders(response, url);
  },
};
