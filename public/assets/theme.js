/* Junior High School — theme engine and glass UI interactions.
   Loaded on the public site and the staff portal before their own scripts. */

const THEMES = [
  { id: "cyber", label: "Cyber Electric", short: "Cyber", dot: "#00F0FF" },
  { id: "emerald", label: "Executive Emerald", short: "Emerald", dot: "#10B981" },
  { id: "daylight", label: "Frosted Daylight", short: "Daylight", dot: "#2563EB" },
];
const STORAGE_KEY = "jhs-theme";
const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const isTheme = (value) => THEMES.some((theme) => theme.id === value);

function paintSwitch(active) {
  document.querySelectorAll("[data-theme-choice]").forEach((button) => {
    const on = button.dataset.themeChoice === active;
    button.classList.toggle("active", on);
    button.setAttribute("aria-pressed", String(on));
  });
}

function applyTheme(theme, { persist = true } = {}) {
  const id = isTheme(theme) ? theme : "cyber";
  root.dataset.theme = id;
  root.dataset.mode = id === "daylight" ? "light" : "dark";
  root.style.colorScheme = root.dataset.mode === "light" ? "light" : "dark";
  const colour = id === "daylight" ? "#F1F5F9" : id === "emerald" ? "#0A1612" : "#070B14";
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute("content", colour));
  paintSwitch(id);
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage can be blocked; the theme still applies for this visit */
    }
  }
  window.dispatchEvent(new CustomEvent("jhs-theme-change", { detail: { theme: id } }));
}

function buildSwitcher(container) {
  container.classList.add("theme-switcher");
  container.setAttribute("role", "group");
  if (!container.hasAttribute("aria-label")) container.setAttribute("aria-label", "Colour theme");
  container.innerHTML = THEMES.map(
    (theme) => `
      <button type="button" class="theme-choice" data-theme-choice="${theme.id}" aria-pressed="false" title="${theme.label} theme">
        <span class="theme-dot" style="background:${theme.dot};color:${theme.dot}" aria-hidden="true"></span>
        <span class="theme-name">${theme.short}</span>
      </button>`,
  ).join("");
}

function mountSwitchers() {
  document.querySelectorAll("[data-theme-switcher]").forEach(buildSwitcher);
  paintSwitch(root.dataset.theme || "cyber");
}

function ambient() {
  if (document.querySelector(".ambient-aurora")) return;
  const layer = document.createElement("div");
  layer.className = "ambient-aurora";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML =
    '<span class="a1"></span><span class="a2"></span><span class="a3"></span><span class="mesh"></span>';
  document.body.prepend(layer);
}

/* ---- click ripple ---- */
const RIPPLE_TARGETS =
  ".btn, .icon-button, .nav-toggle, .portal-nav button, .chip, .theme-choice, .quicklink, .lightbox-nav, .lightbox-close, .announcement-close, .to-top, .whatsapp-float, .sidebar-foot button, .article-share a, .article-share button";

document.addEventListener("pointerdown", (event) => {
  if (event.button > 0 || reduceMotion.matches) return;
  const target = event.target.closest(RIPPLE_TARGETS);
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2.1;
  const ripple = document.createElement("span");
  ripple.className = "ui-ripple";
  ripple.style.width = ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
  ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
  target.appendChild(ripple);
  ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
  window.setTimeout(() => ripple.remove(), 900);
});

/* ---- cursor spotlight coordinates ---- */
const SPOTLIGHT_TARGETS =
  ".btn, .icon-button, .card, .panel, .event-card, .news-card, .staff-card, .quicklink, .form-card, .application-card, .enquiry-item, .stat-tile, .login-card, .testimonial, .upload-card, .portal-nav button, .theme-choice, .chip";

document.addEventListener(
  "pointermove",
  (event) => {
    if (reduceMotion.matches) return;
    const target = event.target.closest(SPOTLIGHT_TARGETS);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    target.style.setProperty("--mouse-x", `${event.clientX - rect.left}px`);
    target.style.setProperty("--mouse-y", `${event.clientY - rect.top}px`);
  },
  { passive: true },
);

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-theme-choice]");
  if (!button) return;
  applyTheme(button.dataset.themeChoice);
});

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY && event.newValue) applyTheme(event.newValue, { persist: false });
});

window.JHSTheme = { apply: applyTheme, themes: THEMES, current: () => root.dataset.theme };

ambient();
mountSwitchers();
applyTheme(root.dataset.theme || "cyber", { persist: false });
