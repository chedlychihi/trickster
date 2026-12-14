// Delegated report clicks survive Board part swaps. The reader lives under body, outside every swapped part.
(function () {
  let request = 0, opener = null;
  const pane = () => document.querySelector("[data-report-pane]");
  function element(tag, data, text) {
    const node = document.createElement(tag);
    node.setAttribute(data, "");
    if (text) node.textContent = text;
    return node;
  }
  function reader() {
    if (pane()) return pane();
    const aside = element("aside", "data-report-pane");
    aside.setAttribute("role", "dialog");
    aside.setAttribute("aria-label", "Report reader");
    const header = document.createElement("header");
    const title = element("strong", "data-report-title");
    const close = element("button", "data-report-close", "Close ×");
    close.type = "button";
    header.append(title, close);
    aside.append(header, element("p", "data-report-meta"), element("div", "data-report-body"));
    document.body.append(aside);
    return aside;
  }
  function close() {
    request++;
    if (pane()) pane().hidden = true;
    for (const row of document.querySelectorAll("[data-report-open]")) row.removeAttribute("aria-pressed");
    if (opener?.isConnected) opener.focus();
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && pane() && !pane().hidden) { event.preventDefault(); event.stopPropagation(); close(); }
  }, true);
  document.addEventListener("click", async (event) => {
    if (event.target.closest?.("[data-report-close]")) { close(); return; }
    const row = event.target.closest?.("button[data-report-open]");
    if (!row) return;
    event.preventDefault();
    opener = row;
    const id = ++request, aside = reader(), body = aside.querySelector("[data-report-body]");
    aside.hidden = false;
    aside.removeAttribute("hidden");
    const title = aside.querySelector("[data-report-title]"), meta = aside.querySelector("[data-report-meta]");
    title.textContent = row.dataset.reportName;
    if (meta) meta.textContent = row.dataset.reportGroup;
    body.textContent = "Loading report…";
    body.setAttribute("aria-busy", "true");
    for (const one of document.querySelectorAll("[data-report-open]")) one.setAttribute("aria-pressed", String(one === row));
    aside.querySelector("[data-report-close]").focus();
    try {
      const response = await fetch(`/api/reports/${encodeURIComponent(row.dataset.reportGroup)}/${encodeURIComponent(row.dataset.reportName)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not read report");
      const report = await response.json();
      if (id !== request) return;
      title.textContent = report.name;
      if (meta) meta.textContent = `${row.dataset.reportGroup} · ${new Date(report.at).toLocaleString("en-GB")}${report.size == null ? "" : ` · ${Math.ceil(report.size / 1024)} KB`}`;
      body.innerHTML = report.html; // only the server's escaped Markdown renderer supplies HTML
      if (report.truncated) body.append(element("p", "data-report-truncated", "Showing the first 200 KB. This report was truncated."));
    } catch {
      if (id === request) body.textContent = "Could not read this report. It may no longer be available.";
    } finally { if (id === request) body.removeAttribute("aria-busy"); }
  });
})();
