// To-do still shares the card layout. Its signals keep their pre-#406 bytes until #405 adopts components there.
const { esc, checkOf, githubPrUrl } = require("./html");
const { stageGlyph } = require("./stages");
const { STATUSES } = require("./ui/dot");
const { minutes } = require("./run-rows");

function listCardSignals(item, { state, repo }) {
  const check = checkOf(item, state), pr = item.link?.pr;
  const lanes = check ? `<span class="check-dots">${check.lanes.map((lane) => {
    const mark = ["green", "red", "running", "waiting", "stopped", "skipped"].includes(lane.status) ? STATUSES[lane.status] : STATUSES.faint;
    return `<span class="lane-dot ${esc(lane.status)}" title="${esc(lane.name)}" style="${mark.filled ? "background" : "color"}:var(--${mark.colour})">${mark.glyph}</span>`;
  }).join("")} <span class="muted">${minutes(check.seconds)}</span></span>` : "";
  const ci = state.prs?.find((one) => String(one.number) === String(pr))?.ci;
  const colour = { success: "green", failure: "red", pending: "amber" }[ci] || "faint";
  const url = githubPrUrl(repo, pr);
  const pull = pr && (!Array.isArray(state.prs) || state.prs.some((one) => String(one.number) === String(pr)))
    ? `<span class="pr-pill"><i class="pr-dot" style="background:var(--${colour})"${state.prs ? "" : ' title="CI state unknown"'}></i>${url ? `<object><a href="${esc(url)}">PR #${esc(pr)}</a></object>` : `PR #${esc(pr)}`}</span>` : "";
  return {
    check: lanes + pull,
    id: `<span class="id-pill" style="color:var(--stage-${esc(item.stage)}-ink);background:var(--stage-${esc(item.stage)}-soft)">${stageGlyph(item.stage)} #${item.id}</span>`,
    changed: '<span class="changed-dot" title="Changed since you last looked" hidden></span>',
  };
}

module.exports = { listCardSignals };
