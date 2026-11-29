// Board selection, changed stamps and lane folding are browser preferences, restored after live swaps.
(function () {
  const kit = window.trickster ||= {};
  const cards = () => [...document.querySelectorAll("a.story-card[data-story]")];
  let selected = null;
  const read = (key) => { try { return JSON.parse(window.localStorage.getItem(key) || "null"); } catch { return null; } };
  const save = (key, value) => { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing. */ } };
  let opened = read("trickster:opened");
  const folds = read("trickster:lanes") || {};
  const panels = read("trickster:folds") || {}; // #342: each panel head's fold, per viewer
  const wired = new WeakSet();
  let doneShow = "all"; // the Done panel's view (all, pr, closed), kept across live swaps
  /** Press the Done segment `id` and let board.css show only its rows (data-done-show on the panel) */
  function showDone(id) {
    for (const panel of document.querySelectorAll('[data-panel="done"]')) {
      panel.dataset.doneShow = id;
      for (const seg of panel.querySelectorAll("[data-done-seg]")) seg.setAttribute("aria-pressed", String(seg.dataset.doneSeg === id));
    }
  }
  function restore() {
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
    for (const lane of document.querySelectorAll("[data-lane]")) {
      const details = lane.querySelector("details");
      if (!details) continue;
      if (Object.hasOwn(folds, lane.dataset.lane)) details.open = folds[lane.dataset.lane];
      if (!wired.has(details)) {
        wired.add(details);
        details.addEventListener("toggle", () => { folds[lane.dataset.lane] = details.open; save("trickster:lanes", folds); });
      }
    }
    for (const head of document.querySelectorAll("[data-panel] > button[data-fold]")) {
      const id = head.closest("[data-panel]").dataset.panel;
      if (Object.hasOwn(panels, id)) head.setAttribute("aria-expanded", String(panels[id]));
    }
    const display = read("trickster:display");
    for (const radio of document.querySelectorAll('[data-display] input[name="group"]')) if (display) radio.checked = radio.value === display;
    if (doneShow !== "all") showDone(doneShow);
    fitGrid();
    fitCols();
    tabs();
    // Grid widths are restored from the swapped heads, including newly empty columns.
    const page = document.querySelector(".board-page");
    if (page) page.style.setProperty("--board-grid", [...document.querySelectorAll(".colheads .ch")].map((head) => head.classList.contains("folded") ? "34px" : "minmax(170px,1fr)").join(" "));
  }
  const narrow = () => Boolean(window.matchMedia?.("(max-width:1100px)").matches);
  /** The board and rail fill the first screen down to the Done fold (none on a narrow screen) */
  function fitGrid() {
    const grid = document.querySelector("[data-board-grid]"), done = document.querySelector('[data-part="done"]'), first = document.querySelector('[data-part="first-use"]');
    if (!grid || narrow() || typeof window.innerHeight !== "number") return;
    const top = grid.getBoundingClientRect().top + (window.scrollY || 0);
    // the screen height; a still passes it as h<px> in the hash (headless shots report innerHeight ~100 px short)
    const screen = Number(/h(\d+)/.exec(location.hash || "")?.[1]) || window.innerHeight;
    // an open Done leaves the board one whole card per column (done-closed.png): column head + the tallest first card + the "+N more" line
    let least = 360;
    if (done?.querySelector('[data-fold][aria-expanded="true"]')) {
      const firsts = [...document.querySelectorAll("[data-col] .col-body")].map((body) => body.querySelector("a.story-card"));
      for (const card of firsts) if (card) card.hidden = false;
      least = Math.max(170, 50 + Math.max(0, ...firsts.map((card) => card?.getBoundingClientRect().height || 0)) + 36);
    }
    grid.style.height = `${Math.max(least, screen - top - (done?.getBoundingClientRect().height || 40) - (first?.getBoundingClientRect().height || 0) - 36)}px`;
  }
  /** Under 1100 px one stage at a time: the pressed tab's column shows (board.css) */
  function tabs(id) {
    const all = [...document.querySelectorAll("[data-stage-tab]")];
    if (!all.length) return;
    const on = id || all.find((tab) => tab.getAttribute("aria-pressed") === "true")?.dataset.stageTab || all[0].dataset.stageTab;
    for (const tab of all) tab.setAttribute("aria-pressed", String(tab.dataset.stageTab === on));
    for (const col of document.querySelectorAll('.board-cols > [data-part^="col-"]')) col.classList.toggle("tab-on", col.dataset.part === `col-${on}`);
    if (narrow() && !tabs.folded) { tabs.folded = true; for (const band of document.querySelectorAll("details.inflight")) band.open = false; }
  }
  document.addEventListener("click", (event) => { const tab = event.target.closest?.("[data-stage-tab]"); if (tab) tabs(tab.dataset.stageTab); });
  /** Every column: hide the whole cards that do not fit its panel and say "+N more in <column>" (N = the column's count − the cards shown) */
  function fitCols() {
    for (const body of document.querySelectorAll("[data-col] .col-body")) {
      if (typeof body.getBoundingClientRect !== "function") return;
      const more = body.querySelector("[data-more]"), bottom = (document.querySelector("[data-board-grid]") || body).getBoundingClientRect().bottom - 10, rows = [...body.querySelectorAll("a.story-card")].filter((row) => !row.closest("[data-other-fold]")), folded = body.querySelectorAll("[data-other-fold] a.story-card").length; // the closed fold keeps its rows out of the fit
      if (!bottom) continue;
      let shown = 0;
      for (const room of [0, 24]) { // the first card always stays; // the "+N more" line takes 24 px once a card is hidden
        shown = 0;
        for (const row of rows) { row.hidden = false; row.hidden = row !== rows[0] && row.getBoundingClientRect().bottom > bottom - (more ? room : 0); if (!row.hidden) shown += 1; }
        if (shown === rows.length) break;
      }
      const total = Number(more?.dataset.total || rows.length);
      shown += folded;
      if (more) { more.textContent = `+${total - shown} more in ${body.closest("[data-col]").querySelector(".col-head b")?.textContent || ""}`; more.hidden = total === shown; }
    }
  }
  document.addEventListener("click", (event) => {
    const head = event.target.closest?.("[data-panel] > button[data-fold]");
    if (!head) return;
    const open = head.getAttribute("aria-expanded") !== "true";
    head.setAttribute("aria-expanded", String(open));
    panels[head.closest("[data-panel]").dataset.panel] = open;
    save("trickster:folds", panels);
    fitGrid();
    fitCols();
  });
  document.addEventListener("click", (event) => { const seg = event.target.closest?.("[data-done-seg]"); if (seg) { doneShow = seg.dataset.doneSeg; showDone(doneShow); } });
  document.addEventListener("change", (event) => {
    const radio = event.target.closest?.('[data-display] input[name="group"]');
    if (!radio || !radio.checked) return;
    save("trickster:display", radio.value);
    const query = new URLSearchParams(location.search);
    if (radio.value === "main") query.set("group", "main"); else query.delete("group");
    try { location.search = query.toString() ? `?${query}` : ""; } catch { /* no navigation */ }
  });
  kit.boardSwapped = restore;
  restore();
  // The remembered Display (#355): a Board opened without `group` while "main" is stored goes to ?group=main once; "flat" or an explicit group stays
  const wanted = new URLSearchParams(location.search);
  if (read("trickster:display") === "main" && location.pathname === "/" && !wanted.has("group")) {
    wanted.set("group", "main");
    try { location.search = `?${wanted}`; } catch { /* no navigation */ }
  }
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
    if (!card) return;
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
      const columns = [...document.querySelectorAll(".colheads .ch")].map((head) => head.dataset.column);
      const col = current?.closest("[data-column]")?.dataset.column;
      for (let i = columns.indexOf(col) + (key === "l" ? 1 : -1); i >= 0 && i < columns.length; i += key === "l" ? 1 : -1) {
        const next = list.find((card) => card.closest("[data-column]")?.dataset.column === columns[i]);
        if (next) { select(next); break; }
      }
    } else if (key === "Enter") current?.click();
    else if (key === "p" && current) setParent(current);
    else if (key === "a" && current) document.querySelector(`[data-need="${current.dataset.story}"]`)?.querySelector("[data-answer]")?.click();
    else if (key === "?") document.querySelector("dialog[data-shortcuts]")?.showModal();
    else if (/^[1-5]$/.test(key)) location.href = ["/", "/todo", "/codex", "/checks", "/runs"][Number(key) - 1];
    else return;
    event.preventDefault();
  });
})();
