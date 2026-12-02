// The story panel's actions (docs/specs/dashboard-part4.md, routes in dashboard-part4-routes.md): tick and add a step,
// the Answer box, the note, Copy link, a hand-off card's Copy and Start, Undo last move. Every POST carries the start
// token and `expect` = the aside's data-updated; each 200 sets data-updated on the aside and the story's card, so the
// next action holds while a busy panel is not redrawn. An Undo is held in its toast only. Edit and pictures:
// panel-edit.js. Tests: test/dashboard-part4-client.test.js.
(function () {
  const kit = window.trickster ||= {};
  const panelOf = (el) => el?.closest?.("[data-story-panel]") || null;
  const typing = (el) => Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || "") || el.isContentEditable));

  async function post(url, body) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": document.body.dataset.token }, body: JSON.stringify(body) });
    const answer = await res.json();
    if (!res.ok) throw Object.assign(new Error(answer.error || "Not sent"), { status: res.status, code: answer.code });
    return answer;
  }
  function mark(id, at) {
    if (!at) return;
    for (const el of [document.querySelector(`[data-story-panel="${id}"]`), document.querySelector(`.story-card[data-story="${id}"]`)]) if (el) el.dataset.updated = at;
  }
  /** One POST for the panel's story; expect: the given one (an Undo) or the aside's */
  async function send(aside, verb, body, expect = aside.dataset.updated) {
    const id = aside.dataset.storyPanel;
    const answer = await post(`/api/stories/${id}/${verb}`, { ...body, expect });
    mark(id, answer.updatedAt);
    return answer;
  }
  /** The toast of an action with its Undo: the inverse posted with the answer's updatedAt; an Undo has no Undo */
  function undoable(aside, text, verb, inverse, answer) {
    const id = aside.dataset.storyPanel;
    kit.toast(text, { label: "Undo", run: async () => {
      try { await send(aside, verb, inverse, answer.updatedAt); kit.toast(`Undone on #${id}`); kit.refresh?.(); }
      catch (error) { kit.toast(error.status === 404 ? `#${id} is gone` : error.code === "changed" ? `Not undone: #${id} changed since` : error.message); }
    } });
  }
  const failed = (error) => kit.toast(error.message);
  const stageName = (aside, stage) => aside.querySelector(`[data-stage-form] option[value="${stage}"]`)?.textContent || stage;

  async function tick(box) {
    const aside = panelOf(box), row = box.closest("[data-step]");
    const n = Number(row.dataset.step), done = box.checked;
    try {
      const answer = await send(aside, `steps/${n}`, { done });
      undoable(aside, done ? `Step ${n} done` : `Step ${n} open again`, `steps/${n}`, { done: !done }, answer);
      kit.refresh?.();
    } catch (error) { box.checked = !done; failed(error); }
  }
  async function addStep(form) {
    const aside = panelOf(form), field = form.querySelector('[name="text"]');
    const text = field.value.trim();
    if (!text) return;
    try {
      const answer = await send(aside, "steps", { text, type: form.querySelector('[name="type"]').value, serves: Number(form.querySelector('[name="serves"]').value) });
      field.value = "";
      kit.toast(`Added step ${answer.step} to #${aside.dataset.storyPanel}`);
      kit.refresh?.();
    } catch (error) { failed(error); }
  }
  async function answerNeeds(box) {
    const aside = panelOf(box), field = box.querySelector("textarea");
    const text = field.value.trim();
    if (!text) return;
    try {
      await send(aside, "answer", { text });
      field.value = "";
      kit.toast(`Answered #${aside.dataset.storyPanel}`);
      kit.refresh?.();
    } catch (error) { kit.toast(error.code === "changed" ? `Not sent: #${aside.dataset.storyPanel} changed since` : error.message); }
  }
  async function note(aside, body) {
    const id = aside.dataset.storyPanel;
    try {
      const answer = await send(aside, "note", body);
      undoable(aside, body.clear ? `#${id}: note cleared` : `#${id}: your note saved`, "note", answer.was === null ? { clear: true } : { text: answer.was }, answer);
      kit.refresh?.();
    } catch (error) { failed(error); }
  }
  async function undoMove(button) {
    const aside = panelOf(button), id = aside.dataset.storyPanel, stage = button.dataset.stageUndo;
    try {
      // `story undo` (#376): a forced fact; an undone move has no Undo
      await send(aside, "undo", {});
      kit.toast(`#${id} moved back to ${stageName(aside, stage)}`);
      kit.refresh?.();
    } catch (error) { failed(error); }
  }
  async function copy(text, message) {
    try { await navigator.clipboard.writeText(text); kit.toast(message); } catch { kit.toast("Copy failed: the browser refused the clipboard"); }
  }

  document.addEventListener("change", (event) => { if (event.target.matches?.("[data-step-tick]") && panelOf(event.target)) tick(event.target); });
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!panelOf(form)) return;
    if (form.closest("[data-steps]")) { event.preventDefault(); addStep(form); }
    else if (form.closest("[data-note]")) { event.preventDefault(); note(panelOf(form), { text: form.querySelector('[name="text"]').value }); }
  });
  document.addEventListener("click", (event) => {
    const target = event.target, aside = panelOf(target);
    if (!aside || !target.closest) return;
    const hit = (selector) => target.closest(selector);
    if (hit("[data-asking] button")) { event.preventDefault(); answerNeeds(hit("[data-asking]")); }
    else if (hit("[data-copy-link]")) copy(`${location.origin}/story/${aside.dataset.storyPanel}`, "Link copied");
    else if (hit("[data-card-copy]")) copy(hit("[data-handoff]").querySelector("pre")?.textContent || "", "Card copied");
    else if (hit("[data-card-start]")) {
      const command = `trickster codex run ${hit("[data-handoff]").dataset.handoff || aside.dataset.storyPanel}`;
      copy(command, `Copied: ${command}. Run it in a terminal`);
    } else if (hit("[data-stage-undo]")) undoMove(hit("[data-stage-undo]"));
    else if (hit("[data-note-clear]")) note(aside, { clear: true });
    else if (hit("[data-note-edit]")) { const form = aside.querySelector("[data-note] form"); if (form) { form.hidden = false; form.querySelector("textarea")?.focus(); } }
  });
  document.addEventListener("keydown", (event) => {
    const box = event.target.closest?.("[data-asking]");
    if (box && panelOf(box) && event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); answerNeeds(box); }
  });

  kit.panel = { post, send, mark, undoable, typing, panelOf };
})();
