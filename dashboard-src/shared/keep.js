// A section left open stays open in this browser, per project (docs/specs/new-dashboard.md, value 10): its state is in localStorage under
// the project's name and the fold's, never sent anywhere. Used for the folds the server draws and for the Fold part.
const seen = new WeakSet();
const keyOf = (name) => `trickster-fold:${document.getElementById("app")?.getAttribute("data-project") ?? ""}:${name}`;

/** Opens or closes a <details data-fold="name"> as it was left, and keeps what a person does with it from now on (once for each element) */
export function keepFold(details) {
  if (!details || seen.has(details)) return;
  seen.add(details);
  const key = keyOf(details.getAttribute("data-fold"));
  try { const kept = localStorage.getItem(key); if (kept !== null) details.open = kept === "1"; } catch { /* no storage: it starts as drawn */ }
  details.addEventListener("toggle", () => { try { localStorage.setItem(key, (details.hasAttribute("data-opener") ? details.hasAttribute("data-open") : details.open) ? "1" : "0"); } catch { /* the choice lasts until the page closes */ } });
}
