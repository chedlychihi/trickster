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
  // A main story's Sub-stories (#222): Add posts { title } to the subs route; Link existing puts a picked story under
  // the main story through the Edit POST, with its Undo. Each form's Esc stops at its field (it never closes the panel).
  const subForm = (section, name) => section.querySelector(`[data-sub-form="${name}"]`);
  function closeBox(input) {
    const form = input.closest("form");
    if (form.dataset.subForm === "link") input.closest("[data-subs]")?.querySelector("[data-link-list]")?.setAttribute("hidden", "");
    input.value = "";
    form.hidden = true;
  }
  async function addSub(aside, input) {
    const title = input.value.trim();
    if (!title) return;
    try {
      const answer = await kit.panel.post(`/api/stories/${aside.dataset.storyPanel}/subs`, { title });
      closeBox(input);
      kit.toast(answer.warning || `Added #${answer.id}`);
      kit.refresh?.();
    } catch (error) { kit.toast(error.message); }
  }
  const matching = (section, words) => [...section.querySelectorAll("[data-link-pick]")].filter((row) => {
    const text = row.textContent.toLowerCase();
    return words.every((word) => text.includes(word) || `#${row.dataset.linkPick}`.startsWith(`#${word.replace(/^#/, "")}`));
  });
  function filterPicks(section, input) {
    const hits = matching(section, input.value.toLowerCase().split(/\s+/).filter(Boolean)).slice(0, 8);
    for (const row of section.querySelectorAll("[data-link-pick]")) row.toggleAttribute("hidden", !hits.includes(row));
    return hits;
  }
  async function linkSub(aside, row) {
    const id = row.dataset.linkPick, story = { dataset: { storyPanel: id, updated: row.dataset.updated } };
    const input = row.closest("[data-subs]").querySelector("[data-link-filter]");
    try {
      const answer = await send(story, "edit", { fields: { parent: Number(aside.dataset.storyPanel) } });
      undoable(story, `#${id} saved`, "edit", { fields: answer.before }, answer);
      closeBox(input); // the typed filter would hold the live swap
      kit.refresh?.();
    } catch (error) { kit.toast(error.code === "changed" ? `Not linked: #${id} changed since` : error.message); }
  }
  const wired = new WeakSet();
  function openSubs(target) {
    const section = target.closest("[data-subs]"), name = target.closest("[data-sub-add]") ? "add" : "link";
    const other = subForm(section, name === "add" ? "link" : "add");
    closeBox(other.querySelector("input"));
    const form = subForm(section, name), input = form.querySelector("input");
    form.hidden = false;
    input.value = "";
    input.focus();
    if (!wired.has(input)) {
      wired.add(input);
      input.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeBox(input); } });
      if (name === "link") input.addEventListener("input", () => filterPicks(section, input));
    }
    if (name === "link") { section.querySelector("[data-link-list]")?.removeAttribute("hidden"); filterPicks(section, input); }
  }
  function sendSub(aside, form) {
    const section = form.closest("[data-subs]"), input = form.querySelector("input");
    if (form.dataset.subForm === "add") { addSub(aside, input); return; }
    const first = filterPicks(section, input)[0];
    if (first) linkSub(aside, first);
  }

  // The picture dialog (#406 part 10): the story's pictures, one at a time, Previous and Next
  let shots = [], shown = 0, story = "";
  function showPicture(dialog, index) {
    shown = (index + shots.length) % shots.length;
    const shot = shots[shown], label = shot.dataset.label || "";
    const image = dialog.querySelector("img");
    image?.setAttribute("src", shot.dataset.pictureOpen);
    image?.setAttribute("alt", label);
    const title = dialog.querySelector("[data-picture-title]");
    if (title) title.textContent = `#${story} · picture ${shown + 1} of ${shots.length}`;
    const hint = dialog.querySelector('[data-slot="hint"]');
    if (hint) hint.textContent = [label, "Esc closes"].filter(Boolean).join(" · ");
    for (const step of dialog.querySelectorAll("[data-picture-prev], [data-picture-next]")) step.hidden = shots.length < 2;
  }
  kit.editOpen = open;
  const pastedFile = (data) => [...(data?.files || [])][0] || [...(data?.items || [])].find((item) => item.kind === "file")?.getAsFile() || null;

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!target.closest) return;
    const aside = panelOf(target);
    if (target.closest("[data-story-edit]")) { event.preventDefault(); open(aside); }
    else if (target.closest("[data-done-when-add]")) { event.preventDefault(); open(aside, "doneWhen"); }
    else if (target.closest("[data-edit-cancel]")) { event.preventDefault(); target.closest("dialog")?.close(); }
    else if (target.closest("[data-sub-add], [data-sub-link]")) { event.preventDefault(); openSubs(target); }
    else if (target.closest("[data-link-pick]")) { event.preventDefault(); linkSub(aside, target.closest("[data-link-pick]")); }
    else if (target.closest("[data-subs] [data-inline-cancel]")) target.closest("[data-subs]").querySelector("[data-link-list]")?.setAttribute("hidden", "");
    else if (target.closest("[data-picture-prev], [data-picture-next]")) showPicture(target.closest("dialog"), shown + (target.closest("[data-picture-next]") ? 1 : -1));
    else if (target.closest("[data-picture-open]")) {
      const opener = target.closest("[data-picture-open]"), dialog = document.querySelector("dialog[data-picture-dialog]");
      if (!dialog) return;
      shots = [...(opener.closest("[data-pictures]")?.querySelectorAll("[data-picture-open]") || [opener])];
      story = aside?.dataset.storyPanel || opener.closest("[data-story]")?.dataset.story || "";
      showPicture(dialog, shots.indexOf(opener));
      dialog.showModal();
    }
  });
  document.addEventListener("submit", (event) => {
    const sub = event.target.closest?.("[data-sub-form]");
    if (sub) { event.preventDefault(); sendSub(panelOf(sub), sub); return; }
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
