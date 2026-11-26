/* Storage and delivery for images uploaded through the portal: event fliers
   and profile photos. Objects live in the FILES key-value namespace under one
   prefix per kind and are served from /media/<kind>/<name>. */

const KINDS = ["fliers", "people"];
const SAFE_NAME = /^[a-zA-Z0-9._-]{1,140}$/;

export async function storeImage(env, kind, prefix, bytes, contentType, extension) {
  if (!env.FILES) throw new Error("File storage is not configured.");
  const name = `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  await env.FILES.put(`${kind}/${name}`, bytes, {
    metadata: { contentType, cacheControl: "public, max-age=31536000, immutable" },
  });
  return `/media/${kind}/${name}`;
}

export async function removeImage(env, publicUrl) {
  if (!env.FILES || typeof publicUrl !== "string") return;
  const match = new RegExp(`^/media/(${KINDS.join("|")})/([a-zA-Z0-9._-]{1,140})$`).exec(publicUrl);
  if (!match) return;
  try {
    await env.FILES.delete(`${match[1]}/${match[2]}`);
  } catch {
    /* a missing object is fine */
  }
}

export async function serveMedia(env, kind, name) {
  if (!env.FILES) return new Response(JSON.stringify({ error: "File storage is not configured." }), { status: 500 });
  if (!KINDS.includes(kind) || !SAFE_NAME.test(name)) return new Response("Not found", { status: 404 });
  const { value: bytes, metadata } = await env.FILES.getWithMetadata(`${kind}/${name}`, "arrayBuffer");
  if (!bytes) return new Response("Not found", { status: 404 });

  const contentType = metadata?.contentType || "image/jpeg";
  const headers = {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  /* Uploaded SVGs are treated as documents: no scripts, no navigation. */
  if (contentType.startsWith("image/svg")) {
    headers["Content-Security-Policy"] =
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
    headers["Content-Disposition"] = "inline";
  }
  return new Response(bytes, { headers });
}
