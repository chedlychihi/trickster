// Rows, facts and the window's "Time it took" block for docs/specs/cost-on-screen.md (#1312).
//   Names the spec leaves open, pinned here: GET /api/state/story/<id> gives time { seconds (start to merge, or since the start),
//   agentSeconds, steps: [{ step, seconds }] in value 3's order }; in the window [data-time] is the block (its head the label and the
//   sentence, opened by its aria-expanded part), [data-time-step="<Step>"] one row a step.
const fs = require("node:fs");
const path = require("node:path");
const H = require("./new-story-window");

const MIN = 60; // seconds
const TOKENS = { work: { profiles: Object.fromEntries(["light", "normal", "turbo", "night"].map((name) => [name, { runTokens: "on" }])) } };
const append = (where, row) => fs.appendFileSync(path.join(where.dir, "runs.jsonl"), `${JSON.stringify(row)}\n`);
/** One agent stretch that started `from` minutes ago and ran `seconds`; `written`: the record's cumulative output */
function run(where, role, seconds, from, { story = 1, id = `${role}-${from}`, written = null, ...more } = {}) {
  append(where, { kind: "agent", role, story, agentId: id, at: H.ago(from * 60000 - (seconds || 0) * 1000), seconds, outcome: "DONE",
    tokens: written === null ? null : { input: 500000, output: written, cacheRead: 9000000, cacheWrite: 400000 }, ...more });
}
const github = (where, seconds, from, story = 1) => append(where, { kind: "check", on: "github", story, sha: `s${from}`, status: "green", seconds, at: H.ago(from * 60000 - seconds * 1000) });
/** A Codex job file of story `id`, and with `cost` its row in the run log */
function codex(where, { id = 1, seconds, from, cost = true, total = 5000 }) {
  const startedAt = H.ago(from * 60000), finishedAt = H.ago(from * 60000 - seconds * 1000);
  fs.mkdirSync(path.join(where.dir, "codex"), { recursive: true });
  fs.writeFileSync(path.join(where.dir, "codex", `${id}.json`), JSON.stringify({ id, branch: "b", base: "x", worktree: "gone", state: "done", startedAt, finishedAt }));
  if (cost) append(where, { kind: "codex", story: id, job: startedAt, at: finishedAt, seconds, tokens: { total } });
}
const working = (where, ...agents) => fs.writeFileSync(path.join(where.dir, "agents-active.json"),
  JSON.stringify(agents.map(({ role = "builder", story = 3, from, id }) => ({ role, job: `#${story} x`, since: H.ago(from * 60000), agentId: id || `${role}-${story}` }))));
const merged = (where, ago, story = 4) => H.fact(where, story, "merged", { ago: ago * 60000 });

/** The sample served; open(id) is that story's window on a fresh page */
async function served(t, options) {
  const { where } = H.sample(t, options);
  const dashboard = await H.serve(t, where.main);
  let at;
  const open = async (id) => {
    at ??= (await H.opened(t, dashboard)).at;
    const page = await H.board(t, dashboard, { address: at(id) });
    await page.until(() => page.$(`[data-story-window="${id}"] [data-win-title]`), 6000, `the window of #${id}`);
    return page;
  };
  return { where, dashboard, open, time: async (id) => (await H.full(dashboard, id)).time };
}
const block = async (page) => H.shown(page, "[data-time]", "Time it took line (not built yet)");
/** The closed line's sentences, without its label */
const sentence = async (page) => H.words(await block(page)).replace(/^Time (it took|so far)\s*/, "");
/** Clicks the line; returns { Step: "29 min" } */
async function steps(page) {
  (await block(page)).querySelector("[aria-expanded]").click();
  await page.until(() => H.part(page, "[data-time-step]"), 6000, "the steps after a click on the line");
  return Object.fromEntries([...H.win(page).querySelectorAll("[data-time-step]")]
    .map((row) => [row.getAttribute("data-time-step"), H.words(row).slice(row.getAttribute("data-time-step").length).trim()]));
}
/** The History tab with every run row drawn */
async function history(page) {
  await H.tab(page, "history");
  await H.shown(page, "[data-day-runs], [data-run]", "the agent runs");
  H.part(page, "[data-day-runs]")?.click();
  await H.shown(page, "[data-run]");
  return [...H.win(page).querySelectorAll("[data-run]")];
}

module.exports = { ...H, MIN, TOKENS, append, run, github, codex, working, merged, served, block, sentence, steps, history };
