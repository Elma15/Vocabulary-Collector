// Light and dark mode for the popup and the app. Loaded in <head>, before the
// page is drawn, so it never flashes the wrong colours.
(() => {
  const root = document.documentElement;
  // localStorage can be read at once; chrome.storage also reaches web pages.
  let theme = localStorage.getItem("theme") === "dark" ? "dark" : "light";

  function apply(next) {
    theme = next === "dark" ? "dark" : "light";
    root.dataset.theme = theme;
    localStorage.setItem("theme", theme);
    for (const button of document.querySelectorAll(".theme-toggle")) {
      button.textContent = theme === "dark" ? "Light mode" : "Dark mode";
    }
  }

  apply(theme);
  chrome.storage.local.get("theme").then((stored) => apply(stored.theme));
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.theme) apply(changes.theme.newValue);
  });
  document.addEventListener("DOMContentLoaded", () => apply(theme));
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".theme-toggle")) return;
    apply(theme === "dark" ? "light" : "dark");
    chrome.storage.local.set({ theme });
  });
})();
