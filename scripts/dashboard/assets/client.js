// The dashboard page's own script: the Ctrl K palette (jump to a page or story), the + Idea box and the story panel's
// Move, each POST with the start token the server put on <body>; and the live reload (the page is drawn again when a
// store it reads changed, unless you are typing). No HTML is built here from story text: the server drew it escaped.
(function () {
  const token = document.body.dataset.token || "";
  const live = document.querySelector("[data-live]");
  async function post(url, body) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": token }, body: JSON.stringify(body) });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) { window.alert(answer.error || `Refused (${res.status})`); return null; }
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
  document.querySelector("[data-palette-open]").addEventListener("click", openPalette);

  // ---------- + Idea: the head's box and the to-do list's form
  const idea = document.querySelector("[data-idea]");
  async function addIdea(form) {
    const text = form.elements.text.value.trim();
    if (!text) return;
    if (await post("/api/stories", { text })) location.reload();
  }
  document.querySelector("[data-idea-open]").addEventListener("click", () => { idea.showModal(); idea.querySelector("textarea").focus(); });
  document.querySelector("[data-idea-cancel]").addEventListener("click", () => idea.close());
  for (const form of document.querySelectorAll("[data-idea-dialog], [data-idea-form]")) {
    form.addEventListener("submit", (event) => { event.preventDefault(); addIdea(form); });
    form.addEventListener("keydown", (event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); addIdea(form); } });
  }

  // ---------- The story panel's Move
  for (const form of document.querySelectorAll("[data-stage-form]")) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (await post(`/api/stories/${form.dataset.stageForm}/stage`, { stage: form.elements.stage.value })) location.reload();
    });
  }

  // ---------- Keys: Ctrl K or / the palette, N a new idea
  document.addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openPalette(); }
    else if (!typing && event.key === "/") { event.preventDefault(); openPalette(); }
    else if (!typing && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "n") { event.preventDefault(); idea.showModal(); idea.querySelector("textarea").focus(); }
  });

  // ---------- Live: drawn again when a store changed, never while a box is open or you type
  let version = null;
  async function poll() {
    try {
      const answer = await (await fetch("/api/version", { cache: "no-store" })).json();
      live.textContent = "live";
      live.dataset.state = "on";
      const busy = document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
      if (version && answer.version !== version && !busy) location.reload();
      if (!busy) version = answer.version;
    } catch {
      live.textContent = "offline";
      live.dataset.state = "off";
    }
  }
  poll();
  setInterval(poll, 3000);
})();
