// The sample and the page's small tools for the story window's tests (docs/specs/new-dashboard.md, value 6, and new-dashboard-story-window.md).
// Built on sample() of new-board-sample.js: 1 Cart total (To do), 2 a title that is markup (a question), 3 Search page (a builder works),
// 4 Release notes (Done), 5 Look thing (Your look), 6 a long title (To do).
//   THE HOOKS the tests read (the builder gives the window these `data-` names):
//   window     [data-story-window="<id>"] in role=dialog; [data-control="close"]; Escape closes. A click on a story (card, Done item, "Open story")
//              opens it over the page and writes its address (starts with /new, holds the id); that address opens it again.
//   parts      [data-win-title], [data-stage-form="<stage>"] with [data-win-now]; [data-life] > [data-life-point="written|agreed|tests|built|sentBack|pr|merged"];
//              [data-picture] > img; [data-answer-text] with the Board's controls answer, look-ok, look-changes; [data-done-when];
//              [data-step="<n>"] with [data-control="step-tick"]; [data-win-notes]; [data-win-history]
//   changes    [data-control="add|add-note|add-step|add-picture|edit|move|not-doing"]; [data-form="note|step|picture|edit"] with
//              [data-field="text|title|details|file"] and [data-submit]; [data-move="inbox|hold"]; not-doing asks in a [data-confirm] / [data-cancel];
//              a chosen file is read with file.arrayBuffer()
//   prompt     [data-prompt] > [data-prompt-text], [data-control="copy-prompt"]
//   codex      [data-codex="running|done|red|collected|unreadable"]; [data-file="<n>"] a <details> per file (n = its place in the data, from 0),
//              opening it reads the diff into [data-diff]; [data-command] the command, [data-control="copy-command"], [data-control="codex-retry"]
//   tabs       [data-tab="story|docs|runs|history"] (docs/specs/story-window-look.md): tab(page, name) clicks one; Runs and History sit in their tabs
//   runs       [data-runs] > [data-run="<role>"] with data-outcome
const fs = require("node:fs");
const path = require("node:path");
const S = require("./new-board-sample");
const { gitPrint } = require("../../scripts/codex/tree");
const { writeText } = require("../../scripts/lib/artifacts");
const { project } = require("./project");

const { ask, json, lib, words } = S;
const full = async (dashboard, id) => json(await ask(dashboard, `/api/state/story/${id}`));
const story = (where, id) => where.store.read().items.find((one) => one.id === id);
const card = (where, id, who = "either") => lib("story", "cards.js").saveCard(where.store.dir, id, "## Problem\nx", { for: who });
/** One agent row of <state>/runs.jsonl; `ago` in ms */
const runRow = (where, role, agentId, { ago = 60000, seconds = 60, tokens = null, outcome = "DONE", story: of = 1 } = {}) =>
  fs.appendFileSync(path.join(where.dir, "runs.jsonl"), `${JSON.stringify({ kind: "agent", role, story: of, agentId, at: S.ago(ago), seconds, tokens, outcome })}\n`);

/** A job clone of its own with one change of each kind, and its job record for story `id` */
function codexJob(t, where, { id = 1, state = "done", change = true, extra = {} } = {}) {
  const p = project(t);
  const put = (name, body) => fs.writeFileSync(path.join(p.main, name), body);
  put("keep.txt", "one\ntwo\n");
  put("gone.txt", "bye\n");
  put("logo.bin", Buffer.from([0, 1, 2, 3]));
  p.git("add", "-A");
  p.git("commit", "-qm", "base");
  const job = { id, branch: p.git("branch", "--show-current").trim(), base: p.git("rev-parse", "HEAD").trim(), worktree: p.main, gitPrint: gitPrint(p.main), state,
    startedAt: S.ago(31 * 60000), ...(state === "running" ? {} : { finishedAt: S.ago(60000 + Math.floor(Math.random() * 1000)) }), ...extra };
  if (change) {
    put("keep.txt", "one\nTWO <img src=x onerror=alert(1)>\nthree\n");
    fs.rmSync(path.join(p.main, "gone.txt"));
    put("a&lt;b&gt;.txt", "new\n"); // Windows allows no "<" in a name: this one changes if it is ever read as markup
    put("logo.bin", Buffer.from([0, 9, 9, 9]));
    put("long.txt", "line\n".repeat(3000));
  }
  fs.mkdirSync(path.join(where.dir, "codex"), { recursive: true });
  const save = (more = {}) => writeText(path.join(where.dir, "codex", `${id}.json`), JSON.stringify({ ...job, ...more }));
  save();
  return { p, job, save, put };
}

/** The window's address form, learnt from a click on a card: at(id) is the address of that story */
async function opened(t, dashboard, { id = 1, ...options } = {}) {
  const page = await S.board(t, dashboard, options);
  page.$(`[data-card="${id}"] a`).click();
  await page.until(() => page.$(`[data-story-window="${id}"]`), 6000, "the story window after a click on the card (not built yet)");
  const url = page.url();
  return { page, url, at: (other) => url.replace(new RegExp(`${id}(?!.*${id})`), String(other)) };
}
/** A story's window, opened by its address on a fresh page */
async function windowOf(t, dashboard, id, options = {}) {
  const { at } = await opened(t, dashboard);
  const page = await S.board(t, dashboard, { ...options, address: at(id) });
  await page.until(() => page.$(`[data-story-window="${id}"]`), 6000, `the window of #${id} at its address`);
  return page;
}
const win = (page) => page.$("[data-story-window]");
const part = (page, selector) => win(page)?.querySelector(selector) ?? null;
/** Waits for a part of the window, then returns it */
async function shown(page, selector, what = selector) {
  await page.until(() => part(page, selector), 6000, `the window's ${what}`);
  return part(page, selector);
}
const click = async (page, selector) => (await shown(page, selector)).click();
const key = (page, el, name) => { const event = new (page.doc.defaultView.KeyboardEvent)("keydown", { bubbles: true, cancelable: true }); event.key = name; el.dispatchEvent(event); };
/** Opens a tab of the window (story-window-look) */
async function tab(page, name) { (await shown(page, `[data-tab="${name}"]`, `tab ${name}`)).click(); }
/** One fact line of story `id`, `ago` ms old */
const fact = (where, id, kind, { ago = 60000, by = "hook", via = "hook", data = {} } = {}) =>
  lib("story", "facts.js").appendFact(where.store.factsFile, { story: String(id), kind, by, via, data }, Date.now() - ago);
/** The project's origin on GitHub, with the fake gh in gh's place: the dashboard reads open PRs, never from the real GitHub */
function github(where, repo) {
  process.env.TRICKSTER_GH = path.join(__dirname, "fake-gh.js");
  process.env.FAKE_GH_FILE = path.join(where.dir, "gh.json");
  require("node:child_process").execFileSync("git", ["remote", "add", "origin", `https://github.com/acme/${repo}.git`], { cwd: where.main, windowsHide: true });
}
/** Past the 8 s of Undo, then the write to `address` */
async function sent(page, address) {
  await page.advance(8500);
  await page.until(() => page.writes(address).length > 0, 6000, `the write to ${address}`);
  await page.until(() => page.pending() === 0, 6000, "the page's requests to end");
  return page.writes(address)[0];
}

module.exports = { ...S, full, story, card, runRow, codexJob, opened, windowOf, win, part, shown, click, key, sent, words, tab, fact, github };
