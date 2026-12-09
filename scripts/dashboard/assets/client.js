// The dashboard page's own script: the Ctrl K palette (jump to a page or story), the + Idea box and the story panel's
// Move, each POST with the start token the server put on <body>. live.js draws changed parts and owns the toasts.
(function () {
  const token = document.body.dataset.token || "";
  const kit = window.trickster;
  async function post(url, body) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": token }, body: JSON.stringify(body) });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(answer.error || `Refused (${res.status})`), { status: res.status, code: answer.code });
    return answer;
  }

  // ---------- The palette
  const palette = document.querySelector("[data-palette]");
  const input = document.querySelector("[data-palette-input]");
  const jumps = [...document.querySelectorAll("[data-jump]")];
  const shown = () => jumps.filter((one) => !one.hidden);
  function openPalette() { input.value = ""; filter(); palette.showModal(); input.focus(); }
  function filter() {
    const query = input.value.trim().toLowerCase().replace(/^#/, "");
    jumps.forEach((one, at) => { one.hidden = query ? !one.textContent.toLowerCase().includes(query) : at > 30; });
  }
  input.addEventListener("input", filter);
  input.addEventListener("keydown", (event) => { if (event.key === "Enter" && palette.open && shown()[0]) location.href = shown()[0].href; });
  palette.addEventListener("close", () => input.blur()); // a closed box keeps no focus: N and / work again
  document.querySelector("[data-palette-open]")?.addEventListener("click", openPalette); // the header's search box

  // ---------- + Idea: the head's box and the to-do list's form
  const idea = document.querySelector("[data-idea]");
  async function addIdea(form) {
    const text = form.elements.text.value.trim();
    if (!text) return;
    try {
      const answer = await post("/api/stories", { text });
      form.reset();
      if (idea.open) idea.close();
      kit.toast(`Added #${answer.item.id}`);
    } catch (error) { kit.toast(error.message); }
  }
  document.querySelector("[data-idea-open]").addEventListener("click", () => { idea.showModal(); idea.querySelector("textarea").focus(); });
  document.querySelector("[data-idea-cancel]").addEventListener("click", () => idea.close());
  document.addEventListener("submit", (event) => {
    const form = event.target.closest?.("[data-idea-dialog], [data-idea-form]");
    if (form) { event.preventDefault(); addIdea(form); }
  });
  document.addEventListener("keydown", (event) => {
    const form = event.target.closest?.("[data-idea-dialog], [data-idea-form]");
    if (form && event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); addIdea(form); }
  });

  // ---------- The story panel's Move (delegated: the panel is drawn again when a card opens)
  document.addEventListener("submit", async (event) => {
    const form = event.target.closest?.("[data-stage-form]");
    if (!form) return;
    event.preventDefault();
    const id = form.dataset.stageForm;
    const stage = form.elements.stage.value;
    const label = form.elements.stage.selectedOptions?.[0]?.textContent || stage;
    try {
      const answer = await post(`/api/stories/${id}/stage`, { stage, expect: form.dataset.expect });
      form.reset();
      kit.toast(`#${id} moved to ${label}`, { label: "Undo", run: async () => {
        try {
          await post(`/api/stories/${id}/stage`, { stage: answer.from, expect: answer.updatedAt });
        } catch (error) {
          kit.toast(error.status === 404 ? `#${id} is gone` : error.code === "changed" ? `Not undone: #${id} changed since` : error.message);
        }
      } });
    } catch (error) { kit.toast(error.message); }
  });

  // ---------- The peek over the Board (#681): it opens at once from the card on screen, the panel route fills it; Close and
  // Esc go back to /, Back and Forward follow the URL
  const STORY = /^\/story\/(\d+)$/;
  const SLIDE_MS = 160; // panel.css's peek-in
  let wanted = 0, openedAt = 0; // wanted: a reply for a story that is no longer the open one is dropped
  const current = () => document.querySelector("[data-story-panel]");
  // focus: Close takes it when a peek opens; a closed one gives it back to the card that opened it
  function setPanel(node) {
    const old = current(), refocus = !old || old.contains(document.activeElement) || document.activeElement === document.body;
    (old?.closest('[data-part^="panel-"]') || old)?.remove();
    if (node) { document.body.append(node); if (refocus) node.querySelector(".panel-close")?.focus(); return; }
    wanted += 1;
    const opener = document.querySelector(`a.story[data-story="${old?.dataset.storyPanel}"]`);
    opener?.focus();
  }
  document.querySelector(".panel-close")?.focus(); // a shared link drew the panel already open
  // card text reaches the page through textContent and attributes only, never as markup
  function el(tag, attrs, text = "", ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    node.textContent = text;
    node.append(...children);
    return node;
  }
  function skeleton(id) {
    const card = document.querySelector(`a.story-card[data-story="${id}"]`);
    const read = (selector) => card?.querySelector(selector);
    const main = read("[data-main-label]")?.textContent, details = read("[data-card-desc]")?.getAttribute("title");
    const head = el("div", { class: "panel-head" }, "", read('[data-ui="id-pill"]')?.cloneNode(true) || el("span", { class: "id-pill" }, `#${id}`), el("span", { class: "grow" }),
      el("button", { type: "button", "data-copy-link": "" }, "Copy link"), el("a", { class: "button panel-close", href: "/", "data-panel-close": "", "aria-label": "Close" }, "×"));
    return el("aside", { class: "story-panel", "data-story-panel": id, "data-loading": "", "data-slide": "", "aria-label": `Story #${id}`, tabindex: "-1" }, "", head,
      ...(main ? [el("p", { class: "pkind", "data-main-label": "" }, main)] : []),
      el("h2", { class: "ptitle" }, read(".card-title")?.getAttribute("title") || ""),
      ...(details ? [el("p", { class: "pdetails" }, details)] : []),
      el("div", { "data-peek-wait": "", role: "status" }, "", el("i", {}), el("i", {}), el("i", {}), el("p", {}, `Loading the rest of #${id}…`)));
  }
  function failed(id) {
    const box = current().querySelector("[data-peek-wait]");
    box.textContent = "";
    box.setAttribute("data-peek-error", "");
    box.setAttribute("role", "alert");
    box.append(el("p", {}, `#${id} did not load. Nothing was changed.`), el("button", { type: "button", "data-peek-retry": "" }, "Retry"));
  }
  async function showPanel(id) {
    const mine = ++wanted;
    const open = current();
    if (open?.dataset.storyPanel === id && !open.hasAttribute("data-loading")) return; // already filled: typed text stays
    setPanel(skeleton(id));
    openedAt = Date.now();
    const res = await fetch(`/api/part/panel-${id}`, { cache: "no-store" }).catch(() => null); // offline: the error line below
    const html = res?.ok ? await res.text().catch(() => "") : "";
    let node = html && new DOMParser().parseFromString(html, "text/html").querySelector('[data-part^="panel-"]');
    if (mine !== wanted) return;
    if (!node) { failed(id); return; }
    node = document.adoptNode(node);
    const aside = node.querySelector("[data-story-panel]"), ran = Date.now() - openedAt;
    if (ran < SLIDE_MS) { aside.setAttribute("data-slide", ""); aside.style.animationDelay = `-${ran}ms`; } // a quick reply goes on sliding
    setPanel(node);
    kit.countSince?.();
    kit.boardSwapped?.(); // its history fold is kept across live swaps
  }
  const closePanel = () => { setPanel(null); history.pushState(null, "", "/"); };
  document.addEventListener("click", (event) => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey) return; // a new tab keeps its link
    if (event.target.closest("[data-dialog-close]")) { event.target.closest("dialog").close(); return; }
    if (event.target.closest("[data-panel-close]")) { event.preventDefault(); closePanel(); return; }
    if (event.target.closest("[data-peek-retry]")) { showPanel(current().dataset.storyPanel); return; }
    if (event.target.closest("button") || kit.held?.()) return; // a card's button acts alone; a held click only widened the card
    const card = event.target.closest("a.story[data-story]");
    if (!card || event.target.closest("a") !== card) return;
    const href = card.getAttribute("href"), id = STORY.exec(href)?.[1];
    if (!id) return;
    event.preventDefault();
    if (location.pathname !== href) history.pushState(null, "", href);
    showPanel(id);
  });
  window.addEventListener("popstate", () => { const id = STORY.exec(location.pathname)?.[1]; if (id) showPanel(id); else setPanel(null); });

  // ---------- Keys: Ctrl K or / the palette, N a new idea
  document.addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if (event.key === "Escape") {
      const triage = document.activeElement?.closest?.("[data-triage-form]");
      if (triage) { document.activeElement.blur(); triage.reset(); triage.hidden = true; } // an open field or box closes first
      else if (!document.querySelector("dialog[open]") && current()) closePanel();
    }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openPalette(); }
    else if (!typing && event.key === "/") { event.preventDefault(); openPalette(); }
    else if (!typing && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "n") { event.preventDefault(); idea.showModal(); idea.querySelector("textarea").focus(); }
  });

})();
