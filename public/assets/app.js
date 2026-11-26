/* Junior High School — Masvingo
   Single-page application: client-side routing, live content and interactive widgets. */

const app = document.getElementById("app");
const toastNode = document.getElementById("toast");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dateOf = (value) => new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
const fmtDate = (value) => {
  const date = dateOf(value);
  return Number.isNaN(date.getTime()) ? esc(value) : `${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
};
const fmtTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const hours = date.getHours();
  return `${((hours + 11) % 12) + 1}:${String(date.getMinutes()).padStart(2, "0")}${hours >= 12 ? "pm" : "am"}`;
};
const shortDate = (value) => {
  const date = dateOf(value);
  return Number.isNaN(date.getTime()) ? { day: "--", month: "" } : { day: String(date.getDate()), month: MONTHS[date.getMonth()] };
};
const initials = (name) =>
  String(name || "")
    .replace(/^(Mr|Mrs|Ms|Dr|Miss)\.?\s+/i, "")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/* A portrait when the portal has one, otherwise the person's monogram. */
const personAvatar = (person, className) =>
  person.photo_url
    ? `<div class="${className} has-photo"><img src="${esc(person.photo_url)}" alt="${esc(person.name)}" loading="lazy"></div>`
    : `<div class="${className}" aria-hidden="true">${esc(initials(person.name))}</div>`;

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
    headers: options.body ? { "Content-Type": "application/json" } : { Accept: "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

const cache = new Map();
async function cached(path, ttl = 60000) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.time < ttl) return hit.data;
  const data = await api(path);
  cache.set(path, { data, time: Date.now() });
  return data;
}
const invalidateCache = () => cache.clear();

/* ---------------- header + chrome ---------------- */

const navToggle = document.querySelector(".nav-toggle");
const nav = document.getElementById("primary-nav");
navToggle.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(open));
});

function setActiveNav(path) {
  document.querySelectorAll("#primary-nav a").forEach((link) => {
    const href = link.getAttribute("href");
    const active = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

async function loadSite() {
  try {
    const site = await cached("/api/site", 120000);
    document.querySelectorAll("[data-setting]").forEach((node) => {
      const value = site.settings[node.dataset.setting];
      if (!value) return;
      node.textContent = value;
    });
    document.querySelectorAll("[data-setting-href]").forEach((node) => {
      const value = site.settings[node.dataset.settingHref];
      if (value) node.href = `tel:${value.replace(/\s/g, "")}`;
    });

    const socials = {
      facebook: site.settings.facebook_url,
      instagram: site.settings.instagram_url,
      whatsapp: site.settings.whatsapp_number ? `https://wa.me/${site.settings.whatsapp_number.replace(/\D/g, "")}` : "",
    };
    document.querySelectorAll("[data-social]").forEach((node) => {
      const url = socials[node.dataset.social];
      if (url) {
        node.href = url;
        node.hidden = false;
      }
    });

    const bar = document.getElementById("announcement");
    const announcement = site.announcement;
    const dismissed = localStorage.getItem("jhs-announcement");
    if (announcement && dismissed !== String(announcement.id)) {
      document.getElementById("announcement-text").textContent = announcement.message;
      const link = document.getElementById("announcement-link");
      if (announcement.link_url) {
        link.href = announcement.link_url;
        link.textContent = announcement.link_label || "Read more";
        link.hidden = false;
      }
      bar.hidden = false;
    }
    document.getElementById("announcement-close").addEventListener("click", () => {
      bar.hidden = true;
      if (announcement) localStorage.setItem("jhs-announcement", String(announcement.id));
    });
  } catch {
    /* the static copy in the shell remains */
  }
}

/* ---------------- search ---------------- */

const overlay = document.getElementById("search-overlay");
const searchInput = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
let searchTimer = null;

function openSearch() {
  overlay.hidden = false;
  document.body.classList.add("no-scroll");
  setTimeout(() => searchInput.focus(), 30);
}
function closeSearch() {
  overlay.hidden = true;
  document.body.classList.remove("no-scroll");
  searchInput.value = "";
  searchResults.innerHTML = '<p class="search-hint">Start typing to search the whole site.</p>';
}

document.getElementById("search-open").addEventListener("click", openSearch);
document.getElementById("search-close").addEventListener("click", closeSearch);
overlay.addEventListener("click", (event) => {
  if (event.target === overlay) closeSearch();
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    overlay.hidden ? openSearch() : closeSearch();
  }
  if (event.key === "Escape" && !overlay.hidden) closeSearch();
});

searchInput.addEventListener("input", () => {
  const term = searchInput.value.trim();
  clearTimeout(searchTimer);
  if (term.length < 2) {
    searchResults.innerHTML = '<p class="search-hint">Type at least two characters.</p>';
    return;
  }
  searchResults.innerHTML = '<div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div>';
  searchTimer = setTimeout(async () => {
    try {
      const data = await api(`/api/search?q=${encodeURIComponent(term)}`);
      const groups = [
        ["News", data.news.map((item) => ({ href: `/news/${item.slug}`, title: item.title, meta: item.category }))],
        ["Events", data.events.map((item) => ({ href: "/events", title: item.title, meta: fmtDate(item.starts_at) }))],
        ["Staff", data.staff.map((item) => ({ href: "/leadership", title: item.name, meta: item.role }))],
        ["Questions", data.faqs.map((item) => ({ href: "/faq", title: item.question, meta: "FAQ" }))],
      ].filter(([, items]) => items.length);

      searchResults.innerHTML = groups.length
        ? groups
            .map(
              ([label, items]) => `
          <div class="search-group">
            <h3>${label}</h3>
            ${items
              .map(
                (item) => `<a href="${item.href}" data-link class="search-item">
                  <strong>${esc(item.title)}</strong><span>${esc(item.meta)}</span></a>`,
              )
              .join("")}
          </div>`,
            )
            .join("")
        : `<p class="search-hint">No results for “${esc(term)}”.</p>`;
    } catch {
      searchResults.innerHTML = '<p class="search-hint">Search is unavailable right now.</p>';
    }
  }, 220);
});

/* ---------------- lightbox ---------------- */

const lightbox = document.getElementById("lightbox");
let lightboxPhotos = [];
let lightboxIndex = 0;

function showPhoto(index) {
  if (!lightboxPhotos.length) return;
  lightboxIndex = (index + lightboxPhotos.length) % lightboxPhotos.length;
  const photo = lightboxPhotos[lightboxIndex];
  const image = document.getElementById("lightbox-image");
  image.src = photo.image_url;
  image.alt = photo.title || photo.caption || "School photograph";
  document.getElementById("lightbox-caption").textContent = [photo.title, photo.caption].filter(Boolean).join(" — ");
  if (image.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    image.animate(
      [
        { opacity: 0, transform: "scale(0.94)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
    );
  }
}
function openLightbox(photos, index) {
  lightboxPhotos = photos;
  lightbox.hidden = false;
  document.body.classList.add("no-scroll");
  showPhoto(index);
}
function closeLightbox() {
  lightbox.hidden = true;
  document.body.classList.remove("no-scroll");
}
lightbox.querySelector(".lightbox-close").addEventListener("click", closeLightbox);
lightbox.querySelector(".prev").addEventListener("click", () => showPhoto(lightboxIndex - 1));
lightbox.querySelector(".next").addEventListener("click", () => showPhoto(lightboxIndex + 1));
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) closeLightbox();
});
document.addEventListener("keydown", (event) => {
  if (lightbox.hidden) return;
  if (event.key === "Escape") closeLightbox();
  if (event.key === "ArrowLeft") showPhoto(lightboxIndex - 1);
  if (event.key === "ArrowRight") showPhoto(lightboxIndex + 1);
});

/* ---------------- shared components ---------------- */

function newsCard(item) {
  return `
    <article class="news-card reveal">
      <a class="news-card-media" href="/news/${encodeURIComponent(item.slug)}" data-link>
        ${
          item.image_url
            ? `<img src="${esc(item.image_url)}" alt="" loading="lazy">`
            : '<div class="news-card-placeholder">JHS</div>'
        }
      </a>
      <div class="news-card-body">
        <span class="tag">${esc(item.category)}</span>
        <h3><a href="/news/${encodeURIComponent(item.slug)}" data-link>${esc(item.title)}</a></h3>
        <p>${esc(item.excerpt)}</p>
        <div class="meta-row">
          <span>${fmtDate(item.published_at)}</span>
          ${item.views ? `<span>${Number(item.views).toLocaleString()} views</span>` : ""}
        </div>
      </div>
    </article>`;
}

function eventRow(event) {
  const { day, month } = shortDate(event.starts_at);
  const start = fmtTime(event.starts_at) || "All day";
  const end = event.ends_at ? ` – ${fmtTime(event.ends_at)}` : "";
  const meta = [start + end, event.location].filter(Boolean).join(" · ");
  return `
    <article class="event-card reveal">
      <div class="event-card-media${event.image_url ? "" : " no-image"}">
        ${
          event.image_url
            ? `<img src="${esc(event.image_url)}" alt="${esc(event.title)}" loading="lazy">`
            : '<span class="event-card-mark">JHS</span>'
        }
        <span class="event-flag"><strong>${day}</strong><span>${month}</span></span>
      </div>
      <div class="event-card-body">
        <p class="event-kicker">${esc(meta)}</p>
        <h3>${esc(event.title)}</h3>
        ${event.description ? `<p class="event-card-text">${esc(event.description)}</p>` : ""}
      </div>
      <button type="button" class="event-card-ics" data-ics-id="${event.id}">Add to calendar</button>
    </article>`;
}

function pageHero(eyebrow, title, lead) {
  return `
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">${esc(eyebrow)}</p>
        <h1>${esc(title)}</h1>
        <p>${esc(lead)}</p>
      </div>
    </section>`;
}

/* ---------------- events calendar ---------------- */

const eventStore = new Map();
const pad2 = (value) => String(value).padStart(2, "0");
const dateKey = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const keyOf = (value) => {
  const date = dateOf(value);
  return Number.isNaN(date.getTime()) ? "" : dateKey(date);
};
const byStart = (a, b) => new Date(a.starts_at) - new Date(b.starts_at);

function registerEvents(items) {
  (items || []).forEach((item) => eventStore.set(String(item.id), item));
}

function icsStamp(date) {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

/* School events are wall-clock times, so the file carries a floating local
   time instead of a UTC instant that would drift with the visitor's zone. */
function icsDate(value, dateOnly) {
  const date = dateOf(value);
  if (Number.isNaN(date.getTime())) return "";
  if (dateOnly) return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}00`;
}

function downloadEvent(item) {
  const allDay = !String(item.starts_at).includes("T");
  const start = icsDate(item.starts_at, allDay);
  const end = item.ends_at ? icsDate(item.ends_at, allDay) : "";
  if (!start) return toast("This event has no valid date yet.", "error");
  const clean = (value) => String(value || "").replace(/\\/g, "\\\\").replace(/[;,]/g, (match) => `\\${match}`).replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Junior High School Masvingo//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:jhs-event-${item.id}@juniorhighschool.ac.zw`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `${allDay ? "DTSTART;VALUE=DATE" : "DTSTART"}:${start}`,
  ];
  if (end) lines.push(`${allDay ? "DTEND;VALUE=DATE" : "DTEND"}:${end}`);
  lines.push(
    `SUMMARY:${clean(item.title || "School event")}`,
    `DESCRIPTION:${clean(item.description || "")}`,
    `LOCATION:${clean(item.location || "Junior High School, Masvingo")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  );
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${String(item.title || "school-event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast("Calendar file downloaded — open it to add the event.");
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-ics-id]");
  if (!button) return;
  event.preventDefault();
  const item = eventStore.get(String(button.dataset.icsId));
  if (!item) {
    toast("That event could not be found. Refresh the page and try again.", "error");
    return;
  }
  downloadEvent(item);
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function calendarMarkup(items, cursor, selectedKey) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthPrefix = `${year}-${pad2(month + 1)}`;
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  const todayKey = dateKey(new Date());
  const monthEvents = items.filter((item) => keyOf(item.starts_at).startsWith(monthPrefix));
  const selectedEvents = items.filter((item) => keyOf(item.starts_at) === selectedKey).sort(byStart);
  const cells = [];

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const key = dateKey(date);
    const dayEvents = items.filter((item) => keyOf(item.starts_at) === key).sort(byStart);
    const classes = ["cal-day"];
    if (date.getMonth() !== month) classes.push("is-out");
    if (key === todayKey) classes.push("is-today");
    if (key === selectedKey) classes.push("is-selected");
    if (dayEvents.length) classes.push("has-events");
    cells.push(`
      <button type="button" class="${classes.join(" ")}" data-cal-day="${key}" aria-label="${fmtDate(key)}${dayEvents.length ? `, ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}` : ""}">
        <span class="cal-day-num">${date.getDate()}</span>
        ${dayEvents.length ? `<span class="cal-day-tag">${esc(dayEvents[0].title)}</span><span class="cal-dots">${dayEvents.slice(0, 3).map(() => "<i></i>").join("")}</span>` : ""}
      </button>`);
  }

  return `
    <div class="cal-card">
      <div class="cal-head">
        <div>
          <p class="eyebrow">Month view</p>
          <h2>${MONTHS_LONG[month]} ${year}</h2>
          <p class="muted small" style="margin:0">${monthEvents.length} event${monthEvents.length === 1 ? "" : "s"} this month</p>
        </div>
        <div class="cal-nav">
          <button type="button" class="round-button" data-cal="prev" aria-label="Previous month">‹</button>
          <button type="button" class="btn btn-outline btn-sm" data-cal="today">Today</button>
          <button type="button" class="round-button" data-cal="next" aria-label="Next month">›</button>
        </div>
      </div>
      <div class="cal-weekdays" aria-hidden="true">${WEEKDAYS.map((day) => `<span>${day}</span>`).join("")}</div>
      <div class="cal-grid">${cells.join("")}</div>
      <div class="cal-legend">
        <span><i style="background:var(--gold)"></i>Today</span>
        <span><i style="background:var(--sky)"></i>Event day</span>
        <span><i style="background:var(--line)"></i>No events</span>
      </div>
      <div class="cal-panel" id="cal-panel">
        <h3 style="font-size:1.05rem">${fmtDate(selectedKey)}</h3>
        ${
          selectedEvents.length
            ? selectedEvents
                .map(
                  (item) => `
              <article class="cal-event">
                <div class="cal-event-time">${fmtTime(item.starts_at) || "All day"}${item.ends_at ? ` – ${fmtTime(item.ends_at)}` : ""}</div>
                <div>
                  <h4>${esc(item.title)}</h4>
                  <p>${esc(item.description || "")}</p>
                  ${item.location ? `<span class="meta-row" style="display:inline-flex;margin-top:0.3rem">${esc(item.location)}</span>` : ""}
                </div>
                <button type="button" class="btn btn-outline btn-sm" data-ics-id="${item.id}">Add to calendar</button>
              </article>`,
                )
                .join("")
            : '<p class="muted small" style="margin:0">Nothing scheduled for this day. Highlighted days have events.</p>'
        }
      </div>
    </div>`;
}

/* ---------------- views ---------------- */

async function viewHome() {
  const [site, news, events, gallery, testimonials] = await Promise.all([
    cached("/api/site"),
    cached("/api/news?limit=3"),
    cached("/api/events"),
    cached("/api/gallery"),
    cached("/api/testimonials"),
  ]);
  const s = site.settings;
  registerEvents(events.items);
  const upcoming = events.items
    .filter((event) => new Date(event.starts_at) >= new Date(new Date().toDateString()))
    .slice(0, 3);
  const photos = gallery.albums.flatMap((album) => album.items.slice(0, 2)).slice(0, 4);
  const year = s.admissions_year || "2027";

  return {
    title: `${s.school_name || "Junior High School"}, Masvingo — ${s.motto || "After Instruction, We Soar"}`,
    description: s.tagline,
    html: `
      <section class="hero hero-split">
        <div class="wrap hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">Cambridge Centre &middot; Rhodhene, Masvingo</p>
            <h1>${esc(s.hero_title || "A school that expects the best")}</h1>
            <p class="hero-lead">${esc(s.hero_subtitle || s.tagline)}</p>
            <div class="hero-actions">
              <a class="btn btn-gold" href="/apply" data-link>Apply for ${esc(year)}</a>
              <a class="btn btn-ghost" href="/about" data-link>Discover the school</a>
            </div>
            <div class="hero-motto">${esc(s.motto)}<span>${esc(s.motto_meaning)}</span></div>
          </div>
          <div class="hero-media">
            <img src="/assets/photos/campus-learners.jpg" alt="Learners walking between classes at Junior High School, Masvingo" fetchpriority="high">
            <div class="hero-badge"><strong>${esc(s.alevel_pass)}%</strong><span>A-Level pass rate</span></div>
            ${
              s.admissions_open === "1"
                ? `<a class="hero-card" href="/apply" data-link>
                    <span class="hero-card-tag">Admissions open</span>
                    <strong>${esc(year)} Form One intake</strong>
                    <span>Apply online in three minutes →</span>
                  </a>`
                : ""
            }
          </div>
        </div>
      </section>

      <section class="stats">
        <div class="wrap"><div class="stats-grid">
          <div class="stat"><strong data-count="${esc(s.alevel_pass)}%">${esc(s.alevel_pass)}%</strong><span>Cambridge A-Level</span></div>
          <div class="stat"><strong data-count="${esc(s.olevel_pass)}%">${esc(s.olevel_pass)}%</strong><span>Cambridge O-Level</span></div>
          <div class="stat"><strong>${esc(s.levels)}</strong><span>Form One to Upper Sixth</span></div>
          <div class="stat"><strong>${esc(s.teacher_ratio)}</strong><span>Teacher to learner</span></div>
        </div></div>
      </section>

      <section class="section section-cream">
        <div class="wrap award-band">
          <figure class="award-band-media">
            <img src="/assets/photos/award-cheque.jpg" alt="The Farm X team receiving the 2026 National Company of the Year second runner-up award" loading="lazy">
            <figcaption>Farm X at the Junior Achievement Zimbabwe national awards, October 2026</figcaption>
          </figure>
          <div>
            <p class="eyebrow">National recognition</p>
            <h2>Second runner-up, National Company of the Year 2026</h2>
            <p>Junior High's Farm X company was named second runner-up at the 2026 National Company of the Year awards, receiving a US$200 prize and a recognition certificate.</p>
            <p>The awards, run by Junior Achievement Zimbabwe, test learner companies on their product, their finances and the quality of their presentation to judges.</p>
            <a class="link-arrow" href="/news/national-company-of-the-year-2026" data-link>Read the story</a>
          </div>
        </div>
      </section>

      <section class="section section-white">
        <div class="wrap">
          <div class="section-head">
            <div><p class="eyebrow">Why families choose us</p><h2>Small enough to know every learner</h2>
            <p>Three things shape the day at Junior High: teaching that is planned properly, teachers who notice, and afternoons worth turning up for.</p></div>
            <a class="link-arrow" href="/academics" data-link>Academics</a>
          </div>
          <div class="grid grid-3">
            <article class="card feature-card reveal">
              <div class="card-icon">∑</div>
              <h3>Teaching that is checked</h3>
              <p class="muted">Weekly class tests, marked books and a clinic every week for each subject. Reports go home every term.</p>
            </article>
            <article class="card feature-card reveal">
              <div class="card-icon">⚗</div>
              <h3>Practical from Form One</h3>
              <p class="muted">Science in the laboratory, ICT in the computer room, agriculture on the school plot — not only on paper.</p>
            </article>
            <article class="card feature-card reveal">
              <div class="card-icon">◈</div>
              <h3>Something after 15:40</h3>
              <p class="muted">Four houses, athletics, netball, debate, marimba and the science club that keeps winning provincial awards.</p>
            </article>
          </div>
        </div>
      </section>

      <section class="section section-cream">
        <div class="wrap">
          <div class="section-head">
            <div><p class="eyebrow">Latest news</p><h2>From the school</h2></div>
            <a class="link-arrow" href="/news" data-link>All news</a>
          </div>
          <div class="grid grid-3">${news.items.map(newsCard).join("")}</div>
        </div>
      </section>

      <section class="section section-white">
        <div class="wrap split">
          <div class="welcome-panel reveal">
            <p class="eyebrow">From the Head</p>
            <blockquote>${esc((s.head_message || "").split(".")[0])}.</blockquote>
            <p class="muted">${esc(s.head_message || "")}</p>
            <div class="signature">
              <div class="avatar">${esc(initials(s.head_name))}</div>
              <div><strong>${esc(s.head_name)}</strong><span>${esc(s.head_title)}</span></div>
            </div>
          </div>
          <div>
            <p class="eyebrow">Life at the school</p>
            <h2>Have a look around</h2>
            <div class="mini-gallery">
              ${photos
                .map(
                  (photo, index) => `
                <button type="button" class="mini-gallery-item" data-photo="${index}">
                  <img src="${esc(photo.image_url)}" alt="${esc(photo.title || "School photograph")}" loading="lazy">
                </button>`,
                )
                .join("")}
            </div>
            <p style="margin-top:1.4rem"><a class="link-arrow" href="/gallery" data-link>Open the gallery</a></p>
          </div>
        </div>
      </section>

      ${
        testimonials.items.length
          ? `<section class="section section-navy">
              <div class="wrap">
                <div class="section-head">
                  <div><p class="eyebrow">In the news</p><h2>What the school is saying</h2></div>
                </div>
                <div class="testimonial-track" data-testimonials>
                  ${testimonials.items
                    .map(
                      (item) => `
                    <figure class="testimonial">
                      <div class="quote-mark" aria-hidden="true">“</div>
                      <blockquote>“${esc(item.quote)}”</blockquote>
                      <figcaption><strong>${esc(item.name)}</strong><span>${esc(item.role)}</span></figcaption>
                    </figure>`,
                    )
                    .join("")}
                </div>
                <div class="track-controls">
                  <button type="button" class="round-button" data-track="prev" aria-label="Previous testimonial">‹</button>
                  <button type="button" class="round-button" data-track="next" aria-label="Next testimonial">›</button>
                </div>
              </div>
            </section>`
          : ""
      }

      <section class="section section-cream">
        <div class="wrap">
          <div class="section-head">
            <div><p class="eyebrow">Calendar</p><h2>What's coming up</h2></div>
            <a class="link-arrow" href="/events" data-link>Full calendar</a>
          </div>
          <div class="event-grid">${upcoming.length ? upcoming.map(eventRow).join("") : '<div class="empty">No events scheduled.</div>'}</div>
          <div class="cta cta-stacked">
            <div>
              <h2>Ready to apply?</h2>
              <p>The online form takes about three minutes. You will get a reference number to track your application.</p>
            </div>
            <div class="hero-actions">
              <a class="btn btn-gold" href="/apply" data-link>Start an application</a>
              <a class="btn btn-ghost" href="/admissions" data-link>What you need</a>
            </div>
          </div>
        </div>
      </section>`,
    mount: () => {
      const track = document.querySelector("[data-testimonials]");
      document.querySelectorAll("[data-track]").forEach((button) => {
        button.addEventListener("click", () => {
          const width = track.querySelector(".testimonial")?.offsetWidth || 320;
          track.scrollBy({ left: (button.dataset.track === "next" ? 1 : -1) * (width + 20), behavior: "smooth" });
        });
      });
      document.querySelectorAll("[data-photo]").forEach((button) => {
        button.addEventListener("click", () => openLightbox(photos, Number(button.dataset.photo)));
      });
    },
  };
}

async function viewAbout() {
  const [site, staff] = await Promise.all([cached("/api/site"), cached("/api/staff")]);
  const s = site.settings;
  return {
    title: `About — ${s.school_name}`,
    html: `
      ${pageHero("About us", "Who we are", "A school built on steady work, good manners and the conviction that every learner deserves a fair chance.")}
      <section class="section section-cream">
        <div class="wrap split">
          <div>
            <p class="eyebrow">Our story</p>
            <h2>A Cambridge school in Rhodhene</h2>
            <p class="muted">Junior High School is a private day and boarding school in the low-density suburb of Rhodhene, Masvingo. It offers the Cambridge syllabus from Form One to Upper Sixth, and has become one of the province's consistently strong Cambridge centres.</p>
            <p class="muted">The A-Level programme began in 2022 and recorded 100% passes in 2023 and 2024, then 98% in 2025 — a year in which four learners achieved 20 straight points. At O-Level, the 2025 class recorded an 81% pass rate, with fifteen candidates achieving five As and above.</p>
            <p class="muted">Beyond the classroom, learners compete in debate and public speaking — the club won four medals at the Pan-African finals in Nairobi in 2025 — and take part in sport, chess, business, drama and the MB Robotics and AI club.</p>
          </div>
          <div class="crest-frame">
            <img src="/assets/logo.webp" alt="The Junior High School crest">
          </div>
        </div>
      </section>

      <section class="section section-white">
        <div class="wrap grid grid-2">
          <div class="card reveal">
            <p class="eyebrow">Vision</p>
            <h3>A centre of excellence, and well-rounded learners</h3>
            <p class="muted">To be a centre of excellence where every member of the school community values learning, and where well-rounded individuals leave with the skills and mindset for a life of fulfilment, purpose and success.</p>
          </div>
          <div class="card reveal">
            <p class="eyebrow">Mission</p>
            <h3>Preparation for the world</h3>
            <p class="muted">To prepare students for the world by giving them a well-rounded education that connects them to their future — academically, socially and personally.</p>
          </div>
        </div>
      </section>

      <section class="section section-cream">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Our motto</p><h2>${esc(s.motto)}</h2><p>“${esc(s.motto_meaning)}” — three words our learners hear often.</p></div></div>
          <div class="values">
            <div class="value"><h3>Excellence</h3><p>We aim high in every classroom, on every field and in every club, and we measure ourselves honestly against that standard.</p></div>
            <div class="value"><h3>Integrity</h3><p>We tell the truth about our work. Honest effort and honest results matter more than easy wins.</p></div>
            <div class="value"><h3>Respect</h3><p>Every learner, teacher, parent and visitor is entitled to courtesy. We disagree without cruelty.</p></div>
            <div class="value"><h3>Tolerance</h3><p>We learn from people who think differently, and we make room for every learner to belong.</p></div>
            <div class="value"><h3>Passion</h3><p>Curiosity and enthusiasm are welcome here — in the laboratory, the debate hall, the pool and on the stage.</p></div>
            <div class="value"><h3>Determination</h3><p>We finish what we start, and we come back after a setback with a better plan.</p></div>
          </div>
        </div>
      </section>

      <section class="section section-white">
        <div class="wrap">
          <div class="section-head">
            <div><p class="eyebrow">Leadership &amp; staff</p><h2>The people who teach here</h2><p>Our senior team and heads of department.</p></div>
            <a class="link-arrow" href="/leadership" data-link>Authorities, staff &amp; prefects</a>
          </div>
          <div class="grid grid-3">
            ${staff.items
              .filter((person) => (person.category || "teacher") !== "prefect")
              .map(
                (person) => `
              <article class="staff-card reveal">
                ${personAvatar(person, "initials")}
                <h3>${esc(person.name)}</h3>
                <div class="role">${esc(person.role)}</div>
                <p>${esc(person.bio)}</p>
              </article>`,
              )
              .join("")}
          </div>
        </div>
      </section>

      <section class="section section-cream">
        <div class="wrap split">
          <div>
            <p class="eyebrow">The campus</p>
            <h2>Where we are</h2>
            <p class="muted">The school is on Lundi Drive in Rhodhene, a quiet low-density suburb of Masvingo. Visitors report to the school office, where a member of staff will sign them in and direct them to the right department.</p>
            <ul class="checklist" style="margin-top:1.4rem">
              <li>Cambridge lower secondary, IGCSE and A-Level classrooms</li>
              <li>Science laboratories and computer facilities with internet access</li>
              <li>Library and reading room, with Wi-Fi for research</li>
              <li>Swimming pool, multipurpose hall, netball and tennis courts</li>
              <li>Football and basketball grounds, and boarding accommodation</li>
            </ul>
            <p style="margin-top:1.6rem"><a class="link-arrow" href="/contact" data-link>Directions and contact details</a></p>
          </div>
          <div class="card">
            <h3>School at a glance</h3>
            <table class="data">
              <tbody>
                <tr><th>Curriculum</th><td>${esc(s.curriculum)}</td></tr>
                <tr><th>Type</th><td>Private co-educational day and boarding school</td></tr>
                <tr><th>Forms</th><td>Form One to Upper Sixth</td></tr>
                <tr><th>Class ratio</th><td>${esc(s.teacher_ratio)} teacher to learner</td></tr>
                <tr><th>Address</th><td>30588 Lundi Drive, Rhodhene, Masvingo</td></tr>
                <tr><th>Results 2025</th><td>${esc(s.olevel_pass)}% O-Level &middot; ${esc(s.alevel_pass)}% A-Level</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>`,
  };
}

async function viewLeadership() {
  const { items } = await cached("/api/staff");
  const people = items || [];
  const group = (category) => people.filter((person) => (person.category || "teacher") === category);
  const authorities = group("authority");
  const teachers = group("teacher");
  const prefects = group("prefect");

  const leaderCard = (person) => `
    <article class="leader-card reveal">
      ${personAvatar(person, "leader-mark")}
      <div>
        <p class="leader-role">${esc(person.role)}</p>
        <h3>${esc(person.name)}</h3>
        ${person.department ? `<p class="leader-dept">${esc(person.department)}</p>` : ""}
        ${person.bio ? `<p class="leader-bio">${esc(person.bio)}</p>` : ""}
      </div>
    </article>`;

  const prefectCard = (person) => `
    <article class="prefect-card reveal">
      ${personAvatar(person, "prefect-mark")}
      <div>
        <p class="prefect-role">${esc(person.role)}</p>
        <h3>${esc(person.name)}</h3>
        ${person.department ? `<p class="prefect-dept">${esc(person.department)}</p>` : ""}
      </div>
    </article>`;

  return {
    title: "Our people — Junior High School",
    description: "The school authorities, teaching staff, prefects and captains of Junior High School, Masvingo.",
    html: `
      ${pageHero("Our people", "Who leads the school", "The Director and school authorities, the teachers who run our classrooms and departments, and the learners elected to lead the prefect body.")}

      ${
        authorities.length
          ? `<section class="section section-cream">
              <div class="wrap">
                <div class="section-head"><div><p class="eyebrow">School authorities</p><h2>The senior team</h2><p>Responsible for the school's direction, its academics, its finances and the welfare of every learner.</p></div></div>
                <div class="leader-grid">${authorities.map(leaderCard).join("")}</div>
              </div>
            </section>`
          : ""
      }

      ${
        teachers.length
          ? `<section class="section section-white">
              <div class="wrap">
                <div class="section-head"><div><p class="eyebrow">Teaching staff</p><h2>Heads of department and teachers</h2><p>The teachers who plan the lessons, mark the books and run the afternoon clubs.</p></div></div>
                <div class="grid grid-3">
                  ${teachers
                    .map(
                      (person) => `
                    <article class="staff-card reveal">
                      ${personAvatar(person, "initials")}
                      <h3>${esc(person.name)}</h3>
                      <div class="role">${esc(person.role)}</div>
                      <p>${esc(person.bio)}</p>
                    </article>`,
                    )
                    .join("")}
                </div>
              </div>
            </section>`
          : ""
      }

      ${
        prefects.length
          ? `<section class="section section-cream">
              <div class="wrap">
                <div class="section-head"><div><p class="eyebrow">Prefects &amp; captains</p><h2>Elected by learners, for learners</h2><p>Prefects and captains are chosen each year by staff and learners, and work with the Dean of Students on discipline, sport, boarding and school events.</p></div></div>
                <div class="prefect-grid">${prefects.map(prefectCard).join("")}</div>
              </div>
            </section>`
          : ""
      }

      <section class="section section-white">
        <div class="wrap">
          <div class="cta">
            <div><h2>Need to speak to someone?</h2><p>The school office will put you through to the right department, or to the Dean of Students for pastoral matters.</p></div>
            <a class="btn btn-gold" href="/contact" data-link>Contact the school</a>
          </div>
        </div>
      </section>`,
  };
}

async function viewAcademics() {
  return {
    title: "Academics — Junior High School",
    html: `
      ${pageHero("Academics", "Cambridge, from Form One to A-Level", "Junior High School follows the Cambridge pathway — lower secondary, IGCSE, then AS and A-Level — in small, well-taught classes.")}
      <section class="section section-cream">
        <div class="wrap split">
          <div>
            <p class="eyebrow">The programme</p>
            <h2>A clear path, from Form One to Upper Sixth</h2>
            <p class="muted">Forms One and Two build a broad Cambridge lower secondary foundation. Learners study English, Mathematics, Science, Geography, History, Shona, ICT, Business Studies, Art &amp; Design, Music and Physical Education before choosing IGCSE options in Form Three.</p>
            <p class="muted">Forms Three and Four prepare learners for Cambridge IGCSE, and Lower and Upper Sixth for Cambridge AS and A-Level. Classes are kept at a 1:25 teacher-to-learner ratio, and concept and assessment tests every two weeks tell teachers exactly what needs reteaching.</p>
            <a class="link-arrow" href="/admissions" data-link>How to join</a>
          </div>
          <div class="grid" style="gap:1rem">
            <div class="card"><h3 style="margin-bottom:0.3rem">81%</h3><p class="muted small" style="margin:0">Cambridge O-Level pass rate, 2025</p></div>
            <div class="card"><h3 style="margin-bottom:0.3rem">98%</h3><p class="muted small" style="margin:0">Cambridge A-Level pass rate, 2025</p></div>
            <div class="card"><h3 style="margin-bottom:0.3rem">20 points</h3><p class="muted small" style="margin:0">Four A-Level learners with straight 20 points, 2025</p></div>
          </div>
        </div>
      </section>

      <section class="section section-white">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Subjects</p><h2>Lower secondary — Forms One and Two</h2><p>A broad foundation, with practical work from the first term.</p></div></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Subject</th><th>What learners cover</th></tr></thead>
              <tbody>
                <tr><td>English</td><td>Reading, composition, comprehension and spoken English</td></tr>
                <tr><td>Mathematics</td><td>Number, algebra, geometry, measurement and statistics</td></tr>
                <tr><td>Science</td><td>Biology, chemistry and physics, taught with laboratory work</td></tr>
                <tr><td>Geography &amp; History</td><td>Local and world geography, Zimbabwean and world history</td></tr>
                <tr><td>Shona</td><td>Language and literature</td></tr>
                <tr><td>ICT &amp; Computer Science</td><td>Digital literacy, spreadsheets, coding and internet safety</td></tr>
                <tr><td>Business Studies</td><td>Enterprise, money and the world of work</td></tr>
                <tr><td>Art &amp; Design, Music</td><td>Studio work, performance and creative practice</td></tr>
                <tr><td>Physical Education</td><td>Team sport, swimming, athletics and health</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="section section-cream">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Subjects</p><h2>IGCSE — Forms Three and Four</h2><p>Core subjects, then options chosen with teachers and parents.</p></div></div>
          <div class="grid grid-2">
            <div class="card">
              <h3>Core</h3>
              <ul class="checklist">
                <li>English Language</li><li>Mathematics</li><li>Science — Combined or separate Biology, Chemistry and Physics</li><li>Shona or Literature in English</li>
              </ul>
            </div>
            <div class="card">
              <h3>Options</h3>
              <ul class="checklist">
                <li>Geography &middot; History</li><li>Business Studies &middot; Accounting</li>
                <li>Computer Science</li><li>Art &amp; Design &middot; Music</li><li>Physical Education</li>
              </ul>
            </div>
          </div>
          <p class="muted small" style="margin-top:1.2rem">Subject combinations are confirmed after the Form Two end-of-year results, and can be adjusted during the first weeks of Form Three with the director's approval.</p>
        </div>
      </section>

      <section class="section section-white">
        <div class="wrap split">
          <div>
            <p class="eyebrow">Sixth Form</p>
            <h2>AS and A-Level — Lower and Upper Sixth</h2>
            <p class="muted">Sixth Form learners take four AS subjects in Lower Sixth and continue three or four to full A-Level in Upper Sixth. Teaching is seminar-style, with past-paper practice, supervised study and individual target-setting.</p>
            <ul class="checklist" style="margin-top:1.4rem">
              <li>Mathematics and Further Mathematics</li>
              <li>Physics, Chemistry and Biology</li>
              <li>Business Studies and Accounting</li>
              <li>Geography, Literature in English and Computer Science</li>
              <li>AS in the first year, full A-Level in the second</li>
            </ul>
          </div>
          <div class="card">
            <h3>A-Level results</h3>
            <p class="muted">The 2025 cohort recorded a 98% pass rate in the school's third A-Level sitting, following 100% passes in 2023 and 2024.</p>
            <p class="muted">Four learners achieved 20 straight points in science and mathematics subjects, and more than ten secured 15 points. Sixth Form places for the next intake are confirmed as soon as Cambridge results are released.</p>
            <a class="link-arrow" href="/admissions" data-link>Sixth Form entry</a>
          </div>
        </div>
      </section>

      <section class="section section-cream">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Support</p><h2>How learners are taught and assessed</h2></div></div>
          <div class="grid grid-3">
            <div class="card"><div class="card-icon">1:25</div><h3>Small classes</h3><p class="muted">Every class is kept at a 1:25 teacher-to-learner ratio so teachers can notice who is keeping up and who needs help.</p></div>
            <div class="card"><div class="card-icon">↻</div><h3>Two-week checks</h3><p class="muted">Concept and assessment tests every two weeks show what has been understood before the class moves on.</p></div>
            <div class="card"><div class="card-icon">✓</div><h3>Clinics and feedback</h3><p class="muted">Subject clinics, marked books and termly reports keep learners and parents clear about the next step.</p></div>
            <div class="card"><div class="card-icon">⚗</div><h3>Laboratories</h3><p class="muted">Science is taught with practical work, not only on paper, from the first form upwards.</p></div>
            <div class="card"><div class="card-icon">⌘</div><h3>Library and Wi-Fi</h3><p class="muted">A modern library and internet access give learners room to research beyond the textbook.</p></div>
            <div class="card"><div class="card-icon">◈</div><h3>Clubs and societies</h3><p class="muted">Debate, public speaking, Model United Nations, moot court, chess, business, drama — and the MB Robotics and AI club.</p></div>
          </div>
        </div>
      </section>`,
  };
}

async function viewAdmissions() {
  const site = await cached("/api/site");
  const s = site.settings;
  const open = s.admissions_open === "1";
  return {
    title: "Admissions — Junior High School",
    html: `
      ${pageHero("Admissions", "Join the school", `Applications for the ${esc(s.admissions_year || "2027")} Form One and Lower Sixth intake ${open ? "are open" : "are currently closed"}. Transfers into other forms are considered where places remain.`)}
      <section class="section section-cream">
        <div class="wrap split">
          <div>
            <p class="eyebrow">Form One ${esc(s.admissions_year || "2027")}</p>
            <h2>How to apply</h2>
            <p class="muted">Apply online in about three minutes, or collect a paper form from the school office at 30588 Lundi Drive, Rhodhene. Places are confirmed once the documents below are complete.</p>
            <div class="steps" style="margin-top:1.8rem">
              <div class="step"><div><h3>Apply online or collect a form</h3><p>The online form gives you a reference number straight away. Paper forms are available at reception on weekdays from 08:00 to 15:30.</p></div></div>
              <div class="step"><div><h3>Bring the documents</h3><p>Birth certificate, last school report, transfer letter, two passport photographs and the most recent results slip.</p></div></div>
              <div class="step"><div><h3>Meet the school</h3><p>Shortlisted learners and their guardians are invited to meet the director or class teacher before a place is confirmed.</p></div></div>
              <div class="step"><div><h3>Confirm your place</h3><p>Successful families receive an offer letter with joining instructions, the fee schedule and the term calendar.</p></div></div>
            </div>
            <div class="hero-actions" style="margin-top:1.8rem">
              <a class="btn btn-primary" href="/apply" data-link>Apply online</a>
              <a class="btn btn-outline" href="/apply#status" data-link>Check application status</a>
            </div>
          </div>
          <div>
            <div class="card" id="requirements">
              <p class="eyebrow">Checklist</p>
              <h3>What to prepare</h3>
              <ul class="checklist">
                <li>Completed application form (online or paper)</li>
                <li>Copy of the learner's birth certificate</li>
                <li>Most recent school report</li>
                <li>Transfer letter from the previous school, where applicable</li>
                <li>Most recent examination results slip</li>
                <li>Two passport photographs</li>
                <li>Guardian's contact number and address</li>
              </ul>
            </div>
            <div class="card" style="margin-top:1.2rem">
              <h3>Entry requirements</h3>
              <p class="muted small">Form One entrants should have completed Grade Seven. Lower Sixth entrants should have at least five IGCSE passes at grade C or better, including English and Mathematics where their subjects require it.</p>
              <p class="muted small" style="margin:0">Junior High is a day and boarding school. Day places and boarding places are both available, and the office will explain what each includes.</p>
            </div>
          </div>
        </div>
      </section>

      <section class="section section-white" id="dates">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Calendar</p><h2>How the admissions year runs</h2><p>Exact dates are confirmed by the school office and posted on the events calendar.</p></div></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>When</th><th>What happens</th></tr></thead>
              <tbody>
                <tr><td>October</td><td>Applications open for the following January intake</td></tr>
                <tr><td>October – December</td><td>School visits, interviews and offers as places are filled</td></tr>
                <tr><td>December</td><td>Cambridge results released; Sixth Form places confirmed</td></tr>
                <tr><td>Early January</td><td>Registration, orientation and boarding check-in</td></tr>
                <tr><td>Mid January</td><td>Term One begins for all forms</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="section section-cream">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Fees</p><h2>School fees and levies</h2><p>Fees are set annually and issued with every offer letter.</p></div></div>
          <div class="grid grid-3">
            <div class="card">
              <h3>Day scholars</h3>
              <p class="muted">Tuition, examination and development levies are billed termly. The current schedule is available from the bursar's office.</p>
            </div>
            <div class="card">
              <h3>Boarders</h3>
              <p class="muted">Boarding fees cover accommodation and meals alongside tuition. The bursar will confirm what is included before you accept a place.</p>
            </div>
            <div class="card">
              <h3>Payment</h3>
              <ul class="checklist">
                <li>Bank transfer or cash at the bursar's office</li>
                <li>A receipt for every payment</li>
                <li>Termly statements sent home</li>
                <li>Payment plans by arrangement</li>
              </ul>
            </div>
          </div>
          <p class="muted small" style="margin-top:1.4rem">Families with questions about fees should call <a href="tel:${esc((s.phone || "").replace(/\s/g, ""))}">${esc(s.phone)}</a> or email <a href="mailto:${esc(s.email)}">${esc(s.email)}</a>.</p>
        </div>
      </section>`,
  };
}

async function viewApply() {
  const site = await cached("/api/site");
  const year = site.settings.admissions_year || "2027";
  return {
    title: "Apply online — Junior High School",
    html: `
      ${pageHero("Admissions", "Apply online", `Apply for a place in ${esc(year)}. It takes about three minutes, and you will receive a reference number to track your application.`)}
      <section class="section section-cream">
        <div class="wrap apply-grid">
          <form class="form-card apply-form" id="apply-form" novalidate>
            <div class="wizard-steps" role="tablist">
              <span class="wizard-step active" data-step-label="1">Learner</span>
              <span class="wizard-step" data-step-label="2">Guardian</span>
              <span class="wizard-step" data-step-label="3">Documents</span>
              <span class="wizard-step" data-step-label="4">Review</span>
            </div>
            <div id="apply-message" class="form-message" role="alert" aria-live="polite"></div>

            <fieldset class="wizard-panel" data-step="1">
              <legend class="sr-only">Learner details</legend>
              <div class="field">
                <label for="learner_name">Learner's full name</label>
                <input id="learner_name" name="learner_name" required autocomplete="name" placeholder="e.g. Tariro Chuma">
              </div>
              <div class="field-row">
                <div class="field"><label for="dob">Date of birth</label><input id="dob" name="dob" type="date"></div>
                <div class="field"><label for="gender">Gender</label>
                  <select id="gender" name="gender"><option value="">Select</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select>
                </div>
              </div>
              <div class="field-row">
                <div class="field"><label for="current_school">Current / previous school</label><input id="current_school" name="current_school" placeholder="e.g. Mucheke Primary"></div>
                <div class="field"><label for="grade7_year">Last examination year</label><input id="grade7_year" name="grade7_year" inputmode="numeric" placeholder="e.g. 2026"></div>
              </div>
              <div class="field">
                <label for="form">Form applying for</label>
                <select id="form" name="form"><option>Form One</option><option>Form Two</option><option>Form Three</option><option>Form Four</option><option>Lower Sixth</option><option>Upper Sixth</option></select>
              </div>
              <div class="wizard-actions">
                <span></span>
                <button type="button" class="btn btn-primary" data-next="2">Continue</button>
              </div>
            </fieldset>

            <fieldset class="wizard-panel" data-step="2" hidden>
              <legend class="sr-only">Parent or guardian details</legend>
              <div class="field"><label for="guardian_name">Parent / guardian name</label><input id="guardian_name" name="guardian_name" required placeholder="e.g. Chipo Chuma"></div>
              <div class="field-row">
                <div class="field"><label for="relationship">Relationship</label>
                  <select id="relationship" name="relationship"><option>Mother</option><option>Father</option><option>Guardian</option><option>Other</option></select>
                </div>
                <div class="field"><label for="phone">Telephone</label><input id="phone" name="phone" type="tel" required placeholder="+263 ..."></div>
              </div>
              <div class="field"><label for="email">Email address</label><input id="email" name="email" type="email" required placeholder="you@example.com"></div>
              <div class="field"><label for="address">Home address</label><input id="address" name="address" placeholder="Suburb / stand number, Masvingo"></div>
              <div class="field"><label for="subjects">Preferred subjects or pathway (optional)</label><input id="subjects" name="subjects" placeholder="e.g. Sciences, Business, Computer Science"></div>
              <div class="field"><label for="message">Anything the school should know? (optional)</label><textarea id="message" name="message" rows="3" placeholder="Medical needs, siblings at the school, transport questions…"></textarea></div>
              <div class="hp" aria-hidden="true"><label for="company">Company</label><input id="company" name="company" tabindex="-1" autocomplete="off"></div>
              <div class="wizard-actions">
                <button type="button" class="btn btn-outline" data-back="1">Back</button>
                <button type="button" class="btn btn-primary" data-next="3">Continue to documents</button>
              </div>
            </fieldset>

                        <fieldset class="wizard-panel" data-step="3" hidden>
              <legend>Supporting documents</legend>
              <div class="docs-level" aria-live="polite">
                <span class="docs-level-tag" id="docs-level-tag">Form One</span>
                <div class="docs-level-copy">
                  <strong id="docs-level-title"></strong>
                  <p class="muted small" id="docs-level-note"></p>
                </div>
              </div>
              <p class="form-note" style="margin-top:0">Attach clear PDF, JPG or PNG scans. Each file must be 5 MB or smaller.</p>
              <div class="upload-grid">
                <label class="upload-card" data-upload="grade7">
                  <input type="file" name="grade7_slip" accept=".pdf,.jpg,.jpeg,.png">
                  <span class="upload-icon" aria-hidden="true">▤</span>
                  <strong>Grade 7 result slip</strong>
                  <span class="upload-hint" data-upload-hint="grade7">Required for Form One applicants.</span>
                  <span class="upload-file" data-upload-file="grade7_slip">No file chosen</span>
                </label>
                <label class="upload-card" data-upload="form4">
                  <input type="file" name="form4_results" accept=".pdf,.jpg,.jpeg,.png">
                  <span class="upload-icon" aria-hidden="true">▤</span>
                  <strong>Form 4 results / transcript</strong>
                  <span class="upload-hint" data-upload-hint="form4">Required for Lower and Upper Sixth applicants.</span>
                  <span class="upload-file" data-upload-file="form4_results">No file chosen</span>
                </label>
                <label class="upload-card" data-upload="other">
                  <input type="file" name="other_document" accept=".pdf,.jpg,.jpeg,.png">
                  <span class="upload-icon" aria-hidden="true">▤</span>
                  <strong>Other supporting document</strong>
                  <span class="upload-hint" id="other-doc-hint">Optional — school report, transfer letter or certificate.</span>
                  <span class="upload-file" data-upload-file="other_document">No file chosen</span>
                </label>
              </div>
              <p class="form-note">Documents are stored privately with your application and seen only by the admissions office.</p>
              <div class="wizard-actions">
                <button type="button" class="btn btn-outline" data-back="2">Back</button>
                <button type="button" class="btn btn-primary" data-next="4">Review application</button>
              </div>
            </fieldset>

            <fieldset class="wizard-panel" data-step="4" hidden>
              <legend>Review and submit</legend>
              <div class="review-box" id="apply-review"></div>
              <p class="form-note">By submitting, you confirm the information is correct. The school will contact you within five working days.</p>
              <div class="wizard-actions">
                <button type="button" class="btn btn-outline" data-back="3">Back</button>
                <button type="submit" class="btn btn-primary">Submit application</button>
              </div>
            </fieldset>
          </form>

          <aside class="apply-aside">
            <div class="card" id="status">
              <h3>Check an application</h3>
              <p class="muted small">Enter the reference number you received when you applied.</p>
              <form id="status-form">
                <div class="field"><label for="status-ref">Reference number</label><input id="status-ref" name="ref" placeholder="JHS-2026-XXXXXX" required></div>
                <button class="btn btn-outline btn-sm" type="submit">Check status</button>
              </form>
              <div id="status-result" class="status-result" hidden></div>
            </div>
            <div class="card">
              <h3>Need help?</h3>
              <p class="muted small">The school office can help with the form, or take your application over the telephone.</p>
              <p class="small" style="margin:0">
                <a href="tel:+263773895330" data-setting-href="phone" data-setting="phone">077 389 5330</a><br>
                <a href="mailto:info@juniorhighschool.ac.zw" data-setting="email" data-setting-href="mailto">info@juniorhighschool.ac.zw</a>
              </p>
            </div>
          </aside>
        </div>
      </section>`,
    mount: mountApply,
  };
}

function mountApply() {
  const form = document.getElementById("apply-form");
  if (!form) return;
  const panels = [...form.querySelectorAll(".wizard-panel")];
  const labels = [...document.querySelectorAll(".wizard-step")];
  const message = document.getElementById("apply-message");
  let current = 1;

  const showStep = (step) => {
    current = step;
    panels.forEach((panel) => (panel.hidden = Number(panel.dataset.step) !== step));
    labels.forEach((label) => {
      const value = Number(label.dataset.stepLabel);
      label.classList.toggle("active", value === step);
      label.classList.toggle("done", value < step);
    });
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const validate = (step) => {
    const panel = form.querySelector(`[data-step="${step}"]`);
    const invalid = [...panel.querySelectorAll("input,select,textarea")].find(
      (input) => input.required && !input.value.trim(),
    );
    if (invalid) {
      message.className = "form-message show error";
      message.textContent = "Please complete the highlighted fields before continuing.";
      invalid.focus();
      return false;
    }
    if (step === 2 && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.value.trim())) {
      message.className = "form-message show error";
      message.textContent = "Please enter a valid email address.";
      form.email.focus();
      return false;
    }
    if (step === 3) {
      const value = form.querySelector("#form").value;
      const requiredName = /Form One/i.test(value)
        ? "grade7_slip"
        : /Sixth/i.test(value)
          ? "form4_results"
          : null;
      if (requiredName && !form[requiredName].files.length) {
        const card = form[requiredName].closest(".upload-card");
        card.classList.add("needs-file");
        message.className = "form-message show error";
        message.textContent =
          requiredName === "grade7_slip"
            ? "Please attach the learner's Grade 7 result slip before continuing."
            : "Please attach the learner's Form 4 results or transcript before continuing.";
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
    }
    return true;
  };

  const review = () => {
    const fields = [
      ["Learner", form.learner_name.value],
      ["Applying for", form.form.value],
      ["Date of birth", form.dob.value || "—"],
      ["Previous school", form.current_school.value || "—"],
      ["Guardian", form.guardian_name.value],
      ["Relationship", form.relationship.value],
      ["Telephone", form.phone.value],
      ["Email", form.email.value],
      ["Address", form.address.value || "—"],
      ["Preferred options", form.subjects.value || "—"],
    ];
    const attached = [...form.querySelectorAll('input[type="file"]')]
      .filter((input) => input.files.length && !input.closest(".upload-card")?.hidden)
      .map((input) => input.files[0].name);
    fields.push(["Documents", attached.length ? attached.join(", ") : "None attached"]);
    document.getElementById("apply-review").innerHTML = fields
      .map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
      .join("");
  };

  form.querySelectorAll("[data-next]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!validate(current)) return;
      const next = Number(button.dataset.next);
      if (next === 4) review();
      showStep(next);
    });
  });
  form.querySelectorAll("[data-back]").forEach((button) => {
    button.addEventListener("click", () => showStep(Number(button.dataset.back)));
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validate(1)) return showStep(1);
    if (!validate(2)) return showStep(2);
    if (!validate(3)) return showStep(3);

    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    button.textContent = "Submitting…";
    message.className = "form-message";

    try {
      const body = new FormData(form);
      const response = await fetch("/api/applications", { method: "POST", body, credentials: "same-origin" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "The application could not be submitted. Please try again.");
      }
      form.innerHTML = `
        <div class="success-panel">
          <div class="success-mark" aria-hidden="true">✓</div>
          <h2>Application received</h2>
          <p class="muted">Thank you. Keep this reference number — the office will contact you within five working days.</p>
          <p class="reference">${esc(result.ref)}</p>
          ${
            result.documents?.length
              ? '<p class="muted small">Documents received: ' +
                result.documents.map((doc) => esc(doc.filename)).join(", ") +
                "</p>"
              : ""
          }
          
          <div class="hero-actions" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="copy-ref">Copy reference</button>
            <a class="btn btn-outline" href="/" data-link>Back to home</a>
          </div>
        </div>`;
      document.getElementById("copy-ref").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(result.ref);
          toast("Reference copied.");
        } catch {
          toast("Select the reference and copy it manually.", "error");
        }
      });
      form.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
      message.className = "form-message show error";
      message.textContent = error.message;
      button.disabled = false;
      button.textContent = "Submit application";
    }
  });

  const fileInputs = [...form.querySelectorAll('input[type="file"]')];
  const MAX_BYTES = 5 * 1024 * 1024;

  /* What the admissions office needs depends on the form being applied for. */
  const DOC_LEVELS = {
    form1: {
      title: "Form One places are offered on the Grade 7 examination results",
      note: "Attach the learner's Grade 7 result slip. A birth certificate, last school report or transfer letter can go under Other supporting document.",
      other: "Optional — birth certificate, school report or transfer letter.",
      cards: { grade7: true, form4: false },
    },
    middle: {
      title: "Forms Two to Four places are offered on the latest school report",
      note: "Attach the learner's most recent results slip or school report as the other supporting document, with a transfer letter if they are changing schools.",
      other: "Attach the latest results slip or school report.",
      cards: { grade7: false, form4: false },
    },
    sixth: {
      title: "Sixth Form places are offered on the Form 4 (O-Level) results",
      note: "Attach the learner's Form 4 results slip or transcript. Upper Sixth applicants can add AS results as the other supporting document.",
      other: "Optional — AS results, transfer letter or certificates.",
      cards: { grade7: false, form4: true },
    },
  };

  const showCard = (key, visible, required) => {
    const card = form.querySelector(`[data-upload="${key}"]`);
    if (!card) return;
    card.hidden = !visible;
    card.classList.toggle("is-required", visible && required);
    if (!visible) {
      const input = card.querySelector('input[type="file"]');
      if (input.files.length) {
        input.value = "";
        card.classList.remove("has-file", "needs-file");
        const label = form.querySelector(`[data-upload-file="${input.name}"]`);
        if (label) label.textContent = "No file chosen";
      }
    }
  };

  const refreshRequirements = () => {
    const value = form.querySelector("#form").value;
    const isFormOne = /Form One/i.test(value);
    const isSixth = /Sixth/i.test(value);
    const level = isFormOne ? DOC_LEVELS.form1 : isSixth ? DOC_LEVELS.sixth : DOC_LEVELS.middle;

    form.querySelector("#docs-level-tag").textContent = value;
    form.querySelector("#docs-level-title").textContent = level.title;
    form.querySelector("#docs-level-note").textContent = level.note;
    form.querySelector("#other-doc-hint").textContent = level.other;
    showCard("grade7", level.cards.grade7, level.cards.grade7);
    showCard("form4", level.cards.form4, level.cards.form4);
  };

  fileInputs.forEach((input) => {
    input.addEventListener("change", () => {
      const card = input.closest(".upload-card");
      const label = form.querySelector(`[data-upload-file="${input.name}"]`);
      const file = input.files[0];
      card.classList.remove("needs-file", "has-file");

      if (!file) {
        label.textContent = "No file chosen";
        return;
      }
      if (!/^(application\/pdf|image\/jpeg|image\/png)$/.test(file.type)) {
        input.value = "";
        label.textContent = "No file chosen";
        toast("Please choose a PDF, JPG or PNG file.", "error");
        return;
      }
      if (file.size > MAX_BYTES) {
        input.value = "";
        label.textContent = "No file chosen";
        toast("That file is larger than 5 MB. Please compress it and try again.", "error");
        return;
      }
      card.classList.add("has-file");
      label.textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB`;
    });
  });

  form.querySelector("#form").addEventListener("change", refreshRequirements);
  refreshRequirements();

  document.getElementById("status-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const ref = document.getElementById("status-ref").value.trim();
    const box = document.getElementById("status-result");
    if (!ref) return;
    box.hidden = false;
    box.innerHTML = '<p class="muted small">Checking…</p>';
    try {
      const { application } = await api(`/api/applications/status?ref=${encodeURIComponent(ref)}`);
      box.innerHTML = `
        <p class="small"><strong>${esc(application.learner_name)}</strong><br>${esc(application.form)} &middot; submitted ${fmtDate(application.created_at)}</p>
        <span class="badge badge-${esc(application.status)}">${esc(application.status.replace(/_/g, " "))}</span>`;
    } catch (error) {
      box.innerHTML = `<p class="form-message show error">${esc(error.message)}</p>`;
    }
  });
}

async function viewNews() {
  const state = { category: "All", query: "", offset: 0, items: [], total: 0 };
  const first = await cached("/api/news?limit=9");
  const categories = first.categories;

  return {
    title: "News — Junior High School",
    html: `
      ${pageHero("Newsroom", "News & announcements", "Letters to parents, examination notices and news from around the school.")}
      <section class="section section-cream">
        <div class="wrap">
          <div class="filter-bar">
            <div class="chips" id="news-categories">
              <button type="button" class="chip active" data-category="All">All</button>
              ${categories
                .map(
                  (category) =>
                    `<button type="button" class="chip" data-category="${esc(category.category)}">${esc(category.category)} <span>${category.count}</span></button>`,
                )
                .join("")}
            </div>
            <div class="search-inline">
              <input type="search" id="news-search" placeholder="Search articles…" aria-label="Search articles">
            </div>
          </div>
          <div class="grid grid-3" id="news-grid">${first.items.map(newsCard).join("")}</div>
          <div class="load-more-wrap" id="news-more-wrap" ${first.total <= 9 ? "hidden" : ""}>
            <button type="button" class="btn btn-outline" id="news-more">Load more articles</button>
          </div>
        </div>
      </section>`,
    mount: () => {
      const grid = document.getElementById("news-grid");
      const moreWrap = document.getElementById("news-more-wrap");
      const more = document.getElementById("news-more");
      const queryInput = document.getElementById("news-search");
      state.offset = first.items.length;
      state.total = first.total;

      const load = async (append) => {
        const params = new URLSearchParams({ limit: 9, offset: append ? state.offset : 0 });
        if (state.category !== "All") params.set("category", state.category);
        if (state.query) params.set("q", state.query);

        if (!append) grid.innerHTML = '<div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div>';
        try {
          const data = await api(`/api/news?${params}`);
          if (append) {
            grid.insertAdjacentHTML("beforeend", data.items.map(newsCard).join(""));
            state.offset += data.items.length;
          } else {
            grid.innerHTML = data.items.length
              ? data.items.map(newsCard).join("")
              : '<div class="empty" style="grid-column:1/-1">No articles match that search yet.</div>';
            state.offset = data.items.length;
          }
          state.total = data.total;
          moreWrap.hidden = state.offset >= state.total;
          revealAll();
        } catch {
          grid.innerHTML = '<p class="muted" style="grid-column:1/-1">News could not be loaded right now.</p>';
        }
      };

      document.querySelectorAll("#news-categories .chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          document.querySelectorAll("#news-categories .chip").forEach((node) => node.classList.remove("active"));
          chip.classList.add("active");
          state.category = chip.dataset.category;
          load(false);
        });
      });

      let timer = null;
      queryInput.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.query = queryInput.value.trim();
          load(false);
        }, 250);
      });

      more.addEventListener("click", () => load(true));
    },
  };
}

async function viewArticle(slug) {
  const { article, related } = await api(`/api/news/${encodeURIComponent(slug)}`);
  invalidateCache();
  const shareUrl = encodeURIComponent(location.href);
  const shareText = encodeURIComponent(article.title);

  return {
    title: `${article.title} — Junior High School`,
    description: article.excerpt,
    html: `
      <section class="article-hero">
        <div class="wrap">
          <p class="eyebrow">${esc(article.category)}</p>
          <h1>${esc(article.title)}</h1>
          <div class="meta-row">
            <span>${fmtDate(article.published_at)}</span>
            <span>${Number(article.views).toLocaleString()} views</span>
            <span>${Math.max(1, Math.round(article.body.split(/\s+/).length / 200))} min read</span>
          </div>
        </div>
      </section>
      <section class="section section-cream">
        <div class="wrap article-layout">
          <article class="article">
            ${article.image_url ? `<img class="article-image" src="${esc(article.image_url)}" alt="">` : ""}
            <div class="article-body">
              ${article.body
                .split(/\n{2,}/)
                .map((block) => `<p>${esc(block).replace(/\n/g, "<br>")}</p>`)
                .join("")}
            </div>
            <div class="article-share">
              <span>Share</span>
              <a href="https://wa.me/?text=${shareText}%20${shareUrl}" target="_blank" rel="noopener">WhatsApp</a>
              <a href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}" target="_blank" rel="noopener">Facebook</a>
              <button type="button" id="copy-link">Copy link</button>
            </div>
            <p style="margin-top:2rem"><a class="link-arrow" href="/news" data-link>Back to all news</a></p>
          </article>
          <aside class="article-aside">
            <h3>Related articles</h3>
            <ul class="related-list">
              ${related
                .map(
                  (item) => `<li><a href="/news/${encodeURIComponent(item.slug)}" data-link>${esc(item.title)}</a><span>${esc(item.category)} &middot; ${fmtDate(item.published_at)}</span></li>`,
                )
                .join("")}
            </ul>
            <div class="card" style="margin-top:1.4rem">
              <h3>Apply for a place</h3>
              <p class="muted small">Online applications take about three minutes.</p>
              <a class="btn btn-primary btn-sm" href="/apply" data-link>Start application</a>
            </div>
          </aside>
        </div>
      </section>`,
    mount: () => {
      const button = document.getElementById("copy-link");
      if (button) {
        button.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(location.href);
            toast("Link copied.");
          } catch {
            toast("Copy the address from your browser.", "error");
          }
        });
      }
    },
  };
}

async function viewEvents() {
  const { items } = await cached("/api/events");
  registerEvents(items);
  const now = new Date(new Date().toDateString());
  const upcoming = items.filter((event) => new Date(event.starts_at) >= now);
  const past = items.filter((event) => new Date(event.starts_at) < now).reverse();

  return {
    title: "Events & calendar — Junior High School",
    html: `
      ${pageHero("Calendar", "Events", "Meetings, examinations, sport and term dates. Parents are welcome at every school event.")}
      <section class="section section-cream">
        <div class="wrap">
          <div class="filter-bar">
            <div class="chips" id="event-tabs">
              <button type="button" class="chip active" data-tab="upcoming">Upcoming <span>${upcoming.length}</span></button>
              <button type="button" class="chip" data-tab="past">Past events <span>${past.length}</span></button>
              <button type="button" class="chip" data-tab="calendar">Month calendar <span>${items.length}</span></button>
            </div>
            <div class="filter-tools">
              <div class="search-inline" id="event-search-wrap"><input type="search" id="event-search" placeholder="Find an event…" aria-label="Search events"></div>
              <a class="btn btn-outline btn-sm" href="/events.ics" download>Download full calendar</a>
            </div>
          </div>
          <div class="event-grid" id="event-list">${upcoming.length ? upcoming.map(eventRow).join("") : '<div class="empty">No upcoming events.</div>'}</div>
          <div id="event-calendar" hidden></div>
        </div>
      </section>
      <section class="section section-white">
        <div class="wrap">
          <div class="cta">
            <div><h2>Term dates 2027</h2><p>Term One begins 15 January, Term Two 4 May and Term Three 1 September, following the Ministry of Primary and Secondary Education calendar.</p></div>
            <a class="btn btn-gold" href="/contact" data-link>Ask the office</a>
          </div>
        </div>
      </section>`,
    mount: () => {
      const list = document.getElementById("event-list");
      const calendar = document.getElementById("event-calendar");
      const searchWrap = document.getElementById("event-search-wrap");
      const search = document.getElementById("event-search");
      let tab = "upcoming";
      let cursor = new Date();
      let selectedKey = null;
      let calendarOpened = false;

      const paintCalendar = () => {
        const monthPrefix = `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}`;
        if (!selectedKey || !selectedKey.startsWith(monthPrefix)) {
          const todayKey = dateKey(new Date());
          const monthEvents = items.filter((item) => keyOf(item.starts_at).startsWith(monthPrefix)).sort(byStart);
          selectedKey = todayKey.startsWith(monthPrefix) ? todayKey : `${monthPrefix}-01`;
          if (!items.some((item) => keyOf(item.starts_at) === selectedKey) && monthEvents.length) {
            selectedKey = keyOf(monthEvents[0].starts_at);
          }
        }
        calendar.innerHTML = calendarMarkup(items, cursor, selectedKey);
        calendar.querySelectorAll("[data-cal]").forEach((button) => {
          button.addEventListener("click", () => {
            const action = button.dataset.cal;
            if (action === "today") {
              cursor = new Date();
              selectedKey = dateKey(cursor);
            }
            if (action === "prev") {
              cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
              selectedKey = null;
            }
            if (action === "next") {
              cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
              selectedKey = null;
            }
            paintCalendar();
          });
        });
        calendar.querySelectorAll("[data-cal-day]").forEach((button) => {
          button.addEventListener("click", () => {
            selectedKey = button.dataset.calDay;
            const date = dateOf(selectedKey);
            if (!Number.isNaN(date.getTime()) && (date.getMonth() !== cursor.getMonth() || date.getFullYear() !== cursor.getFullYear())) {
              cursor = new Date(date.getFullYear(), date.getMonth(), 1);
            }
            paintCalendar();
          });
        });
      };

      const draw = () => {
        const isCalendar = tab === "calendar";
        list.hidden = isCalendar;
        calendar.hidden = !isCalendar;
        searchWrap.hidden = isCalendar;
        if (isCalendar) {
          if (!calendarOpened) {
            calendarOpened = true;
            const today = dateKey(new Date());
            const monthHasEvents = items.some((item) => keyOf(item.starts_at).slice(0, 7) === today.slice(0, 7));
            if (!monthHasEvents) {
              const next = items.filter((item) => keyOf(item.starts_at) >= today).sort(byStart)[0] || items.slice().sort(byStart)[0];
              if (next) {
                const date = dateOf(next.starts_at);
                if (!Number.isNaN(date.getTime())) cursor = new Date(date.getFullYear(), date.getMonth(), 1);
              }
            }
          }
          paintCalendar();
          return;
        }

        const term = search.value.trim().toLowerCase();
        const source = tab === "upcoming" ? upcoming : past;
        const filtered = source.filter(
          (event) =>
            !term ||
            event.title.toLowerCase().includes(term) ||
            (event.description || "").toLowerCase().includes(term) ||
            (event.location || "").toLowerCase().includes(term),
        );
        list.innerHTML = filtered.length
          ? filtered.map(eventRow).join("")
          : `<div class="empty">No ${tab === "upcoming" ? "upcoming" : "past"} events match that search.</div>`;
        revealAll();
      };

      document.querySelectorAll("#event-tabs .chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          document.querySelectorAll("#event-tabs .chip").forEach((node) => node.classList.remove("active"));
          chip.classList.add("active");
          tab = chip.dataset.tab;
          draw();
        });
      });
      search.addEventListener("input", draw);
    },
  };
}

async function viewGallery() {
  const { albums, loose } = await cached("/api/gallery");
  const allPhotos = albums.flatMap((album) => album.items).concat(loose);

  return {
    title: "Gallery — Junior High School",
    html: `
      ${pageHero("Gallery", "Life at the school", "Classrooms, the laboratory, the field and the quiet corners in between.")}
      <section class="section section-cream">
        <div class="wrap">
          <div class="chips" id="gallery-tabs" style="margin-bottom:1.6rem">
            <button type="button" class="chip active" data-album="all">All photos <span>${allPhotos.length}</span></button>
            ${albums
              .map(
                (album) =>
                  `<button type="button" class="chip" data-album="${album.id}">${esc(album.title)} <span>${album.items.length}</span></button>`,
              )
              .join("")}
          </div>
          <div class="gallery-grid" id="gallery-grid">
            ${allPhotos
              .map(
                (photo, index) => `
              <button type="button" class="gallery-item" data-gallery-index="${index}" style="--i:${index}">
                <img src="${esc(photo.image_url)}" alt="${esc(photo.title || "School photograph")}" loading="lazy">
                <span class="gallery-caption">${esc(photo.title || photo.caption)}</span>
              </button>`,
              )
              .join("")}
          </div>
          <p class="muted small" style="margin-top:1.2rem">Photographs from Sports Day at Junior High School. Staff can add more albums and photographs in the portal.</p>
        </div>
      </section>`,
    mount: () => {
      const grid = document.getElementById("gallery-grid");
      let photos = allPhotos;

      const draw = () => {
        grid.innerHTML = photos.length
          ? photos
              .map(
                (photo, index) => `
            <button type="button" class="gallery-item" data-gallery-index="${index}" style="--i:${index}">
              <img src="${esc(photo.image_url)}" alt="${esc(photo.title || "School photograph")}" loading="lazy">
              <span class="gallery-caption">${esc(photo.title || photo.caption)}</span>
            </button>`,
              )
              .join("")
          : '<div class="empty" style="grid-column:1/-1">This album is empty.</div>';
        grid.querySelectorAll("[data-gallery-index]").forEach((button) => {
          button.addEventListener("click", () => openLightbox(photos, Number(button.dataset.galleryIndex)));
        });
      };

      document.querySelectorAll("#gallery-tabs .chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          document.querySelectorAll("#gallery-tabs .chip").forEach((node) => node.classList.remove("active"));
          chip.classList.add("active");
          photos = chip.dataset.album === "all" ? allPhotos : albums.find((album) => String(album.id) === chip.dataset.album)?.items || [];
          draw();
        });
      });
      draw();
    },
  };
}

async function viewFaq() {
  const { items } = await cached("/api/faqs");
  const categories = [...new Set(items.map((item) => item.category))];

  return {
    title: "Frequently asked questions — Junior High School",
    html: `
      ${pageHero("Help centre", "Frequently asked questions", "Fees, admissions, examinations and everyday school life — answered.")}
      <section class="section section-cream">
        <div class="wrap faq-layout">
          <div>
            <div class="search-inline" style="margin-bottom:1rem">
              <input type="search" id="faq-search" placeholder="Search questions…" aria-label="Search frequently asked questions">
            </div>
            <div class="chips" id="faq-filters" style="margin-bottom:1.4rem">
              <button type="button" class="chip active" data-category="All">All</button>
              ${categories.map((category) => `<button type="button" class="chip" data-category="${esc(category)}">${esc(category)}</button>`).join("")}
            </div>
            <div class="accordion" id="faq-list">
              ${items
                .map(
                  (item, index) => `
                <details class="accordion-item" data-category="${esc(item.category)}" ${index === 0 ? "open" : ""}>
                  <summary>${esc(item.question)}</summary>
                  <div class="accordion-body"><p>${esc(item.answer)}</p></div>
                </details>`,
                )
                .join("")}
            </div>
            <p class="muted" id="faq-empty" hidden>No questions match that search. <a href="/contact" data-link>Ask the office directly</a>.</p>
          </div>
          <aside class="card">
            <h3>Still stuck?</h3>
            <p class="muted small">Send the office a message and we will come back to you within two working days.</p>
            <a class="btn btn-primary btn-sm" href="/contact" data-link>Contact us</a>
            <hr class="rule">
            <p class="muted small" style="margin:0">Or call <a href="tel:+263773895330" data-setting-href="phone" data-setting="phone">077 389 5330</a> during office hours.</p>
          </aside>
        </div>
      </section>`,
    mount: () => {
      const search = document.getElementById("faq-search");
      const empty = document.getElementById("faq-empty");
      const entries = [...document.querySelectorAll(".accordion-item")];
      let category = "All";

      const apply = () => {
        const query = search.value.trim().toLowerCase();
        let shown = 0;
        entries.forEach((entry) => {
          const matchesCategory = category === "All" || entry.dataset.category === category;
          const matchesQuery = !query || entry.textContent.toLowerCase().includes(query);
          entry.hidden = !(matchesCategory && matchesQuery);
          if (!entry.hidden) shown += 1;
        });
        empty.hidden = shown > 0;
      };

      document.querySelectorAll("#faq-filters .chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          document.querySelectorAll("#faq-filters .chip").forEach((node) => node.classList.remove("active"));
          chip.classList.add("active");
          category = chip.dataset.category;
          apply();
        });
      });
      search.addEventListener("input", apply);
    },
  };
}

async function viewContact() {
  const site = await cached("/api/site");
  const s = site.settings;
  return {
    title: "Contact — Junior High School",
    html: `
      ${pageHero("Contact", "Talk to the school", "The office is open on weekdays. For admissions, examinations or fees, we will put you through to the right person.")}
      <section class="section section-cream">
        <div class="wrap contact-grid">
          <div>
            <p class="eyebrow">Visit or call</p>
            <h2>School office</h2>
            <p class="muted" style="margin-bottom:1.8rem">Visitors report to reception at the main gate, where a member of staff will sign them in and direct them to the right office.</p>
            <ul class="contact-list">
              <li><span class="label">Address</span><span class="value">${esc(s.address)}</span></li>
              <li><span class="label">Telephone</span><span class="value"><a href="tel:${esc((s.phone || "").replace(/\s/g, ""))}">${esc(s.phone)}</a></span></li>
              <li><span class="label">Email</span><span class="value"><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></span></li>
              <li><span class="label">Office hours</span><span class="value">${esc(s.office_hours)}</span></li>
              <li><span class="label">Website</span><span class="value"><a href="${esc(s.website_url || "https://juniorhighschool.ac.zw")}" target="_blank" rel="noopener">juniorhighschool.ac.zw</a></span></li>
              <li><span class="label">Facebook</span><span class="value"><a href="${esc(s.facebook_url || "https://www.facebook.com/juniorhighschool1")}" target="_blank" rel="noopener">Junior High School Masvingo</a></span></li>
            </ul>
            <div class="card" style="margin-top:1.8rem">
              <h3>Finding us</h3>
              <p class="muted small" style="margin:0 0 0.9rem">The school is at 30588 Lundi Drive in Rhodhene, Masvingo. Turn off the city-centre road into Rhodhene and follow Lundi Drive until you reach the school gate, where a member of staff will direct you. For directions, call 077 389 5330.</p>
              <a class="link-arrow" href="https://www.google.com/maps/search/?api=1&amp;query=Junior+High+School+Masvingo" target="_blank" rel="noopener">Open in Google Maps</a>
            </div>
          </div>
          <div class="form-card">
            <p class="eyebrow">Send a message</p>
            <h2 style="font-size:1.5rem">How can we help?</h2>
            <p class="muted small" style="margin-bottom:1.4rem">Messages reach the school office and are answered within two working days.</p>
            <form id="contact-form" novalidate>
              <div id="contact-message" class="form-message" role="status" aria-live="polite"></div>
              <div class="field-row">
                <div class="field"><label for="contact-name">Your name</label><input id="contact-name" name="name" required autocomplete="name" placeholder="e.g. Tariro Chuma"></div>
                <div class="field"><label for="contact-phone">Phone (optional)</label><input id="contact-phone" name="phone" type="tel" autocomplete="tel" placeholder="+263 ..."></div>
              </div>
              <div class="field"><label for="contact-email">Email address</label><input id="contact-email" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></div>
              <div class="field"><label for="contact-subject">Subject</label>
                <select id="contact-subject" name="subject">
                  <option>Admissions enquiry</option><option>Fees and payments</option><option>Examinations and results</option>
                  <option>Transfer request</option><option>General enquiry</option>
                </select>
              </div>
              <div class="field"><label for="contact-body">Message</label><textarea id="contact-body" name="message" required placeholder="Tell us what you need help with."></textarea></div>
              <div class="hp" aria-hidden="true"><label for="contact-company">Company</label><input id="contact-company" name="company" tabindex="-1" autocomplete="off"></div>
              <button class="btn btn-primary" type="submit">Send message</button>
              <p class="form-note" style="margin-top:0.8rem">We only use your details to reply to this enquiry.</p>
            </form>
          </div>
        </div>
      </section>`,
  };
}

async function viewNotFound() {
  return {
    title: "Page not found — Junior High School",
    html: `
      <section class="section section-cream" style="min-height:60vh">
        <div class="wrap" style="text-align:center;max-width:560px">
          <p class="eyebrow" style="justify-content:center">404</p>
          <h1>That page has moved</h1>
          <p class="muted">The page you were looking for isn't here. Try the news, or head back to the home page.</p>
          <div class="hero-actions" style="justify-content:center;margin-top:1.6rem">
            <a class="btn btn-primary" href="/" data-link>Home</a>
            <a class="btn btn-outline" href="/news" data-link>News</a>
          </div>
        </div>
      </section>`,
  };
}

/* ---------------- routing ---------------- */

const routes = [
  { test: (path) => path === "/", view: viewHome },
  { test: (path) => path === "/about", view: viewAbout },
  { test: (path) => path === "/leadership", view: viewLeadership },
  { test: (path) => path === "/academics", view: viewAcademics },
  { test: (path) => path === "/admissions", view: viewAdmissions },
  { test: (path) => path === "/apply", view: viewApply },
  { test: (path) => path === "/news", view: viewNews },
  { test: (path) => path.startsWith("/news/"), view: viewArticle, param: (path) => decodeURIComponent(path.slice(6)) },
  { test: (path) => path === "/events", view: viewEvents },
  { test: (path) => path === "/gallery", view: viewGallery },
  { test: (path) => path === "/faq", view: viewFaq },
  { test: (path) => path === "/contact", view: viewContact },
];

let renderToken = 0;

async function render(path, options = {}) {
  const token = ++renderToken;
  const route = routes.find((entry) => entry.test(path));
  const scrollTo = options.scrollTo;

  app.innerHTML = `
    <div class="wrap section">
      <div class="skeleton skeleton-line" style="max-width:280px"></div>
      <div class="skeleton skeleton-block"></div>
      <div class="skeleton skeleton-line"></div>
    </div>`;

  try {
    const result = route ? await route.view(route.param ? route.param(path) : undefined) : await viewNotFound();
    if (token !== renderToken) return;

    app.innerHTML = result.html;
    document.title = result.title || "Junior High School, Masvingo";
    const meta = document.querySelector('meta[name="description"]');
    if (meta && result.description) meta.setAttribute("content", result.description);
    setActiveNav(path);
    nav.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");

    if (result.mount) result.mount();
    revealAll();
    animateCounters();
    updateScrollChrome();

    if (scrollTo) {
      requestAnimationFrame(() => document.getElementById(scrollTo)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } else {
      window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    }
  } catch (error) {
    if (token !== renderToken) return;
    app.innerHTML = `<section class="section"><div class="wrap"><h1>Something went wrong</h1><p class="muted">${esc(error.message)}</p><p><a class="btn btn-primary" href="/" data-link>Back to home</a></p></div></section>`;
  }
}

function go(url, options = {}) {
  const target = new URL(url, location.origin);
  if (target.origin !== location.origin) return;
  const path = target.pathname.replace(/\/+$/, "") || "/";

  if (options.replace) history.replaceState({}, "", target.pathname + target.search);
  else history.pushState({}, "", target.pathname + target.search);

  render(path, { scrollTo: target.hash ? target.hash.slice(1) : options.scrollTo });
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link) return;
  const href = link.getAttribute("href");
  if (!href || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("#")) return;
  if (link.target === "_blank" || link.hasAttribute("download")) return;
  if (href.startsWith("/api/")) return;
  if (href.startsWith("/admin")) return;

  event.preventDefault();
  overlay.hidden = true;
  document.body.classList.remove("no-scroll");
  if (href === location.pathname + location.search && !href.includes("#")) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  go(href);
});

window.addEventListener("popstate", () => {
  render(location.pathname.replace(/\/+$/, "") || "/", { scrollTo: location.hash ? location.hash.slice(1) : null });
});

/* ---------------- newsletter + reveal ---------------- */

document.addEventListener("submit", async (event) => {
  const form = event.target.closest(".js-newsletter");
  if (!form) return;
  event.preventDefault();
  const note = form.querySelector("[data-newsletter-note]");
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const result = await api("/api/subscribers", {
      method: "POST",
      body: JSON.stringify({ email: form.email.value.trim() }),
    });
    if (note) note.textContent = result.message;
    form.reset();
  } catch (error) {
    if (note) note.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

function animateCounters() {
  const nodes = [...document.querySelectorAll("[data-count]")];
  if (!nodes.length || !("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        const node = entry.target;
        const match = String(node.dataset.count).match(/^([^\d]*)([\d,]+)(.*)$/);
        if (!match) return;
        const target = Number(match[2].replace(/,/g, ""));
        if (!Number.isFinite(target)) return;
        const started = performance.now();
        const suffix = match[3];
        const prefix = match[1];
        const grouped = match[2].includes(",");
        const step = (now) => {
          const progress = Math.min(1, (now - started) / 1200);
          const eased = 1 - Math.pow(1 - progress, 3);
          const value = Math.round(target * eased);
          node.textContent = `${prefix}${grouped ? value.toLocaleString("en-US") : value}${suffix}`;
          if (progress < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    },
    { threshold: 0.4 },
  );
  nodes.forEach((node) => observer.observe(node));
}

let revealObserver = null;
function revealAll() {
  if (!("IntersectionObserver" in window)) return;
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 },
    );
  }
  document.querySelectorAll(".reveal:not(.visible)").forEach((node) => revealObserver.observe(node));
}

/* ---------------- scroll progress + back to top ---------------- */

const progressBar = document.getElementById("scroll-progress");
const toTop = document.getElementById("to-top");

function updateScrollChrome() {
  if (progressBar) {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
  }
  if (toTop) toTop.classList.toggle("show", window.scrollY > 600);
}

window.addEventListener("scroll", updateScrollChrome, { passive: true });
if (toTop) {
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

/* swipe through gallery photos on touch screens */
let touchStartX = null;
lightbox.addEventListener(
  "touchstart",
  (event) => {
    touchStartX = event.changedTouches[0]?.clientX ?? null;
  },
  { passive: true },
);
lightbox.addEventListener(
  "touchend",
  (event) => {
    if (touchStartX === null) return;
    const delta = (event.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
    if (Math.abs(delta) > 45) showPhoto(lightboxIndex + (delta < 0 ? 1 : -1));
    touchStartX = null;
  },
  { passive: true },
);

/* ---------------- start ---------------- */

loadSite();
render(location.pathname.replace(/\/+$/, "") || "/", { scrollTo: location.hash ? location.hash.slice(1) : null });
