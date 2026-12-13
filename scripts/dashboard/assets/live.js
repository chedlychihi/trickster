// Server-drawn parts, deferred while somebody is editing. EventSource owns reconnection.
(function () {
  const kit = window.trickster ||= {};
  const hint = document.querySelector("[data-refresh]");
  const words = document.querySelector("[data-live]");
  const connection = document.querySelector('.connection [data-ui="dot"]');
  const host = document.querySelector("#toast-host");
  let toastTimer;
  kit.toast = (text, { label, run } = {}) => {
    clearTimeout(toastTimer);
    host.replaceChildren();
    const toast = document.createElement("div");
    toast.className = "toast";
    const message = document.createElement("span");
    message.textContent = text;
    toast.append(message);
    if (label && typeof run === "function") {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.onclick = () => {
        clearTimeout(toastTimer);
        host.replaceChildren();
        button.onclick = null;
        try { Promise.resolve(run()).catch((error) => kit.toast(error.message)); }
        catch (error) { kit.toast(error.message); }
      };
      toast.append(button);
    }
    host.append(toast);
    toastTimer = setTimeout(() => host.replaceChildren(), label && typeof run === "function" ? 8000 : 6000);
  };

  // Running times and ages (data-since) are counted here, so they stay right while the server idles
  function countSince() {
    for (const node of document.querySelectorAll("[data-since]")) {
      const { since, as } = node.dataset;
      const ms = Date.now() - Date.parse(since);
      if (!Number.isFinite(ms)) continue;
      const min = Math.max(0, Math.floor(ms / 60000));
      node.textContent = as === "ago" ? (min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ago` : `${Math.floor(min / 1440)} d ago`)
        : `${as === "floor" ? min : Math.max(0, Math.round(ms / 60000))} min`;
    }
  }
  kit.countSince = countSince;
  countSince();
  setInterval(countSince, 15000);

  let version = document.body.dataset.version;
  let reloading = false, working = false;
  const pending = new Set();
  const allNodes = () => [...document.querySelectorAll("[data-part]")];
  const idOf = (node) => node.dataset.part === "main" ? `main?path=${location.pathname}` : node.dataset.part;
  const nodeOf = (id) => allNodes().find((node) => idOf(node) === id);
  const all = () => allNodes().map(idOf);
  const typing = (node) => /^(INPUT|TEXTAREA|SELECT)$/.test(node?.tagName || "");
  function dirty(control) {
    if (control.tagName === "SELECT" && control.options) {
      const options = [...control.options];
      if (control.multiple) return options.some((option) => option.selected !== option.defaultSelected);
      const initial = options.filter((option) => option.defaultSelected).at(-1) || options.find((option) => !option.disabled && !option.parentElement?.disabled);
      return control.value !== (initial?.value ?? "");
    }
    if (["checkbox", "radio"].includes(control.type)) return control.checked !== control.defaultChecked;
    return control.value !== control.defaultValue;
  }
  const busy = () => document.querySelector("dialog[open]") || typing(document.activeElement)
    || [...document.querySelectorAll("main input, main textarea, main select, [data-ui=form] input, [data-ui=form] textarea, [data-ui=form] select")].some(dirty); // the panel sits outside main
  const showHint = () => { hint.hidden = !pending.size; };
  function partUrl(id) {
    const search = location.search || "";
    if (id.startsWith("main?path=")) return `/api/part/main?path=${encodeURIComponent(id.slice(10))}${search ? `&${search.slice(1)}` : ""}`;
    return `/api/part/${encodeURIComponent(id)}${search}`;
  }

  // A part drawn empty (data-lazy: the Done cards) is fetched when opened and left out of live refreshes until then
  const lazyNode = (id) => Boolean(nodeOf(id)?.dataset?.lazy); // the part's own element carries it
  kit.loadPart = async (id) => {
    if (!lazyNode(id)) return;
    try {
      const res = await fetch(partUrl(id), { cache: "no-store" });
      if (!res.ok || !lazyNode(id)) return;
      nodeOf(id).outerHTML = await res.text();
      countSince();
      kit.boardSwapped?.(id);
    } catch { /* The next open tries again. */ }
  };
  document.addEventListener("click", (event) => { const one = event.target.closest?.("[data-lazy-load]"); if (one) kit.loadPart(one.dataset.lazyLoad); });

  async function flush(force = false) {
    if (working || !pending.size) return;
    if (!force && busy()) { showHint(); return; }
    working = true;
    const ids = [...pending];
    for (const id of ids) pending.delete(id);
    try {
      const results = await Promise.all(ids.map(async (id) => {
        try {
          const res = await fetch(partUrl(id), { cache: "no-store" });
          return { id, status: res.status, html: res.ok ? await res.text() : null };
        } catch { return { id, status: 0, html: null }; }
      }));
      // Focus may have entered a control while the request was in flight.
      if (!force && busy()) { ids.forEach((id) => pending.add(id)); return; }
      const panel = document.querySelector("[data-story-panel]");
      const scroll = panel?.scrollTop;
      for (const { id, status, html } of results) {
        const node = nodeOf(id);
        if (!node) continue;
        if (status === 404) node.remove();
        else if (html !== null) {
          node.outerHTML = html;
          if (id === "head" && (location.pathname === "/" || location.pathname.startsWith("/story/"))) {
            const n = Number(nodeOf("head")?.dataset.needsN || 0);
            document.title = `${n ? `(${n}) ` : ""}Board · trickster`;
          }
          kit.boardSwapped?.(id);
          if (id === "nav-counts") {
            const path = location.pathname.startsWith("/story/") ? "/" : `/${location.pathname.split("/")[1]}`;
            for (const link of document.querySelectorAll(".side .nav")) link.classList.toggle("on", link.getAttribute("href") === (location.pathname.startsWith("/x/") ? location.pathname : path));
          }
        }
      }
      countSince(); // a swapped part carries the label of its draw time
      const nextPanel = document.querySelector("[data-story-panel]");
      if (nextPanel && scroll !== undefined) nextPanel.scrollTop = scroll;
    } finally {
      working = false;
      showHint();
    }
    if (pending.size) flush();
  }
  function queue(ids) {
    for (const id of ids) if (nodeOf(id) && !lazyNode(id)) pending.add(id);
    flush();
  }
  kit.refresh = () => queue(all());
  hint.addEventListener("click", () => flush(true));
  document.addEventListener("close", () => flush(), true);
  document.addEventListener("focusout", () => {
    flush();
    // In browsers focusout precedes the next element receiving focus.
    setTimeout(() => flush(), 0);
  });

  let connected = false, opened = false, refreshedOnOpen = false, lostTimer, fallbackTimer, ageTimer;
  let lastAt = Date.now(), goneSince = null; // the state's age (rows.js stateAge): the last message, and since when the connection is gone
  const heard = () => { lastAt = Date.now(); };
  // "as of HH:MM" beside the lost words once the connection is gone for over 15 s; it goes by itself when the stream is back
  const showAge = () => {
    const age = window.tricksterRows?.stateAge({ lastAt, goneSince, now: Date.now() });
    if (age && !connected) words.textContent = `Connection lost: reconnecting · ${age}`;
  };
  // The connection speaks only when the stream stays lost: a reload or a restarting server is back within 5 s
  function offline() {
    connected = false;
    goneSince ??= Date.now();
    ageTimer ??= setInterval(showAge, 5000);
    words.dataset.state = "off";
    if (!lostTimer) lostTimer = setTimeout(() => { words.textContent = "Connection lost: reconnecting"; if (connection) connection.dataset.status = "red"; }, 5000);
    if (!fallbackTimer) fallbackTimer = setTimeout(fallback, 30000);
  }
  async function fallback() {
    fallbackTimer = null;
    if (connected) return;
    try {
      const res = await fetch("/api/version", { cache: "no-store" });
      if (res.ok) {
        const answer = await res.json();
        if (connected) return; // Reconnection already refreshed every part while this request was in flight.
        if (answer.version !== version) { version = answer.version; queue(all()); }
      }
    } catch { /* Keep the existing page while the server is unavailable. */ }
    if (!connected) fallbackTimer = setTimeout(fallback, 30000);
  }
  offline();
  if (typeof EventSource === "undefined") return;
  const stream = new EventSource("/api/events");
  stream.addEventListener("open", () => {
    const reconnect = opened;
    refreshedOnOpen = reconnect;
    opened = connected = true;
    clearTimeout(lostTimer); lostTimer = null;
    clearInterval(ageTimer); ageTimer = null; goneSince = null; heard();
    clearTimeout(fallbackTimer); fallbackTimer = null;
    words.dataset.state = "on";
    if (connection) connection.dataset.status = "faint";
    words.textContent = "";
    if (reconnect) queue(all());
  });
  stream.addEventListener("error", offline);
  for (const name of ["hello", "changed", "rows"]) stream.addEventListener(name, heard);
  stream.addEventListener("hello", (event) => {
    const answer = JSON.parse(event.data);
    if (answer.boot !== document.body.dataset.boot && !reloading) { reloading = true; location.reload(); return; }
    if (answer.version !== version && !refreshedOnOpen) queue(all());
    refreshedOnOpen = false;
    version = answer.version;
  });
  stream.addEventListener("changed", (event) => {
    const answer = JSON.parse(event.data);
    version = answer.version;
    queue(answer.parts);
  });
})();
