/* Shared security helpers: response hardening headers, same-origin request
   checks, client identification and database-backed rate limiting. */

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
].join("; ");

/* Headers added to every response the worker returns. */
export function withSecurityHeaders(response, url) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (!headers.has("Content-Security-Policy")) headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  if (url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/* Reject cross-site state-changing requests. SameSite cookies already stop the
   common case; this also blocks same-site sibling-origin forgery. */
export function isSameOriginRequest(request) {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export function clientKey(request) {
  const forwarded = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
  return String(forwarded).split(",")[0].trim().slice(0, 60).replace(/[^0-9a-zA-Z.:_-]/g, "") || "local";
}

/* Fixed-window counter kept in D1 so limits survive isolate restarts. */
export async function rateLimit(env, key, limit, windowMs, now = Date.now()) {
  if (!env.DB) return { ok: true };
  try {
    const row = await env.DB.prepare("SELECT window_start, count FROM rate_limits WHERE key = ?").bind(key).first();
    if (!row || now - Number(row.window_start) > windowMs) {
      await env.DB.prepare(
        `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
         ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`,
      )
        .bind(key, now)
        .run();
      return { ok: true };
    }
    if (Number(row.count) >= limit) {
      return { ok: false, retryAfter: Math.max(1, Math.ceil((Number(row.window_start) + windowMs - now) / 1000)) };
    }
    await env.DB.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").bind(key).run();
    return { ok: true };
  } catch {
    /* Never lock the school out of its own site because of a counter failure. */
    return { ok: true };
  }
}

export async function clearRateLimit(env, key) {
  try {
    await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?").bind(key).run();
  } catch {
    /* nothing to clear */
  }
}

export function tooMany(retryAfter, message) {
  return new Response(JSON.stringify({ error: message }), {
    status: 429,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": String(retryAfter || 60),
    },
  });
}
