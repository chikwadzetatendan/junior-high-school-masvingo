// Password hashing and session handling for the staff portal.

const encoder = new TextEncoder();
/* Cloudflare's WebCrypto caps PBKDF2 at 100,000 iterations and throws above
   that, so this is the highest count the Worker runtime will accept. */
const ITERATIONS = 100000;
const MAX_ITERATIONS = 100000;

function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const storedIterations = Number(parts[1]);
  const iterations =
    Number.isFinite(storedIterations) && storedIterations > 0
      ? Math.min(storedIterations, MAX_ITERATIONS)
      : ITERATIONS;
  const expected = fromBase64(parts[3]);
  const actual = await derive(password, fromBase64(parts[2]), iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i += 1) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

/* Session tokens are stored hashed, so a database leak does not hand out
   live staff sessions. */
async function tokenDigest(token) {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function sessionCookie(token, maxAgeSeconds, secure = false) {
  return [
    `jhs_session=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearedSessionCookie(secure = false) {
  return ["jhs_session=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0", secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

export function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

export async function createSession(env, adminId) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7;
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
  await env.DB.prepare("INSERT INTO sessions (token, admin_id, expires_at) VALUES (?, ?, ?)")
    .bind(await tokenDigest(token), adminId, expiresAt)
    .run();
  return token;
}

export async function getSession(request, env) {
  const token = readCookie(request, "jhs_session");
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT sessions.token, sessions.expires_at, admins.id AS admin_id, admins.username, admins.role
       FROM sessions JOIN admins ON admins.id = sessions.admin_id WHERE sessions.token = ?`,
  )
    .bind(await tokenDigest(token))
    .first();
  if (!row || row.expires_at < Date.now()) return null;
  return { token: row.token, adminId: row.admin_id, username: row.username, role: row.role || "admin" };
}

export async function destroySession(request, env) {
  const token = readCookie(request, "jhs_session");
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(await tokenDigest(token)).run();
}
