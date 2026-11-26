/* Applied before first paint so the saved theme never flashes. Kept as a
   classic blocking script rather than inline code so the strict CSP holds. */
try {
  var savedTheme = localStorage.getItem("jhs-theme");
  if (savedTheme !== "emerald" && savedTheme !== "daylight") savedTheme = "cyber";
  document.documentElement.dataset.theme = savedTheme;
  document.documentElement.dataset.mode = savedTheme === "daylight" ? "light" : "dark";
} catch (error) {
  document.documentElement.dataset.theme = "cyber";
  document.documentElement.dataset.mode = "dark";
}
