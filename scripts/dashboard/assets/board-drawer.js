// The Inbox drawer (docs/specs/board-redesign.md "Inbox drawer"): opened from the header's Inbox button, the legend or
// `i`; one item at a time (n of N, J/K); 1 or Enter opens Accept (today's Accept fields), 2 Duplicate, 3 Decline,
// H Snooze, each one inline field focused, Enter in it sends (board-actions.js posts the triage form); Esc closes.
(function () {
  const drawer = () => document.querySelector("[data-drawer]");
  const items = () => [...(drawer()?.querySelectorAll("[data-inbox-item]") || [])];
  const isOpen = () => { const one = drawer(); return Boolean(one) && one.hidden === false; };
  let at = 0;
  function show(index) {
    const list = items();
    at = Math.max(0, Math.min(list.length - 1, index));
    list.forEach((item, i) => item.classList.toggle("current", i === at));
    const pos = drawer()?.querySelector("[data-drawer-pos]");
    if (pos) pos.textContent = list.length ? `${at + 1} of ${list.length}` : "Inbox empty";
  }
  function open() { const one = drawer(); if (!one) return; one.hidden = false; window.trickster?.loadPart?.("inbox"); show(at); }
  function close() { const one = drawer(); if (one) one.hidden = true; }
  function field(exit) {
    const item = items()[at];
    if (!item) return;
    for (const form of item.querySelectorAll("[data-triage-form]")) form.hidden = true;
    const form = item.querySelector(`[data-triage-form][data-exit="${exit}"]`);
    if (!form) return;
    form.hidden = false;
    form.querySelector("input, select")?.focus();
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-inbox-open]") && drawer()) { event.preventDefault(); open(); } // elsewhere the sidebar's /#inbox opens it on the Board
    else if (event.target.closest?.("[data-drawer-close]")) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if (typing) { if (event.key === "Escape" && isOpen()) { document.activeElement.closest("form").hidden = true; drawer().querySelector("[data-drawer-pos]")?.focus?.(); } return; }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (!isOpen()) { if (key === "i" && !document.querySelector("dialog[open]")) { open(); event.preventDefault(); } return; }
    const exits = { 1: "accept", Enter: "accept", 2: "duplicate", 3: "decline", h: "snooze" };
    if (Object.hasOwn(exits, key)) field(exits[key]);
    else if (key === "j" || key === "k") show(at + (key === "j" ? 1 : -1));
    else if (key === "Escape") close();
    else return;
    event.preventDefault();
  });
  if (location.hash === "#inbox") open();
  (window.trickster ||= {}).drawerSwapped = () => { if (isOpen()) show(at); };
})();
