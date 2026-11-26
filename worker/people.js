/* Profile photos for school authorities, teachers and prefects. */

import { logActivity } from "./db.js";
import { storeImage, removeImage } from "./media.js";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
const bad = (message, status = 400) => json({ error: message }, status);

async function findPerson(env, id) {
  return env.DB.prepare("SELECT id, name, photo_url FROM staff WHERE id = ?").bind(id).first();
}

/* POST /api/admin/staff/:id/photo (multipart form-data, field "file") */
export async function uploadStaffPhoto(request, env, id, actor) {
  if (!env.FILES) return bad("File storage is not configured.", 500);
  const person = await findPerson(env, id);
  if (!person) return bad("That profile no longer exists.", 404);

  let form;
  try {
    form = await request.formData();
  } catch {
    return bad("Send the photo as a form upload.");
  }
  const file = form.get("file");
  if (!file || typeof file === "string") return bad("Choose a photo for this person.");
  const extension = TYPES[file.type];
  if (!extension) return bad("Photos must be a JPG, PNG or WebP image.");
  if (file.size > MAX_BYTES) return bad("That photo is larger than 5 MB. Please compress it first.");

  const photoUrl = await storeImage(env, "people", `staff-${id}`, await file.arrayBuffer(), file.type, extension);
  await env.DB.prepare("UPDATE staff SET photo_url = ? WHERE id = ?").bind(photoUrl, id).run();
  await removeImage(env, person.photo_url);
  await logActivity(env, actor || "portal", `Updated the photo for ${person.name}`);

  return json({ ok: true, photo_url: photoUrl });
}

/* DELETE /api/admin/staff/:id/photo */
export async function removeStaffPhoto(env, id, actor) {
  const person = await findPerson(env, id);
  if (!person) return bad("That profile no longer exists.", 404);
  await env.DB.prepare("UPDATE staff SET photo_url = NULL WHERE id = ?").bind(id).run();
  await removeImage(env, person.photo_url);
  if (person.photo_url) await logActivity(env, actor || "portal", `Removed the photo for ${person.name}`);
  return json({ ok: true, photo_url: null });
}
