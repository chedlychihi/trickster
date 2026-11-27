// The story panel's Edit dialog and pictures (docs/specs/dashboard-part4.md "Edit dialog", "Pictures"): `e` or Edit
// opens it; Save (Ctrl Enter) sends only the changed fields (Done-when lines trimmed, blanks dropped) and its toast's
// Undo sends `before`; a refusal keeps the dialog open with the text under the field it names. A pasted or chosen
// picture is sent as base64. Uses panel.js's helpers (kit.panel). Tests: test/dashboard-part4-client.test.js.
(function () {
  const kit = window.trickster ||= {};
  const { send, undoable, typing, panelOf } = kit.panel;
  const KEYS = ["title", "details", "doneWhen", "needs", "kind", "size", "milestone", "parent", "pr", "branch"];
  const NAMED = { title: /title/i, details: /details/i, doneWhen: /done when/i, needs: /needs/i, kind: /kind/i, size: /size/i, milestone: /milestone/i,
    parent: /main story|\d+\/\d+ open/i, pr: /\bpr\b/i, branch: /branch/i };
  const lines = (text) => String(text).split("\n").map((line) => line.trim()).filter(Boolean);
  // a select's drawn value is its data-value (a select has no defaultValue)
  const drawn = (el) => el.dataset.value ?? el.defaultValue ?? "";
  const value = (key, text) => (key === "doneWhen" ? lines(text) : ["pr", "parent"].includes(key) ? (text === "" || text === "none" ? null : Number(text)) : text);

  function open(aside, focus = "title") {
    const dialog = aside?.querySelector("dialog[data-edit]");
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector(`[name="${focus}"]`)?.focus();
  }
  /** Only the changed fields, in the Edit's encoding */
  function changed(dialog) {
    const fields = {};
    for (const key of KEYS) {
      const el = dialog.querySelector(`[name="${key}"]`);
      if (!el || el.disabled) continue;
      const now = value(key, el.value), was = value(key, drawn(el));
      if (JSON.stringify(now) !== JSON.stringify(was)) fields[key] = now;
    }
    return fields;
  }
  function showError(dialog, message) {
    for (const old of dialog.querySelectorAll("[data-edit-error]")) old.remove();
    const key = KEYS.find((one) => NAMED[one].test(message));
    const note = document.createElement("p");
    note.className = "field-error";
    note.setAttribute("data-edit-error", "");
    note.textContent = message;
    const label = key && dialog.querySelector(`[name="${key}"]`)?.closest("label");
    if (label) label.append(note); else (dialog.querySelector("[data-edit-buttons]") || dialog.querySelector("form") || dialog).before(note);
  }
  async function save(dialog) {
    const aside = panelOf(dialog), id = aside.dataset.storyPanel;
    const fields = changed(dialog);
    if (!Object.keys(fields).length) { dialog.close(); return; }
    try {
      const answer = await send(aside, "edit", { fields });
      dialog.close();
      undoable(aside, `#${id} saved`, "edit", { fields: answer.before }, answer);
      kit.refresh?.();
    } catch (error) { showError(dialog, error.code === "changed" ? `#${id} changed since you opened it: refresh, then edit again` : error.message); }
  }

  async function addPicture(aside, file) {
    if (!file || !/^image\//.test(file.type || "")) return;
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
        reader.onerror = () => reject(new Error("The picture could not be read"));
        reader.readAsDataURL(file);
      });
      await send(aside, "pictures", { type: file.type, data });
      kit.toast(`Picture added to #${aside.dataset.storyPanel}`);
      kit.refresh?.();
    } catch (error) { kit.toast(error.message); }
  }
  const pastedFile = (data) => [...(data?.files || [])][0] || [...(data?.items || [])].find((item) => item.kind === "file")?.getAsFile() || null;

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!target.closest) return;
    const aside = panelOf(target);
    if (target.closest("[data-story-edit]")) { event.preventDefault(); open(aside); }
    else if (target.closest("[data-done-when-add]")) { event.preventDefault(); open(aside, "doneWhen"); }
    else if (target.closest("[data-edit-cancel]")) { event.preventDefault(); target.closest("dialog")?.close(); }
    else if (target.closest("[data-picture-open]")) {
      const button = target.closest("[data-picture-open]"), dialog = document.querySelector("dialog[data-picture-dialog]");
      if (!dialog) return;
      dialog.querySelector("img")?.setAttribute("src", button.dataset.pictureOpen);
      const title = dialog.querySelector("[data-picture-title]");
      if (title) title.textContent = button.dataset.label || "";
      dialog.showModal();
    }
  });
  document.addEventListener("submit", (event) => {
    const dialog = event.target.closest?.("dialog[data-edit]");
    if (dialog) { event.preventDefault(); save(dialog); }
  });
  document.addEventListener("keydown", (event) => {
    const dialog = event.target.closest?.("dialog[data-edit]");
    if (dialog && event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); save(dialog); return; }
    if (event.key !== "e" || event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || typing(document.activeElement)) return;
    if (document.querySelector("dialog[open]")) return;
    const aside = document.querySelector("[data-story-panel]");
    if (aside) { event.preventDefault(); open(aside); }
  });
  document.addEventListener("change", (event) => {
    if (event.target.matches?.("[data-picture-input]")) { addPicture(panelOf(event.target), event.target.files?.[0]); event.target.value = ""; }
  });
  document.addEventListener("paste", (event) => {
    const aside = panelOf(event.target);
    const file = aside && pastedFile(event.clipboardData);
    if (file) { event.preventDefault(); addPicture(aside, file); }
  });
})();
