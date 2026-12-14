// Board selection, changed stamps and panel folds are browser preferences, restored after live swaps.
(function () {
  const kit = window.trickster ||= {};
  // `i`: the Board's Inbox column, from any page. 1, 2, 3, H: the open Inbox story's triage; registered first, so the
  // board's own 1-5 and h see the key as taken.
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")
      || document.activeElement?.isContentEditable || document.querySelector("dialog[open]")) return;
    const key = event.key.toLowerCase();
    const exit = { 1: "accept", 2: "duplicate", 3: "decline", h: "snooze" }[key];
    const triage = exit && document.querySelector(`[data-story-panel] [data-triage="${exit}"]`);
    // o, c: Look OK and Needs changes of the open peek's story, else the focused or selected card (its own verb buttons)
    const verdict = { o: "ok", c: "changes" }[key];
    const open = verdict && document.querySelector("[data-story-panel]")?.dataset.storyPanel;
    const card = verdict && (open ? cards().find((one) => one.dataset.story === open)
      : document.activeElement?.closest?.("a.story-card") || cards().find((one) => one.dataset.story === selected));
    const look = card?.querySelector(`[data-look="${verdict}"]`);
    if (triage) triage.click();
    else if (look) look.click();
    else if (key === "i") location.href = "/#inbox";
    else return;
    event.preventDefault();
  });
  const cards = () => [...document.querySelectorAll("a.story-card[data-story]")];
  let selected = null;
  const read = (key) => { try { return JSON.parse(window.localStorage.getItem(key) || "null"); } catch { return null; } };
  const save = (key, value) => { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing. */ } };
  let opened = read("trickster:opened");
  const panels = read("trickster:folds") || {}; // #342: each panel head's fold, per viewer
  const wired = new WeakSet();
  const kept = new Map(); // job rows and recent runs: kept while the page lives
  const SAVED = ["status", "inflight", "after-merge"]; // these folds are kept per browser, with the panels'
  let doneShow = "all"; // the Done panel's view (all, pr, closed), kept across live swaps
  /** Press the Done segment `id` and let board.css show only its rows (data-done-show on the panel) */
  function showDone(id) {
    for (const panel of document.querySelectorAll('[data-panel="done"]')) {
      panel.dataset.doneShow = id;
      for (const seg of panel.querySelectorAll("[data-done-seg]")) seg.setAttribute("aria-pressed", String(seg.dataset.doneSeg === id));
    }
  }
  const scrolls = {}; // each column's card list scroll, kept across live swaps (a swap draws a new list)
  const columnOf = (node) => node.closest?.("[data-column]")?.dataset.column;
  document.addEventListener("scroll", (event) => { const col = event.target?.matches?.("[data-scroll]") && columnOf(event.target); if (col) scrolls[col] = event.target.scrollTop; }, true);
  function restore() {
    for (const list of document.querySelectorAll("[data-column] [data-scroll]")) { const top = scrolls[columnOf(list)]; if (top) list.scrollTop = top; }
    const first = opened === null;
    opened ||= {};
    for (const card of cards()) {
      const id = card.dataset.story, updated = card.dataset.updated;
      if (first) opened[id] = updated;
      const dot = card.querySelector?.(".changed-dot");
      if (dot) dot.hidden = !opened[id] || opened[id] === updated;
      if (!opened[id]) opened[id] = updated;
      card.classList.toggle("selected", selected === id);
    }
    save("trickster:opened", opened);
    for (const fold of document.querySelectorAll("details[data-fold-key]")) { // untouched: as the server drew it
      const key = fold.dataset.foldKey, saved = SAVED.includes(key);
      const was = saved ? panels[key] : kept.get(key);
      if (was !== undefined) fold.open = was;
      if (wired.has(fold)) continue;
      wired.add(fold);
      fold.addEventListener("toggle", () => {
        if (!saved) { kept.set(key, fold.open); return; }
        panels[key] = fold.open;
        save("trickster:folds", panels);
      });
    }
    for (const head of document.querySelectorAll("[data-panel] > button[data-fold]")) {
      const id = head.closest("[data-panel]").dataset.panel;
      if (Object.hasOwn(panels, id)) head.setAttribute("aria-expanded", String(panels[id]));
    }
    if (doneShow !== "all") showDone(doneShow);
    tabs();
  }
  /** Under 1100 px one stage at a time: the pressed tab's column shows (board.css) */
  function tabs(id) {
    const all = [...document.querySelectorAll("[data-stage-tab]")];
    if (!all.length) return;
    const on = id || all.find((tab) => tab.getAttribute("aria-pressed") === "true")?.dataset.stageTab || all[0].dataset.stageTab;
    for (const tab of all) tab.setAttribute("aria-pressed", String(tab.dataset.stageTab === on));
    for (const col of document.querySelectorAll('.board-cols > [data-part^="col-"]')) col.classList.toggle("tab-on", col.dataset.part === `col-${on}`);
  }
  document.addEventListener("click", (event) => { const tab = event.target.closest?.("[data-stage-tab]"); if (tab) tabs(tab.dataset.stageTab); });
  document.addEventListener("click", (event) => {
    const head = event.target.closest?.("[data-panel] > button[data-fold]");
    if (!head) return;
    const open = head.getAttribute("aria-expanded") !== "true";
    head.setAttribute("aria-expanded", String(open));
    panels[head.closest("[data-panel]").dataset.panel] = open;
    save("trickster:folds", panels);
  });
  document.addEventListener("click", (event) => { const seg = event.target.closest?.("[data-done-seg]"); if (seg) { doneShow = seg.dataset.doneSeg; showDone(doneShow); } });
  kit.boardSwapped = restore;
  restore();
  function select(card) {
    if (!card) return;
    selected = card.dataset.story;
    for (const one of cards()) one.classList.toggle("selected", one === card);
    card.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  /** `p` (#222): open the card as Enter does, then its panel's Edit dialog on Main story; a main story refuses */
  function setParent(card) {
    const id = card.dataset.story;
    if (card.dataset.level === "main") { kit.toast(`#${id} is a main story: a sub-story can't have its own (one level only)`); return; }
    card.click();
    let tries = 40; // the panel arrives after its fetch: look for its Edit dialog for 2 s
    (function edit() {
      const aside = document.querySelector(`[data-story-panel="${id}"]`);
      if (aside?.querySelector("dialog[data-edit]")) kit.editOpen?.(aside, "parent");
      else if (tries-- > 0) setTimeout(edit, 50);
    })();
  }
  document.addEventListener("click", (event) => {
    const card = event.target.closest?.("a.story-card[data-story]");
    if (!card || event.target.closest("[data-copy-id]")) return; // copying the id reads nothing
    selected = card.dataset.story;
    opened[selected] = card.dataset.updated;
    save("trickster:opened", opened);
    const dot = card.querySelector?.(".changed-dot");
    if (dot) dot.hidden = true;
  });
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(document.activeElement?.tagName || "")
      || document.activeElement?.isContentEditable || document.querySelector("dialog[open]")) return;
    const list = cards(), current = list.find((card) => card.dataset.story === selected), index = list.indexOf(current);
    const key = event.key;
    if (["j", "k"].includes(key)) select(list[Math.max(0, Math.min(list.length - 1, index + (key === "j" ? 1 : -1)))]);
    else if (["h", "l"].includes(key)) {
      const columns = [...document.querySelectorAll("[data-board-cols] [data-column]")].map((column) => column.dataset.column);
      const col = current?.closest("[data-column]")?.dataset.column;
      for (let i = columns.indexOf(col) + (key === "l" ? 1 : -1); i >= 0 && i < columns.length; i += key === "l" ? 1 : -1) {
        const next = list.find((card) => card.closest("[data-column]")?.dataset.column === columns[i]);
        if (next) { select(next); break; }
      }
    } else if (key === "Enter") {
      const link = document.activeElement?.closest?.("a"); // a focused card wins over the selected one; another link is its own
      if (link && !link.dataset.story) return;
      (link || current)?.click();
    }
    else if (key === "p" && current) setParent(current);
    else if (key === "a" && current) document.querySelector(`[data-need="${current.dataset.story}"]`)?.querySelector("[data-answer]")?.click();
    else if (key === "?") document.querySelector("dialog[data-shortcuts]")?.showModal();
    else if (/^[1-5]$/.test(key)) location.href = ["/", "/todo", "/codex", "/checks", "/runs"][Number(key) - 1];
    else return;
    event.preventDefault();
  });
})();
