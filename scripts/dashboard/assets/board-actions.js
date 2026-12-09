// Delegated handlers survive live swaps. Typed values remain in place after a refusal.
(function () {
  const kit = window.trickster ||= {};
  async function post(url, body) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": document.body.dataset.token }, body: JSON.stringify(body) });
    const answer = await res.json();
    if (!res.ok) throw Object.assign(new Error(answer.error || "Not sent"), { code: answer.code });
    return answer;
  }
  document.addEventListener("click", async (event) => {
    const target = event.target;
    const copy = target.closest("[data-copy-id]");
    if (copy) {
      event.preventDefault(); // the button sits in the card's link
      const card = copy.closest("a.story-card");
      const text = `#${card.dataset.story} (${card.querySelector(".card-title").getAttribute("title")})`;
      try { await navigator.clipboard.writeText(text); kit.toast(`Copied ${text}`); }
      catch { kit.toast(`Not copied, copy it by hand: ${text}`); }
      return;
    }
    if (target.closest("[data-agents]")) document.querySelector("[data-agents-dialog]")?.showModal();
    if (target.closest("[data-inline-cancel]")) { const form = target.closest("form"); form.reset?.(); form.hidden = true; } // cancelled text holds no live swap
    if (target.closest("[data-answer]")) {
      const form = target.closest("[data-need]").querySelector("[data-answer-form]");
      form.hidden = false; form.querySelector("textarea").focus();
    }
    const triage = target.closest("[data-triage]");
    if (triage) {
      for (const form of document.querySelectorAll("[data-triage-form]")) form.hidden = true;
      const form = triage.closest("[data-inbox-item]").querySelector(`[data-exit="${triage.dataset.triage}"]`);
      form.hidden = false; form.querySelector("input, select")?.focus();
    }
    const verdict = target.closest("[data-look][data-story-id]"); // section and menu carry data-look too
    if (verdict) {
      event.preventDefault(); // the button sits in the card's link
      const id = verdict.dataset.storyId, body = { verdict: verdict.dataset.look };
      if (body.verdict === "changes") { body.text = window.prompt?.(`What needs to change on #${id}?`) || ""; if (!body.text.trim()) return; }
      verdict.disabled = true;
      try { await post(`/api/story/${id}/look`, body); kit.toast(body.verdict === "ok" ? `#${id}: Look OK` : `#${id}: needs changes, noted`); kit.refresh?.(); }
      catch (error) { kit.toast(error.message); verdict.disabled = false; }
    }
    const used = target.closest("[data-mark-used]");
    if (used) {
      used.disabled = true;
      try { await post(`/api/story/${used.dataset.storyId}/first-use`, {}); kit.toast(`#${used.dataset.storyId} marked used`); kit.refresh?.(); }
      catch (error) { kit.toast(error.message); used.disabled = false; }
    }
    const row = target.closest("[data-check-running]");
    if (row && target.closest("[data-stop]")) row.querySelector("[data-stop-box]").hidden = false;
    if (row && target.closest("[data-stop-cancel]")) row.querySelector("[data-stop-box]").hidden = true;
    const send = target.closest("[data-stop-send]");
    if (row && send) {
      send.disabled = true;
      try {
        const answer = await post(`/api/checks/${row.dataset.checkRunning}/stop`, {});
        kit.toast(answer.gone ? `Stopped ${row.dataset.name}: its process was already gone` : `Stopping ${row.dataset.name}`);
        row.dataset.state = "stopping";
        row.querySelector("[data-stop-box]").hidden = true;
        row.querySelector("[data-stop]").disabled = true;
        row.querySelector("[data-stop]").textContent = "Stopping…";
        row.querySelector('a[href^="/runs/"]').setAttribute("aria-disabled", "true");
        kit.refresh?.();
      } catch (error) { kit.toast(error.message); send.disabled = false; }
    }
  });
  document.addEventListener("keydown", (event) => {
    // every inline form with a field (a confirm has none); the panel's Answer box sends itself (panel.js)
    const form = event.target.closest?.('[data-answer-form], [data-ui="form"]');
    if (form && event.key === "Enter" && (event.ctrlKey || event.metaKey) && !form.closest("[data-asking]") && form.querySelector("input, textarea, select")) { event.preventDefault(); form.requestSubmit(); }
  });
  document.addEventListener("input", (event) => {
    const field = event.target, form = field.closest("[data-triage-form]");
    const other = { main: "story", story: "main", until: "on", on: "until" }[field.name];
    if (form && other && field.value) form.elements[other].value = "";
  });
  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-answer-form], [data-triage-form]");
    if (!form) return;
    event.preventDefault();
    if (form.dataset.sending) return;
    form.dataset.sending = "1";
    const answerId = form.dataset.answerForm, id = answerId || form.dataset.triageForm;
    const values = Object.fromEntries(new FormData(form));
    const body = answerId ? { text: values.text, expect: form.dataset.expect } : { exit: form.dataset.exit, expect: form.dataset.expect };
    if (!answerId) for (const [key, value] of Object.entries(values)) if (value !== "") body[key] = ["main", "story", "to", "on"].includes(key) ? Number(value) : value;
    try {
      await post(answerId ? `/api/stories/${id}/answer` : `/api/inbox/${id}/triage`, body);
      let message = `Answered #${id}`;
      if (!answerId) {
        const texts = { accept: body.main ? `#${id} accepted under #${body.main}` : `#${id} added as a step on #${body.story}`,
          duplicate: `#${id} merged into #${body.to}`, decline: `#${id} declined`, snooze: body.until ? `#${id} snoozed until ${body.until}` : `#${id} snoozed until #${body.on} changes` };
        message = texts[body.exit];
      }
      if (form.contains(document.activeElement)) document.activeElement.blur(); // a focused field, even hidden, holds the live swap
      form.reset(); form.hidden = true; kit.toast(message); kit.refresh?.();
    } catch (error) { kit.toast(error.code === "changed" ? `${answerId ? "Not sent" : "Not done"}: #${id} changed since` : error.message); }
    finally { delete form.dataset.sending; }
  });
})();
