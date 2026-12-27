// The page tools of the story window and Checks page tests (docs/specs/story-window-checks.md, #1186), over board-sections-sample.js.
// A window is the address /new?story=<id>; `key: false` is a browser that can only look.
//   THE HOOKS the tests read (the spec names none: the builder gives the page these):
//   head      [data-win-title]; [data-win-stages] > [data-stage-step="<column id>"], the current one aria-current="step"
//   waits     [data-win-wait="question|blocker|round-cap|look|codex|merge|proposal|queued|check|lines|hold|start|ended"], at most one in
//             a window; the board's controls ([data-answer-text], [data-control="answer"]), a command in [data-command], a proposal
//             in [data-proposal]; the check is a link to /checks?run=<id>, /runs/<id> or https://github.com/
//   tabs      [data-tab="story|docs|history"]
//   story     [data-win-details] (formatted: table, th, td, ul, li, strong, code, a[href]); [data-other="<id>"] a story put into this one,
//             its text behind a button or summary in it; [data-win-last-check]
//   checklist [data-checklist] > [data-step="<n>"] with [data-control="step-tick"]
//   history   [data-win-history] > [data-entry] rows (a day is [data-history-day]); [data-history-switch="main|all"] with aria-pressed
//   documents [data-doc-row] with data-kind="spec|review|handoff" and [data-doc-open]; the reader [data-reader] with its text in
//             [data-doc-text] and [data-doc-close] (the arrow back)
const board = require("./board-sections-sample");
const { TOKEN } = require("./dashboard-live");

const keyed = () => new Map([["trickster-key", TOKEN]]);
/** The window of story `id` on a fresh page */
async function windowOf(t, dashboard, id, { key = true } = {}) {
  const page = await board.open(t, dashboard, { storage: key ? keyed() : new Map(), address: `/new?story=${id}` });
  await page.until(() => page.$(`[data-story-window="${id}"]`), 6000, `the window of #${id}`);
  return page;
}
const win = (page) => page.$("[data-story-window]");
const part = (page, sel) => win(page)?.querySelector(sel) ?? null;
const parts = (page, sel) => [...(win(page)?.querySelectorAll(sel) ?? [])];
const text = (page, sel) => board.words(sel ? part(page, sel) : win(page));
/** Waits for a part of the window */
async function shown(page, sel, what = sel) {
  await page.until(() => part(page, sel), 6000, `the window's ${what}`);
  return part(page, sel);
}
async function tab(page, name) { (await shown(page, `[data-tab="${name}"]`, `tab ${name}`)).click(); }
/** The one "what waits" block → { el, kind, words } */
async function waits(page) {
  const el = await shown(page, "[data-win-wait]", "what-waits block [data-win-wait]");
  require("node:assert/strict").equal(parts(page, "[data-win-wait]").length, 1, "one block");
  return { el, kind: el.getAttribute("data-win-wait"), words: board.words(el) };
}
/** The local day `back` days ago at hour:minute, as ISO */
function clock(back, hour, minute = 0) { const at = new Date(); at.setDate(at.getDate() - back); at.setHours(hour, minute, 0, 0); return at.toISOString(); }

module.exports = { ...board, keyed, windowOf, win, part, parts, text, shown, tab, waits, clock };
