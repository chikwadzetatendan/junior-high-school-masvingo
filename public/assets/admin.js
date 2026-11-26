/* Junior High School — staff portal
   Manage every part of the website: news, events, staff, gallery, FAQs,
   testimonials, announcements, applications, enquiries and subscribers. */

const $ = (selector, scope = document) => scope.querySelector(selector);
const root = $("#view-root");
const toastNode = $("#toast");

const state = { view: "overview", user: null, items: [] };

const PHOTOS = [
  "/assets/photos/netball-team.jpg",
  "/assets/photos/netball-play.jpg",
  "/assets/photos/netball-pair.jpg",
  "/assets/photos/netball-court.jpg",
  "/assets/photos/netball-squad.jpg",
  "/assets/photos/campus-learners.jpg",
  "/assets/photos/award-cheque.jpg",
  "/assets/photos/award-certificates.jpg",
  "/assets/photos/award-recognition.jpg",
  "/assets/photos/athletics-track.jpg",
  "/assets/photos/careers-day.jpg",
];

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? esc(value)
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const fmtDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? esc(value)
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
};

const TITLES = {
  overview: ["Overview", "What is happening across the website."],
  applications: ["Applications", "Online admission applications and their status."],
  enquiries: ["Enquiries", "Messages sent through the contact form."],
  news: ["News", "Publish announcements and letters to parents."],
  events: ["Events", "Keep the school calendar up to date."],
  staff: ["Staff", "Profiles shown on the About page."],
  gallery: ["Gallery", "Albums and photographs shown on the website."],
  testimonials: ["Testimonials", "Quotes shown in the voice strip on the home page."],
  faqs: ["FAQs", "Questions and answers shown in the help centre."],
  announcements: ["Announcements", "The banner strip at the top of the website."],
  subscribers: ["Subscribers", "People receiving school news by email."],
  users: ["Portal users", "Accounts that can sign in to this portal."],
  settings: ["School details", "Contact information, figures and the head's welcome."],
  security: ["Security", "Change the password for this portal."],
};

let toastTimer = null;
function toast(message, type = "success") {
  toastNode.textContent = message;
  toastNode.className = `toast show${type === "error" ? " error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastNode.className = "toast"), 3400);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {},
    ...options,
  });
  if (response.status === 401) {
    showLogin("Your session has ended. Please sign in again.");
    throw new Error("unauthenticated");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

/* ---------------- auth ---------------- */

function showLogin(message) {
  $("#portal-view").hidden = true;
  $("#login-view").hidden = false;
  const box = $("#login-message");
  if (message) {
    box.textContent = message;
    box.className = "form-message show error";
  } else {
    box.className = "form-message";
    box.textContent = "";
  }
}

function showPortal() {
  $("#login-view").hidden = true;
  $("#portal-view").hidden = false;
  $("#current-user").textContent = state.user ? `${state.user.username} (${state.user.role || "admin"})` : "";
  const isAdmin = !state.user || state.user.role === "admin";
  document.querySelectorAll(".admin-only").forEach((node) => (node.hidden = !isAdmin));
}

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const box = $("#login-message");
  const button = $("button[type=submit]", form);
  box.className = "form-message";
  button.disabled = true;
  button.textContent = "Signing in…";

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Sign in failed.");
    state.user = data.user;
    form.reset();
    showPortal();
    await go("overview");
  } catch (error) {
    box.className = "form-message show error";
    box.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
});

$("#logout-button").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } catch {
    /* ignore */
  }
  state.user = null;
  showLogin();
});

document.querySelectorAll(".portal-nav button").forEach((button) => {
  button.addEventListener("click", () => go(button.dataset.view));
});

/* ---------------- resource definitions ---------------- */

const CATEGORIES = ["School News", "Admissions", "Academics", "Achievements", "Sport", "Campus"];
const EVENT_CATEGORIES = ["Admissions", "Fees", "Academics", "School life"];

const RESOURCES = {
  news: {
    endpoint: "news",
    singular: "article",
    fields: [
      { name: "title", label: "Headline", required: true, full: true, max: 160 },
      { name: "category", label: "Category", list: CATEGORIES, default: "School News" },
      { name: "published_at", label: "Publication date", type: "date", required: true },
      { name: "excerpt", label: "Short summary", full: true, max: 400, placeholder: "One or two sentences for the news list." },
      { name: "body", label: "Article", type: "textarea", full: true, required: true, rows: 12 },
      { name: "image_url", label: "Image path", datalist: PHOTOS, placeholder: "/assets/photos/netball-team.jpg" },
      { name: "featured", label: "Feature on the home page", type: "checkbox" },
    ],
    columns: [
      { label: "Headline", value: (item) => `<a href="/news/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener">${esc(item.title)}</a>` },
      { label: "Category", value: (item) => esc(item.category) },
      { label: "Published", value: (item) => fmtDate(item.published_at) },
      { label: "Views", value: (item) => Number(item.views || 0).toLocaleString() },
    ],
    label: (item) => item.title,
  },
  events: {
    endpoint: "events",
    singular: "event",
    flier: true,
    fields: [
      { name: "title", label: "Event title", required: true, full: true, max: 160 },
      { name: "starts_at", label: "Starts", type: "datetime-local", required: true },
      { name: "ends_at", label: "Ends (optional)", type: "datetime-local" },
      { name: "location", label: "Location", max: 120 },
      {
        name: "image_url",
        label: "Event flier or photo",
        datalist: PHOTOS,
        placeholder: "/assets/photos/athletics-track.jpg",
        full: true,
      },
      { name: "description", label: "Details", type: "textarea", full: true, rows: 3 },
    ],
    columns: [
      {
        label: "Event",
        value: (item) =>
          `<span style="display:inline-flex;align-items:center;gap:0.55rem">${
            item.image_url
              ? `<img src="${esc(item.image_url)}" alt="" style="width:48px;height:34px;object-fit:cover;border-radius:5px;flex:none">`
              : ""
          }<span>${esc(item.title)}</span></span>`,
      },
      { label: "When", value: (item) => fmtDateTime(item.starts_at) },
      { label: "Where", value: (item) => esc(item.location || "—") },
    ],
    label: (item) => item.title,
  },
  staff: {
    endpoint: "staff",
    singular: "profile",
    photo: true,
    fields: [
      { name: "name", label: "Name", required: true, max: 120 },
      { name: "role", label: "Role", required: true, max: 120 },
      {
        name: "category",
        label: "Shown under",
        type: "select",
        options: [
          { value: "authority", label: "School authorities" },
          { value: "teacher", label: "Teaching staff" },
          { value: "prefect", label: "Prefects & captains" },
        ],
        default: "teacher",
      },
      { name: "department", label: "Department / class", max: 80 },
      { name: "photo_url", label: "Photo path", full: true, max: 400, placeholder: "Upload a photo below, or paste an image path" },
      { name: "sort_order", label: "Display order", type: "number", default: 100 },
      { name: "bio", label: "Short profile", type: "textarea", full: true, rows: 3, max: 800 },
    ],
    columns: [
      {
        label: "Name",
        value: (item) =>
          `<span style="display:inline-flex;align-items:center;gap:0.55rem">${
            item.photo_url
              ? `<img src="${esc(item.photo_url)}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex:none">`
              : ""
          }<span>${esc(item.name)}</span></span>`,
      },
      { label: "Role", value: (item) => esc(item.role) },
      {
        label: "Group",
        value: (item) =>
          esc({ authority: "Authority", teacher: "Teaching staff", prefect: "Prefect / captain" }[item.category] || "Teaching staff"),
      },
      { label: "Department", value: (item) => esc(item.department) },
      { label: "Order", value: (item) => item.sort_order },
    ],
    label: (item) => item.name,
  },
  testimonials: {
    endpoint: "testimonials",
    singular: "testimonial",
    fields: [
      { name: "name", label: "Name", required: true, max: 120 },
      { name: "role", label: "Role / relationship", max: 120, placeholder: "e.g. Parent, Form Two" },
      { name: "quote", label: "Quote", type: "textarea", full: true, required: true, rows: 4 },
      { name: "rating", label: "Rating (1–5)", type: "number", default: 5 },
      { name: "published", label: "Show on the website", type: "checkbox", default: true },
    ],
    columns: [
      { label: "Name", value: (item) => esc(item.name) },
      { label: "Quote", value: (item) => `<span class="muted-block">${esc(item.quote).slice(0, 90)}…</span>` },
      { label: "Rating", value: (item) => "★".repeat(item.rating) },
      { label: "Live", value: (item) => (item.published ? "Yes" : "No") },
    ],
    label: (item) => item.name,
  },
  faqs: {
    endpoint: "faqs",
    singular: "question",
    fields: [
      { name: "question", label: "Question", required: true, full: true, max: 240 },
      { name: "answer", label: "Answer", type: "textarea", full: true, required: true, rows: 4 },
      { name: "category", label: "Category", list: EVENT_CATEGORIES, default: "General" },
      { name: "sort_order", label: "Display order", type: "number", default: 100 },
    ],
    columns: [
      { label: "Question", value: (item) => esc(item.question) },
      { label: "Category", value: (item) => esc(item.category) },
      { label: "Order", value: (item) => item.sort_order },
    ],
    label: (item) => item.question,
  },
  announcements: {
    endpoint: "announcements",
    singular: "announcement",
    fields: [
      { name: "message", label: "Message", required: true, full: true, max: 300 },
      { name: "link_label", label: "Link label", max: 40, placeholder: "Apply online" },
      { name: "link_url", label: "Link URL", max: 300, placeholder: "/apply" },
      { name: "active", label: "Show this announcement", type: "checkbox", default: true },
    ],
    columns: [
      { label: "Message", value: (item) => esc(item.message) },
      { label: "Link", value: (item) => esc(item.link_label || "—") },
      { label: "Active", value: (item) => (item.active ? "Yes" : "No") },
    ],
    label: (item) => item.message,
  },
  albums: {
    endpoint: "albums",
    singular: "album",
    fields: [
      { name: "title", label: "Album title", required: true, max: 120 },
      { name: "description", label: "Description", full: true, max: 500 },
      { name: "cover_url", label: "Cover image path", datalist: PHOTOS, placeholder: "/assets/photos/netball-team.jpg" },
    ],
    columns: [
      { label: "Cover", value: (item) => (item.cover_url ? `<img src="${esc(item.cover_url)}" alt="" style="width:64px;height:44px;object-fit:cover;border-radius:4px">` : "—") },
      { label: "Album", value: (item) => esc(item.title) },
      { label: "Description", value: (item) => `<span class="muted-block">${esc(item.description || "—")}</span>` },
    ],
    label: (item) => item.title,
  },
  gallery: {
    endpoint: "gallery",
    singular: "photo",
    fields: [
      { name: "album_id", label: "Album", type: "select", albumOptions: true },
      { name: "title", label: "Title", max: 160 },
      { name: "image_url", label: "Image path", required: true, datalist: PHOTOS, placeholder: "/assets/photos/netball-team.jpg" },
      { name: "caption", label: "Caption", full: true, max: 400 },
      { name: "sort_order", label: "Display order", type: "number", default: 100 },
    ],
    columns: [
      { label: "Photo", value: (item) => `<img src="${esc(item.image_url)}" alt="" style="width:64px;height:44px;object-fit:cover;border-radius:4px">` },
      { label: "Title", value: (item) => esc(item.title || "—") },
      { label: "Album", value: (item) => esc(item.albumTitle || "—") },
      { label: "Order", value: (item) => item.sort_order },
    ],
    label: (item) => item.title || item.image_url,
  },
};

/* ---------------- generic resource view ---------------- */

function fieldMarkup(field, value, extras) {
  const id = `field-${field.name}`;
  const common = `id="${id}" name="${field.name}" ${field.required ? "required" : ""} ${
    field.max ? `maxlength="${field.max}"` : ""
  }`;
  let control;

  if (field.type === "textarea") {
    control = `<textarea ${common} rows="${field.rows || 4}" placeholder="${esc(field.placeholder || "")}">${esc(value ?? "")}</textarea>`;
  } else if (field.type === "checkbox") {
    return `<div class="field ${field.full ? "full" : ""}" style="justify-content:flex-end">
      <label style="display:flex;align-items:center;gap:0.5rem;font-weight:500">
        <input ${common} type="checkbox" style="width:auto" ${value ? "checked" : ""}> ${esc(field.label)}
      </label>
    </div>`;
  } else if (field.type === "select") {
    const options = (field.albumOptions ? extras.albums || [] : field.options || [])
      .map((option) =>
        typeof option === "string"
          ? { value: option, label: option }
          : { value: option.value, label: option.label },
      );
    control = `<select ${common}>
      ${field.albumOptions ? '<option value="">— No album —</option>' : ""}
      ${options
        .map(
          (option) =>
            `<option value="${esc(option.value)}" ${String(value) === String(option.value) ? "selected" : ""}>${esc(option.label)}</option>`,
        )
        .join("")}
    </select>`;
  } else {
    const list = field.list || field.datalist;
    control = `<input ${common} type="${field.type || "text"}" value="${esc(value ?? "")}" placeholder="${esc(field.placeholder || "")}" ${
      field.type === "number" ? 'min="0" step="1"' : ""
    } ${list ? `list="${id}-list"` : ""} autocomplete="off">
      ${
        list
          ? `<datalist id="${id}-list">${list.map((item) => `<option value="${esc(item)}"></option>`).join("")}</datalist>`
          : ""
      }`;
  }

  return `<div class="field ${field.full ? "full" : ""}">
    <label for="${id}">${esc(field.label)}</label>
    ${control}
  </div>`;
}

function defaultsFor(config) {
  const values = {};
  config.fields.forEach((field) => {
    if (field.type === "date") values[field.name] = new Date().toISOString().slice(0, 10);
    else if (field.type === "checkbox") values[field.name] = Boolean(field.default);
    else if (field.type === "number") values[field.name] = field.default ?? 0;
    else if (field.list) values[field.name] = field.list[0];
    else values[field.name] = "";
  });
  return values;
}

function flierStudioMarkup() {
  return `
    <div class="flier-studio" id="flier-studio">
      <div class="flier-preview">
        <img id="flier-preview-img" alt="Current flier for this event" hidden>
        <span id="flier-preview-empty">Save the event, then design or upload its flier.</span>
      </div>
      <div class="flier-controls">
        <h3>Flier studio</h3>
        <p class="muted small">Auto-design a flier from the event details, or upload your own artwork. Whichever you choose becomes the card picture on the website.</p>
        <div class="flier-row">
          <div class="field">
            <label for="flier-style">Design style</label>
            <select id="flier-style">
              <option value="classic">Classic — photo with navy banner</option>
              <option value="split">Split — navy panel and full photo</option>
              <option value="bold">Bold — large date with cream panel</option>
            </select>
          </div>
          <div class="field">
            <label for="flier-photo">Background photo</label>
            <select id="flier-photo">
              ${PHOTOS.map((photo) => `<option value="${esc(photo)}">${esc(photo.split("/").pop())}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="flier-actions">
          <button type="button" class="btn btn-primary btn-sm" id="flier-generate" disabled>Auto-design flier</button>
          <button type="button" class="btn btn-outline btn-sm" id="flier-upload" disabled>Upload image</button>
          <input type="file" id="flier-file" accept="image/jpeg,image/png,image/webp" hidden>
        </div>
        <p class="small muted" id="flier-hint">Save the event first, then design or upload its flier.</p>
      </div>
    </div>`;
}

function photoStudioMarkup() {
  return `
    <div class="photo-studio" id="photo-studio">
      <div class="photo-preview">
        <img id="photo-preview-img" alt="Current profile photo" hidden>
        <span id="photo-preview-empty">No photo</span>
      </div>
      <div class="photo-copy">
        <h3>Profile photo</h3>
        <p class="muted small" id="photo-hint">Save the profile first, then upload a photo. A square portrait works best.</p>
        <div class="flier-actions">
          <button type="button" class="btn btn-primary btn-sm" id="photo-upload" disabled>Upload photo</button>
          <button type="button" class="btn btn-outline btn-sm" id="photo-remove" disabled>Remove photo</button>
          <input type="file" id="photo-file" accept="image/jpeg,image/png,image/webp" hidden>
        </div>
      </div>
    </div>`;
}

function wirePhotoStudio(form) {
  const imageInput = form.elements.photo_url;
  const preview = $("#photo-preview-img");
  const previewEmpty = $("#photo-preview-empty");
  const uploadButton = $("#photo-upload");
  const removeButton = $("#photo-remove");
  const fileInput = $("#photo-file");
  const hint = $("#photo-hint");

  const show = (url) => {
    if (url) {
      preview.src = url;
      preview.hidden = false;
      previewEmpty.hidden = true;
    } else {
      preview.removeAttribute("src");
      preview.hidden = true;
      previewEmpty.hidden = false;
    }
  };

  const lock = (busy) => {
    const hasProfile = Boolean(form.id.value);
    uploadButton.disabled = busy || !hasProfile;
    removeButton.disabled = busy || !hasProfile || !imageInput.value;
  };

  uploadButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file || !form.id.value) return;
    if (file.size > 5 * 1024 * 1024) {
      toast("Keep the photo under 5 MB.", "error");
      fileInput.value = "";
      return;
    }
    const data = new FormData();
    data.append("file", file);
    uploadButton.textContent = "Uploading…";
    lock(true);
    try {
      const result = await api(`/api/admin/staff/${form.id.value}/photo`, { method: "POST", body: data });
      imageInput.value = result.photo_url;
      show(result.photo_url);
      toast("Photo uploaded.");
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
    } finally {
      fileInput.value = "";
      uploadButton.textContent = "Upload photo";
      lock(false);
    }
  });

  removeButton.addEventListener("click", async () => {
    if (!form.id.value) return;
    lock(true);
    try {
      await api(`/api/admin/staff/${form.id.value}/photo`, { method: "DELETE" });
      imageInput.value = "";
      show("");
      toast("Photo removed.");
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
    } finally {
      lock(false);
    }
  });

  return {
    refresh(item) {
      const enabled = Boolean(item && item.id);
      uploadButton.disabled = !enabled;
      removeButton.disabled = !enabled || !item.photo_url;
      hint.textContent = enabled
        ? "The photo appears on the Our people page and on About."
        : "Save the profile first, then upload a photo.";
      show(enabled ? item.photo_url : "");
    },
  };
}

function wireFlierStudio(form) {
  const imageInput = form.elements.image_url;
  const styleSelect = $("#flier-style");
  const photoSelect = $("#flier-photo");
  const generateButton = $("#flier-generate");
  const uploadButton = $("#flier-upload");
  const fileInput = $("#flier-file");
  const preview = $("#flier-preview-img");
  const previewEmpty = $("#flier-preview-empty");
  const hint = $("#flier-hint");

  const show = (url) => {
    if (url) {
      preview.src = url;
      preview.hidden = false;
      previewEmpty.hidden = true;
    } else {
      preview.removeAttribute("src");
      preview.hidden = true;
      previewEmpty.hidden = false;
    }
  };

  const lock = (busy) => {
    const hasEvent = Boolean(form.id.value);
    generateButton.disabled = busy || !hasEvent;
    uploadButton.disabled = busy || !hasEvent;
  };

  generateButton.addEventListener("click", async () => {
    if (!form.id.value) return;
    const original = generateButton.textContent;
    generateButton.textContent = "Designing…";
    lock(true);
    try {
      const result = await api(`/api/admin/events/${form.id.value}/flier/design`, {
        method: "POST",
        body: JSON.stringify({ style: styleSelect.value, photo: photoSelect.value }),
      });
      imageInput.value = result.image_url;
      show(result.image_url);
      toast("Flier designed and attached to the event.");
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
    } finally {
      generateButton.textContent = original;
      lock(false);
    }
  });

  uploadButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file || !form.id.value) return;
    if (file.size > 5 * 1024 * 1024) {
      toast("Keep the flier under 5 MB.", "error");
      fileInput.value = "";
      return;
    }
    const data = new FormData();
    data.append("file", file);
    lock(true);
    try {
      const result = await api(`/api/admin/events/${form.id.value}/flier`, { method: "POST", body: data });
      imageInput.value = result.image_url;
      show(result.image_url);
      toast("Flier uploaded.");
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
    } finally {
      fileInput.value = "";
      lock(false);
    }
  });

  return {
    refresh(item) {
      const enabled = Boolean(item && item.id);
      generateButton.disabled = !enabled;
      uploadButton.disabled = !enabled;
      hint.textContent = enabled
        ? "The website card updates as soon as you design or upload."
        : "Save the event first, then design or upload its flier.";
      show(enabled ? item.image_url : "");
    },
  };
}

async function renderResource(key) {
  const config = RESOURCES[key];
  const extras = { albums: [] };
  if (config.fields.some((field) => field.albumOptions)) {
    const albums = await api("/api/admin/albums");
    extras.albums = albums.items.map((album) => ({ value: album.id, label: album.title }));
    const albumNames = Object.fromEntries(albums.items.map((album) => [album.id, album.title]));
    state.albumNames = albumNames;
  }

  const { items } = await api(`/api/admin/${config.endpoint}`);
  if (state.albumNames) {
    items.forEach((item) => {
      item.albumTitle = state.albumNames[item.album_id] || "";
    });
  }
  state.items = items;

  const rows = items
    .map(
      (item) => `
    <tr>
      ${config.columns.map((column) => `<td>${column.value(item)}</td>`).join("")}
      <td class="actions">
        <button type="button" data-edit="${item.id}">Edit</button>
        <button type="button" class="danger" data-delete="${item.id}">Delete</button>
      </td>
    </tr>`,
    )
    .join("");

  root.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <div><h2 id="res-heading">New ${esc(config.singular)}</h2><p>${items.length} ${items.length === 1 ? "entry" : "entries"} on the website.</p></div>
        <button class="btn btn-outline btn-sm" type="button" id="res-reset">Clear form</button>
      </div>
      <form id="res-form">
        <input type="hidden" name="id">
        <div class="editor-grid">
          ${config.fields
            .map((field) => {
              const value =
                field.type === "checkbox"
                  ? Boolean(field.default)
                  : field.type === "number"
                    ? field.default ?? 0
                    : field.type === "date"
                      ? defaultsFor(config)[field.name]
                      : field.type === "select"
                        ? field.default ?? ""
                        : field.list
                          ? field.list[0]
                          : "";
              return fieldMarkup(field, value, extras);
            })
            .join("")}
        </div>
        ${config.photo ? photoStudioMarkup() : ""}
        ${config.flier ? flierStudioMarkup() : ""}
        <div class="editor-actions">
          <button class="btn btn-primary" type="submit">Save ${esc(config.singular)}</button>
          <button class="btn btn-outline" type="button" id="res-cancel" hidden>Cancel edit</button>
        </div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head"><div><h2>All ${esc(key)}</h2><p>Edit or remove entries below.</p></div></div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>${config.columns.map((column) => `<th>${esc(column.label)}</th>`).join("")}<th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="${config.columns.length + 1}"><div class="empty">Nothing here yet.</div></td></tr>`}</tbody>
        </table>
      </div>
    </div>`;

  const form = $("#res-form");
  const heading = $("#res-heading");
  const cancel = $("#res-cancel");
  const flierStudio = config.flier ? wireFlierStudio(form) : null;
  const photoStudio = config.photo ? wirePhotoStudio(form) : null;

  const reset = () => {
    form.reset();
    form.id.value = "";
    const defaults = defaultsFor(config);
    config.fields.forEach((field) => {
      const input = form.elements[field.name];
      if (!input) return;
      if (field.type === "checkbox") input.checked = Boolean(field.default);
      else if (field.type === "select") input.value = field.default ?? "";
      else input.value = defaults[field.name] ?? "";
    });
    heading.textContent = `New ${config.singular}`;
    cancel.hidden = true;
    if (flierStudio) flierStudio.refresh(null);
    if (photoStudio) photoStudio.refresh(null);
  };

  $("#res-reset").addEventListener("click", reset);
  cancel.addEventListener("click", reset);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {};
    config.fields.forEach((field) => {
      const input = form.elements[field.name];
      if (!input) return;
      payload[field.name] = field.type === "checkbox" ? input.checked : input.value;
    });
    const id = form.id.value;
    const button = $("button[type=submit]", form);
    button.disabled = true;
    button.textContent = "Saving…";

    try {
      await api(id ? `/api/admin/${config.endpoint}/${id}` : `/api/admin/${config.endpoint}`, {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      toast(id ? `${key === "news" ? "Article" : config.singular} updated.` : "Saved.");
      await renderResource(key);
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
      button.disabled = false;
      button.textContent = `Save ${config.singular}`;
    }
  });

  root.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.items.find((entry) => entry.id === Number(button.dataset.edit));
      if (!item) return;
      form.id.value = item.id;
      config.fields.forEach((field) => {
        const input = form.elements[field.name];
        if (!input) return;
        if (field.type === "checkbox") input.checked = Boolean(item[field.name]);
        else input.value = item[field.name] ?? "";
      });
      heading.textContent = `Edit ${config.singular}`;
      cancel.hidden = false;
      if (flierStudio) flierStudio.refresh(item);
      if (photoStudio) photoStudio.refresh(item);
      root.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  root.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      const item = state.items.find((entry) => entry.id === Number(button.dataset.delete));
      if (!item) return;
      if (!confirm(`Delete “${config.label(item)}”? This cannot be undone.`)) return;
      try {
        await api(`/api/admin/${config.endpoint}/${item.id}`, { method: "DELETE" });
        toast("Deleted.");
        await renderResource(key);
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });
}

/* ---------------- overview ---------------- */

function updatePills(counts) {
  const applications = $("#pill-applications");
  applications.textContent = counts.newApplications;
  applications.hidden = !counts.newApplications;
  const enquiries = $("#pill-enquiries");
  enquiries.textContent = counts.newEnquiries;
  enquiries.hidden = !counts.newEnquiries;
}

async function renderOverview() {
  const data = await api("/api/admin/overview");
  updatePills(data.counts);
  const c = data.counts;
  const max = Math.max(1, ...data.trend.map((row) => Number(row.count)));

  root.innerHTML = `
    <div class="stat-row">
      <div class="stat-tile"><strong>${c.newApplications}</strong><span>New applications</span></div>
      <div class="stat-tile"><strong>${c.newEnquiries}</strong><span>New enquiries</span></div>
      <div class="stat-tile"><strong>${c.news}</strong><span>News articles</span></div>
      <div class="stat-tile"><strong>${c.subscribers}</strong><span>Subscribers</span></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div><h2>Applications by month</h2><p>Online admission applications received.</p></div>
        <a class="btn btn-outline btn-sm" href="#" data-goto="applications">View applications</a>
      </div>
      ${
        data.trend.length
          ? `<div class="chart">${data.trend
              .map(
                (row) => `
              <div class="chart-col">
                <span class="chart-value">${row.count}</span>
                <div class="chart-bar" style="height:${Math.max(4, (Number(row.count) / max) * 100)}%"></div>
                <span class="chart-label">${esc(row.month)}</span>
              </div>`,
              )
              .join("")}</div>`
          : '<div class="empty">No applications yet.</div>'
      }
    </div>

    <div class="grid grid-2">
      <div class="panel">
        <div class="panel-head"><div><h2>Recent activity</h2><p>Actions taken in this portal.</p></div></div>
        ${
          data.activity.length
            ? `<ul class="activity-list">${data.activity
                .map(
                  (entry) => `<li><time>${fmtDateTime(entry.created_at)}</time><span>${esc(entry.action)}<br><span class="muted-block">${esc(entry.actor || "system")}</span></span></li>`,
                )
                .join("")}</ul>`
            : '<div class="empty">No activity recorded yet.</div>'
        }
      </div>
      <div class="panel">
        <div class="panel-head"><div><h2>Most read articles</h2><p>Total page views.</p></div></div>
        ${
          data.popular.length
            ? `<ul class="activity-list">${data.popular
                .map(
                  (item) => `<li><span>${esc(item.title)}</span><span class="muted-block" style="margin-left:auto">${Number(item.views).toLocaleString()}</span></li>`,
                )
                .join("")}</ul>`
            : '<div class="empty">No articles yet.</div>'
        }
        <hr class="rule">
        <div class="editor-actions" style="flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" type="button" data-goto="news">Write news</button>
          <button class="btn btn-outline btn-sm" type="button" data-goto="events">Add event</button>
          <button class="btn btn-outline btn-sm" type="button" data-goto="gallery">Upload photos</button>
          <button class="btn btn-outline btn-sm" type="button" data-goto="announcements">Announcement</button>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><div><h2>Website content</h2><p>A quick count of everything published.</p></div></div>
      <div class="grid grid-4" style="gap:0.8rem">
        ${[
          ["Events", c.events, "events"],
          ["Photos", c.images, "gallery"],
          ["Staff profiles", c.staff, "staff"],
          ["Testimonials", c.testimonials, "testimonials"],
          ["FAQs", c.faqs, "faqs"],
          ["Enquiries", c.enquiries, "enquiries"],
          ["Applications", c.applications, "applications"],
          ["Subscribers", c.subscribers, "subscribers"],
        ]
          .filter(([, value]) => value !== "")
          .map(
            ([label, value, view]) => `
          <button class="quicklink" type="button" data-goto="${view}" style="text-align:left">
            <strong style="font-size:1.5rem">${value}</strong>
            <span>${label}</span>
          </button>`,
          )
          .join("")}
      </div>
    </div>`;

  root.querySelectorAll("[data-goto]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      go(button.dataset.goto);
    });
  });
}

/* ---------------- csv export ---------------- */

function downloadCsv(filename, columns, rows) {
  const cell = (value) => {
    const text = String(value ?? "");
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [columns.map((column) => cell(column.label)).join(",")];
  rows.forEach((row) => lines.push(columns.map((column) => cell(column.value(row))).join(",")));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${rows.length} ${rows.length === 1 ? "row" : "rows"}.`);
}

/* ---------------- applications ---------------- */

const APPLICATION_STATUSES = ["new", "reviewing", "accepted", "waitlisted", "declined"];

async function renderApplications(filter = "all") {
  const { items } = await api(`/api/admin/applications${filter === "all" ? "" : `?status=${filter}`}`);
  const counts = await api("/api/admin/overview");
  updatePills(counts.counts);

  const documentLabel = { grade7: "Grade 7 slip", form4: "Form 4 results", other: "Supporting document" };

  root.innerHTML = `
    <div class="panel">
      <div class="admin-toolbar">
        <div class="chips">
          <button type="button" class="chip ${filter === "all" ? "active" : ""}" data-status-filter="all">All</button>
          ${APPLICATION_STATUSES.map(
            (status) =>
              `<button type="button" class="chip ${filter === status ? "active" : ""}" data-status-filter="${status}">${status}</button>`,
          ).join("")}
        </div>
        <div class="toolbar-actions">
          <button class="btn btn-outline btn-sm" type="button" id="export-applications" ${items.length ? "" : "disabled"}>Export CSV</button>
          <span class="muted-block">${items.length} ${items.length === 1 ? "application" : "applications"}</span>
        </div>
      </div>
      ${
        items.length
          ? items
              .map(
                (item) => `
          <article class="application-card">
            <header>
              <div>
                <h3>${esc(item.learner_name)}</h3>
                <div class="meta">${esc(item.ref)} &middot; ${esc(item.form)} &middot; submitted ${fmtDateTime(item.created_at)}</div>
              </div>
              <span class="badge badge-${esc(item.status)}">${esc(item.status)}</span>
            </header>
            <dl class="detail-grid">
              <div><dt>Guardian</dt><dd>${esc(item.guardian_name)} (${esc(item.relationship || "—")})</dd></div>
              <div><dt>Contact</dt><dd><a href="tel:${esc(item.phone)}">${esc(item.phone)}</a> &middot; <a href="mailto:${esc(item.email)}">${esc(item.email)}</a></dd></div>
              <div><dt>Date of birth</dt><dd>${esc(item.dob || "—")}</dd></div>
              <div><dt>Previous school</dt><dd>${esc(item.current_school || "—")}</dd></div>
              <div><dt>Grade Seven year</dt><dd>${esc(item.grade7_year || "—")}</dd></div>
              <div><dt>Address</dt><dd>${esc(item.address || "—")}</dd></div>
              <div><dt>Preferred options</dt><dd>${esc(item.subjects || "—")}</dd></div>
              <div><dt>Notes</dt><dd>${esc(item.message || "—")}</dd></div>
            </dl>
            <div class="doc-list">
              <span class="doc-list-title">Supporting documents</span>
              ${
                item.documents?.length
                  ? item.documents
                      .map(
                        (doc) => `
                    <a class="doc-link" href="/api/admin/documents/${doc.id}" target="_blank" rel="noopener">
                      <span aria-hidden="true">▤</span>
                      <span>${esc(documentLabel[doc.kind] || "Document")} — ${esc(doc.filename)}</span>
                      <span class="doc-size">${Math.max(1, Math.round(doc.size / 1024))} KB</span>
                    </a>`,
                      )
                      .join("")
                  : '<span class="muted-block">No documents attached.</span>'
              }
            </div>
            <div class="row-actions">
              <select data-app-status="${item.id}" aria-label="Application status">
                ${APPLICATION_STATUSES.map(
                  (status) => `<option value="${status}" ${item.status === status ? "selected" : ""}>${status}</option>`,
                ).join("")}
              </select>
              <a class="btn btn-outline btn-sm" href="mailto:${esc(item.email)}?subject=${encodeURIComponent(`Your ${item.form} application (${item.ref})`)}">Reply by email</a>
              <button class="btn btn-danger btn-sm" type="button" data-app-delete="${item.id}">Delete</button>
            </div>
          </article>`,
              )
              .join("")
          : '<div class="empty">No applications in this view.</div>'
      }
    </div>`;

  root.querySelectorAll("[data-status-filter]").forEach((chip) => {
    chip.addEventListener("click", () => renderApplications(chip.dataset.statusFilter));
  });

  const exportButton = $("#export-applications");
  if (exportButton) {
    exportButton.addEventListener("click", () => {
      downloadCsv(`applications-${new Date().toISOString().slice(0, 10)}.csv`, [
        { label: "Reference", value: (item) => item.ref },
        { label: "Learner", value: (item) => item.learner_name },
        { label: "Form", value: (item) => item.form },
        { label: "Status", value: (item) => item.status },
        { label: "Guardian", value: (item) => item.guardian_name },
        { label: "Relationship", value: (item) => item.relationship },
        { label: "Phone", value: (item) => item.phone },
        { label: "Email", value: (item) => item.email },
        { label: "Date of birth", value: (item) => item.dob },
        { label: "Previous school", value: (item) => item.current_school },
        { label: "Exam year", value: (item) => item.grade7_year },
        { label: "Address", value: (item) => item.address },
        { label: "Preferred subjects", value: (item) => item.subjects },
        { label: "Documents", value: (item) => (item.documents || []).map((doc) => doc.filename).join("; ") },
        { label: "Submitted", value: (item) => item.created_at },
      ], items);
    });
  }

  root.querySelectorAll("[data-app-status]").forEach((select) => {
    select.addEventListener("change", async () => {
      try {
        await api(`/api/admin/applications/${select.dataset.appStatus}`, {
          method: "PATCH",
          body: JSON.stringify({ status: select.value }),
        });
        toast("Application status updated.");
        await renderApplications(filter);
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });

  root.querySelectorAll("[data-app-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this application permanently? Its uploaded documents will also be removed.")) return;
      try {
        await api(`/api/admin/applications/${button.dataset.appDelete}`, { method: "DELETE" });
        toast("Application deleted.");
        await renderApplications(filter);
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });
}

/* ---------------- enquiries ---------------- */

async function renderEnquiries(filter = "all") {
  const { items } = await api(`/api/admin/enquiries${filter === "all" ? "" : `?status=${filter}`}`);
  const overview = await api("/api/admin/overview");
  updatePills(overview.counts);

  root.innerHTML = `
    <div class="panel">
      <div class="admin-toolbar">
        <div class="chips">
          <button type="button" class="chip ${filter === "all" ? "active" : ""}" data-status-filter="all">All</button>
          <button type="button" class="chip ${filter === "new" ? "active" : ""}" data-status-filter="new">New</button>
          <button type="button" class="chip ${filter === "handled" ? "active" : ""}" data-status-filter="handled">Handled</button>
        </div>
        <div class="toolbar-actions">
          <button class="btn btn-outline btn-sm" type="button" id="export-enquiries" ${items.length ? "" : "disabled"}>Export CSV</button>
          <span class="muted-block">${items.length} messages</span>
        </div>
      </div>
      ${
        items.length
          ? items
              .map(
                (item) => `
          <div class="enquiry-item">
            <header>
              <div>
                <h3>${esc(item.subject)}</h3>
                <div class="meta">${esc(item.name)} &middot; ${esc(item.email)}${item.phone ? ` &middot; ${esc(item.phone)}` : ""} &middot; ${fmtDateTime(item.created_at)}</div>
              </div>
              <span class="badge badge-${item.status === "new" ? "new" : "handled"}">${esc(item.status)}</span>
            </header>
            <p>${esc(item.message)}</p>
            <div class="row-actions">
              <button class="btn btn-outline btn-sm" type="button" data-status="${item.id}" data-value="${item.status === "new" ? "handled" : "new"}">
                Mark as ${item.status === "new" ? "handled" : "new"}
              </button>
              <a class="btn btn-primary btn-sm" href="mailto:${esc(item.email)}?subject=${encodeURIComponent(`Re: ${item.subject}`)}">Reply by email</a>
              <button class="btn btn-danger btn-sm" type="button" data-delete="${item.id}">Delete</button>
            </div>
          </div>`,
              )
              .join("")
          : '<div class="empty">No messages in this view.</div>'
      }
    </div>`;

  root.querySelectorAll("[data-status-filter]").forEach((chip) => {
    chip.addEventListener("click", () => renderEnquiries(chip.dataset.statusFilter));
  });

  const exportButton = $("#export-enquiries");
  if (exportButton) {
    exportButton.addEventListener("click", () => {
      downloadCsv(`enquiries-${new Date().toISOString().slice(0, 10)}.csv`, [
        { label: "Received", value: (item) => item.created_at },
        { label: "Name", value: (item) => item.name },
        { label: "Email", value: (item) => item.email },
        { label: "Phone", value: (item) => item.phone },
        { label: "Subject", value: (item) => item.subject },
        { label: "Message", value: (item) => item.message },
        { label: "Status", value: (item) => item.status },
      ], items);
    });
  }

  root.querySelectorAll("[data-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(`/api/admin/enquiries/${button.dataset.status}`, {
          method: "PATCH",
          body: JSON.stringify({ status: button.dataset.value }),
        });
        toast("Enquiry updated.");
        await renderEnquiries(filter);
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });

  root.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this message?")) return;
      try {
        await api(`/api/admin/enquiries/${button.dataset.delete}`, { method: "DELETE" });
        toast("Message deleted.");
        await renderEnquiries(filter);
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });
}

/* ---------------- subscribers ---------------- */

async function renderSubscribers() {
  const { items } = await api("/api/admin/subscribers");

  root.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <div><h2>Newsletter list</h2><p>${items.length} ${items.length === 1 ? "address" : "addresses"} receiving school news.</p></div>
        <div class="toolbar-actions">
          <button class="btn btn-outline btn-sm" type="button" id="export-subscribers" ${items.length ? "" : "disabled"}>Export CSV</button>
          <button class="btn btn-outline btn-sm" type="button" id="copy-emails" ${items.length ? "" : "disabled"}>Copy all emails</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Email</th><th>Subscribed</th><th></th></tr></thead>
          <tbody>
            ${
              items.length
                ? items
                    .map(
                      (item) => `<tr>
                        <td><a href="mailto:${esc(item.email)}">${esc(item.email)}</a></td>
                        <td>${fmtDate(item.created_at)}</td>
                        <td class="actions"><button type="button" class="danger" data-delete="${item.id}">Remove</button></td>
                      </tr>`,
                    )
                    .join("")
                : '<tr><td colspan="3"><div class="empty">No subscribers yet.</div></td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>`;

  const exportButton = $("#export-subscribers");
  if (exportButton) {
    exportButton.addEventListener("click", () => {
      downloadCsv(`newsletter-${new Date().toISOString().slice(0, 10)}.csv`, [
        { label: "Email", value: (item) => item.email },
        { label: "Subscribed", value: (item) => item.created_at },
      ], items);
    });
  }

  const copy = $("#copy-emails");
  if (copy) {
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(items.map((item) => item.email).join(", "));
        toast("Email addresses copied.");
      } catch {
        toast("Copy failed — select the addresses manually.", "error");
      }
    });
  }

  root.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("Remove this subscriber?")) return;
      try {
        await api(`/api/admin/subscribers/${button.dataset.delete}`, { method: "DELETE" });
        toast("Subscriber removed.");
        await renderSubscribers();
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });
}

/* ---------------- users ---------------- */

async function renderUsers() {
  const { items } = await api("/api/admin/users");

  root.innerHTML = `
    <div class="panel" style="max-width:640px">
      <div class="panel-head"><div><h2>Add a portal user</h2><p>Editors can publish content; administrators can also manage users and school details.</p></div></div>
      <form id="user-form">
        <div class="editor-grid">
          <div class="field"><label for="new-username">Username</label><input id="new-username" name="username" required minlength="3" autocomplete="off"></div>
          <div class="field"><label for="new-role">Role</label><select id="new-role" name="role"><option value="editor">Editor</option><option value="admin">Administrator</option></select></div>
          <div class="field full"><label for="new-password">Temporary password</label><input id="new-password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
        </div>
        <div class="editor-actions"><button class="btn btn-primary" type="submit">Create user</button></div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head"><div><h2>Accounts</h2><p>${items.length} users</p></div></div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Username</th><th>Role</th><th>Created</th><th></th></tr></thead>
          <tbody>
            ${items
              .map(
                (item) => `<tr>
                  <td>${esc(item.username)}${state.user && item.username === state.user.username ? ' <span class="muted-block">(you)</span>' : ""}</td>
                  <td><span class="badge ${item.role === "admin" ? "badge-accepted" : "badge-reviewing"}">${esc(item.role)}</span></td>
                  <td>${fmtDate(item.created_at)}</td>
                  <td class="actions">${
                    state.user && item.username === state.user.username
                      ? ""
                      : `<button type="button" class="danger" data-delete="${item.id}">Delete</button>`
                  }</td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>`;

  $("#user-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("button[type=submit]", form);
    button.disabled = true;
    try {
      await api("/api/admin/users", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
      });
      toast("User created.");
      await renderUsers();
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
      button.disabled = false;
    }
  });

  root.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this account? They will be signed out immediately.")) return;
      try {
        await api(`/api/admin/users/${button.dataset.delete}`, { method: "DELETE" });
        toast("User deleted.");
        await renderUsers();
      } catch (error) {
        if (error.message !== "unauthenticated") toast(error.message, "error");
      }
    });
  });
}

/* ---------------- settings ---------------- */

const SETTINGS_FIELDS = [
  ["school_name", "School name"],
  ["tagline", "Tagline"],
  ["motto", "Motto"],
  ["motto_meaning", "Motto meaning"],
  ["curriculum", "Curriculum"],
  ["levels", "Forms offered"],
  ["teacher_ratio", "Teacher to learner ratio"],
  ["olevel_pass", "O-Level pass rate (%)"],
  ["alevel_pass", "A-Level pass rate (%)"],
  ["hero_title", "Home page headline", "full"],
  ["hero_subtitle", "Home page intro", "full"],
  ["address", "Postal address"],
  ["phone", "Telephone"],
  ["email", "Email address"],
  ["office_hours", "Office hours"],
  ["head_name", "Head's name"],
  ["head_title", "Head's title"],
  ["admissions_year", "Admissions year"],
  ["whatsapp_number", "WhatsApp number"],
  ["facebook_url", "Facebook URL"],
  ["instagram_url", "Instagram URL"],
];

async function renderSettings() {
  const { settings } = await api("/api/settings");
  const input = ([key, label]) => `
    <div class="field">
      <label for="setting-${key}">${label}</label>
      <input id="setting-${key}" name="${key}" value="${esc(settings[key] || "")}" maxlength="400">
    </div>`;

  root.innerHTML = `
    <form class="panel" id="settings-form">
      <div class="panel-head">
        <div><h2>Public school details</h2><p>These appear across the website, in the header, footer and contact page.</p></div>
      </div>
      <div class="editor-grid">${SETTINGS_FIELDS.slice(0, 9).map(input).join("")}</div>
      <div class="editor-grid" style="margin-top:0.4rem">
        <div class="field full"><label for="setting-hero_title">Home page headline</label><input id="setting-hero_title" name="hero_title" value="${esc(settings.hero_title || "")}" maxlength="200"></div>
        <div class="field full"><label for="setting-hero_subtitle">Home page intro</label><textarea id="setting-hero_subtitle" name="hero_subtitle" rows="2" maxlength="400">${esc(settings.hero_subtitle || "")}</textarea></div>
      </div>
      <hr class="rule">
      <div class="editor-grid">${SETTINGS_FIELDS.slice(11, 14).map(input).join("")}</div>
      <hr class="rule">
      <div class="editor-grid">
        <div class="field">
          <label for="setting-admissions_open">Admissions</label>
          <select id="setting-admissions_open" name="admissions_open">
            <option value="1" ${settings.admissions_open === "1" ? "selected" : ""}>Open — accepting applications</option>
            <option value="0" ${settings.admissions_open !== "1" ? "selected" : ""}>Closed</option>
          </select>
        </div>
        ${input(["website_url", "Website URL"])}
        ${input(["office_hours", "Office hours"])}
        ${input(["head_name", "Director's name"])}
        ${input(["head_title", "Director's title"])}
        ${input(["admissions_year", "Admissions year"])}
        ${input(["whatsapp_number", "WhatsApp number"])}
        ${input(["facebook_url", "Facebook URL"])}
        ${input(["instagram_url", "Instagram URL"])}
        <div class="field full"><label for="setting-head_message">Welcome message from the director</label>
          <textarea id="setting-head_message" name="head_message" rows="7" maxlength="2000">${esc(settings.head_message || "")}</textarea>
        </div>
      </div>
      <div class="editor-actions"><button class="btn btn-primary" type="submit">Save school details</button></div>
    </form>`;

  $("#settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("button[type=submit]", form);
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
      });
      toast("School details saved.");
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Save school details";
    }
  });
}

/* ---------------- security ---------------- */

function renderSecurity() {
  root.innerHTML = `
    <div class="panel" style="max-width:560px">
      <div class="panel-head"><div><h2>Change password</h2><p>Use at least ten characters, mixing letters and numbers.</p></div></div>
      <form id="password-form">
        <div class="field"><label for="current-password">Current password</label><input id="current-password" name="current_password" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="new-password">New password</label><input id="new-password" name="new_password" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="field"><label for="confirm-password">Confirm new password</label><input id="confirm-password" name="confirm_password" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="editor-actions"><button class="btn btn-primary" type="submit">Update password</button></div>
      </form>
    </div>`;

  $("#password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.new_password.value !== form.confirm_password.value) {
      toast("The new passwords do not match.", "error");
      return;
    }
    const button = $("button[type=submit]", form);
    button.disabled = true;
    button.textContent = "Updating…";
    try {
      await api("/api/admin/password", {
        method: "POST",
        body: JSON.stringify({
          current_password: form.current_password.value,
          new_password: form.new_password.value,
        }),
      });
      form.reset();
      toast("Password updated.");
    } catch (error) {
      if (error.message !== "unauthenticated") toast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Update password";
    }
  });
}

/* ---------------- routing ---------------- */

async function go(view) {
  state.view = view;
  document.querySelectorAll(".portal-nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  const [title, subtitle] = TITLES[view] || TITLES.overview;
  $("#view-title").textContent = title;
  $("#view-subtitle").textContent = subtitle;
  root.innerHTML = '<div class="panel"><p class="muted">Loading…</p></div>';

  try {
    if (view === "overview") await renderOverview();
    else if (view === "applications") await renderApplications();
    else if (view === "enquiries") await renderEnquiries();
    else if (view === "subscribers") await renderSubscribers();
    else if (view === "users") await renderUsers();
    else if (view === "settings") await renderSettings();
    else if (view === "security") renderSecurity();
    else if (RESOURCES[view]) await renderResource(view);
  } catch (error) {
    if (error.message !== "unauthenticated") {
      root.innerHTML = `<div class="panel"><p class="form-message show error">${esc(error.message)}</p></div>`;
    }
  }
}

/* ---------------- start ---------------- */

(async function start() {
  try {
    const response = await fetch("/api/admin/me", { credentials: "same-origin" });
    if (!response.ok) return showLogin();
    const data = await response.json();
    state.user = data.user;
    showPortal();
    await go("overview");
  } catch {
    showLogin();
  }
})();
