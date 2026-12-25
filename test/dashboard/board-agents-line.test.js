// Journey board-agents-line (docs/specs/board-agents-checks.md "Agents at work" and "Contract", #965). Part 4.
// Quiet time is counted on the page's own clock (page.advance), never waited for.
const { world, stateOf, poll, ago, words, open, need, section, lib, quietly, summary, rowOf, gitCalls, notes } = require("../helpers/board-live-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet } = require("../helpers/project");
const { fixture } = require("../helpers/codex");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const AGENTS = '[data-section="agents"]';
const agent = (id, more = {}) => ({ role: "builder", job: `#${id} x`, since: ago(20), doingAt: ago(0), agentId: `a${id}`, ...more });
const card = (page, id) => { const el = rowOf(page, `${AGENTS} [data-agent]`, id); assert.ok(el, `the card of story ${id}`); return el; };
const steps = (page, id) => card(page, id).querySelectorAll("[data-agent-step]").map((el) => words(el));
/** The page with the Agents section open and its cards drawn */
async function cards(t, dashboard) {
  const page = await open(t, dashboard);
  await section(page, "agents", "[data-agent]");
  for (const head of page.$$('[data-agent] [aria-expanded="false"]')) head.click();
  return page;
}

test("part 4: a card turns quiet at quietMinutes on the page's clock; a cloud agent, an open shell call and a Codex job never do, and 0 is never", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: quietly(3) });
  const own = w.add("Own"), cloud = w.add("In the cloud"), shell = w.add("In a shell"), codex = w.add("Codex runs");
  w.agents([agent(own, { doingAt: ago(1) }), agent(cloud, { doingAt: ago(30), cloud: true }), agent(shell, { doingAt: ago(30) })]);
  w.write(lib("story", "call-log.js").FILE, `${JSON.stringify({ agentId: `a${shell}`, run: "npm test", at: ago(10) })}\n`);
  w.write(`codex/${codex}.json`, { id: codex, branch: "feature/c", worktree: "wt", state: "running", startedAt: ago(30), runnerPid: process.pid });
  const dashboard = await w.server();
  const state = await stateOf(dashboard);
  assert.equal(state.quietMinutes, 3);
  const doing = Object.fromEntries(state.agents.map((one) => [one.story, one.doingAt]));
  assert.ok(Date.parse(doing[own]), "the time of the last sign");
  assert.deepEqual([doing[cloud], doing[shell]], [null, null]);
  const page = await cards(t, dashboard);
  assert.doesNotMatch(words(card(page, own)), /quiet for/);
  await page.advance(3 * 60000);
  await page.until(() => /quiet for 4 min/.test(words(card(page, own))), 4000, "quiet for 4 min");
  for (const el of page.$$(`${AGENTS} [data-agent]`)) if (el !== card(page, own)) assert.doesNotMatch(words(el), /quiet for/);
  page.close();
  const off = world(t, { config: quietly(0) });
  const still = off.add("Silent");
  off.agents([agent(still, { doingAt: ago(30) })]);
  const never = await cards(t, await off.server());
  await never.advance(60000);
  assert.doesNotMatch(words(card(never, still)), /quiet for/);
});

test("part 4: the quiet ones stand first, then the longest running, and the header names the longest", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: quietly(3) });
  const long = w.add("Long"), short = w.add("Short"), silent = w.add("Silent");
  w.agents([agent(short, { since: ago(2) }), agent(long, { since: ago(50) }), agent(silent, { since: ago(10), doingAt: ago(9) })]);
  const page = await cards(t, await w.server());
  const order = page.$$(`${AGENTS} [data-agent]`).map((el) => [silent, long, short].find((id) => el.querySelector(`a[href="/story/${id}"]`)));
  assert.deepEqual(order, [silent, long, short]);
  assert.match(summary(page, "agents"), /the longest has run 50 min/);
});

test("part 4: a card shows its branch's last three own commits; a fresh branch, and a reviewer on a builder's branch, show none", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const worked = w.add("Has commits"), byFact = w.add("Branch from the start"), fresh = w.add("Fresh branch"), reviewed = w.add("Under review");
  w.branch("feature/steps", ["first thing", "second thing", "third thing", "fourth thing"]);
  w.branch("feature/fact", ["from the fact"]);
  w.branch("feature/review", ["built before the review"]);
  w.git("branch", "feature/fresh", "main");
  for (const [id, branch] of [[worked, "feature/steps"], [fresh, "feature/fresh"], [reviewed, "feature/review"]]) w.patch(id, { link: { branch } });
  w.fact(byFact, "agent-started", { role: "builder", branch: "feature/fact" }, 10);
  const later = new Date(Date.now() + 60000).toISOString(); // started after the builder's commits
  w.agents([agent(worked), agent(byFact), agent(fresh), agent(reviewed, { role: "card-reviewer", since: later })]);
  const dashboard = await w.server();
  const page = await cards(t, dashboard);
  await page.until(() => steps(page, worked).length === 3 && steps(page, byFact).length === 1, 8000, "the commits on the cards");
  assert.match(steps(page, worked).join(" | "), /fourth thing.*third thing.*second thing|second thing.*third thing.*fourth thing/);
  assert.deepEqual([steps(page, fresh), steps(page, reviewed)], [[], []]);
  const state = await stateOf(dashboard);
  const own = state.agents.find((one) => one.story === worked);
  assert.equal(own.steps.length, 3);
  assert.ok(own.steps.every((step) => step.text && Date.parse(step.at)));
});

test("part 4: a redraw starts no git call for an agent's commits, and a new head shows", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const worked = w.add("Has commits");
  const head = w.branch("feature/steps", ["first thing"]);
  w.patch(worked, { link: { branch: "feature/steps" } });
  w.agents([agent(worked)]);
  const dashboard = await w.server();
  const page = await cards(t, dashboard);
  await page.until(() => steps(page, worked).length === 1, 8000, "the commit on the card");
  const reads = () => gitCalls.filter((args) => args.some((one) => one === "log" || one === "rev-list") && args.some((one) => one.includes("feature/steps") || one.includes(head))).length;
  const before = reads();
  assert.ok(before >= 1, "the commits were read");
  for (let i = 0; i < 4; i += 1) { w.add(`redraw ${i}`); await stateOf(dashboard); }
  assert.equal(reads(), before, "no read for an unchanged head");
  w.git("checkout", "-q", "feature/steps");
  w.git("commit", "-q", "--allow-empty", "-m", "second thing");
  w.git("checkout", "-q", "main");
  await poll(async () => (await stateOf(dashboard)).agents[0].steps?.length === 2, "the new head", 12000);
});

test("part 4: a project's own agent has a card with its model only when known; an ended agent leaves at once", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const own = w.add("Own agent"), known = w.add("Known model");
  w.agents([agent(own, { role: "release-notes" }), agent(known, { model: "sonnet" })]);
  const dashboard = await w.server();
  const state = await stateOf(dashboard);
  assert.deepEqual(state.agents.map((one) => [one.story, one.model ?? null]).sort(), [[own, null], [known, "sonnet"]]);
  const page = await cards(t, dashboard);
  assert.match(words(card(page, own)), /release-notes/);
  assert.doesNotMatch(words(card(page, own)), /undefined|null|sonnet/);
  assert.match(words(card(page, known)), /sonnet/);
  const seen = page.events.length;
  w.agents([agent(known, { model: "sonnet" })]);
  await page.until(() => page.events.slice(seen).includes("changed"), 6000, "the server's word of the change");
  await page.advance(1500); // the page reads once, 1.5 s after the word
  await page.until(() => page.$$(`${AGENTS} [data-agent]`).length === 1, 6000, "the ended agent's card gone");
  assert.ok(card(page, known));
});

test("part 4: a finished Codex job is in codexDone, not in agents or codex, and its card gives the files and the collect command without Stop", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const done = w.add("Codex finished"), busy = w.add("Still running");
  w.write(`codex/${done}.json`, { id: done, branch: "feature/c", worktree: "wt", state: "done", changed: true, finishedAt: ago(26), files: { names: ["a.js", "b.js", "c.js"], total: 5 } });
  w.agents([agent(busy)]);
  const dashboard = await w.server();
  const state = await stateOf(dashboard);
  assert.deepEqual(state.codexDone?.map((one) => [one.story, one.files]), [[done, { names: ["a.js", "b.js", "c.js"], total: 5 }]]);
  assert.ok(Date.parse(state.codexDone[0].finishedAt));
  assert.deepEqual(state.agents.map((one) => one.story), [busy]);
  assert.doesNotMatch(JSON.stringify(state.codex ?? null), new RegExp(`"(id|story)":${done}\\b`));
  const page = await cards(t, dashboard);
  const text = words(card(page, done));
  for (const part of ["done 26 min ago", "5 files changed", "a.js", "c.js", "and 2 more", `trickster codex collect ${done}`]) assert.ok(text.includes(part), `${part}: ${text}`);
  assert.ok(card(page, done).querySelectorAll("button").every((one) => !/Stop/.test(words(one))));
});

test("part 4: the usual time of a role needs five finished jobs, and one agent's stretches are one job", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const busy = w.add("Busy");
  w.agents([agent(busy)]);
  const run = (agentId, seconds) => JSON.stringify({ kind: "agent", role: "builder", story: busy, agentId, at: ago(60), seconds, tokens: null, outcome: "DONE" });
  const four = [run("j1", 2400), run("j2", 2400), run("j3", 2400), run("j4", 1200), run("j4", 1200)];
  w.write("runs.jsonl", `${four.join("\n")}\n`);
  const dashboard = await w.server();
  assert.equal((await stateOf(dashboard)).agents[0].usual, undefined, "four jobs");
  w.write("runs.jsonl", `${[...four, run("j5", 2400)].join("\n")}\n`);
  assert.equal((await stateOf(dashboard)).agents[0].usual, 2400);
  const page = await cards(t, dashboard);
  assert.match(words(need(page, `${AGENTS} [data-agent]`)), /of ~40 min/);
});

test("part 4: a Codex job saves the names of at most three changed files, and their total, when it ends", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  const job = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8"));
  assert.equal(job.files?.total, 4, JSON.stringify(job));
  assert.equal(job.files.names.length, 3);
});

test("#1346 B: the board sends no agent that handed back, and says of one waiting for its own run that it waits", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const handed = w.add("Handed back"), waiting = w.add("Waits for its run");
  w.agents([agent(handed, { handed: true }), agent(waiting, { stoppedAt: ago(30) })]);
  w.write("background.json", [{ id: "bg1", command: "long-run", since: ago(40), agentId: `a${waiting}`, stopped: true }]);
  const state = await stateOf(await w.server());
  assert.deepEqual(state.agents.map((one) => [one.story, one.waits]), [[waiting, true]]);
});

test("#1346 C: agents and reports are one section, each half 7 rows with its own foot, and a click on a report's row opens the document", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.agents(Array.from({ length: 9 }, (_, i) => agent(w.add(`story ${i}`))));
  notes(w, 21);
  const page = await open(t, await w.server());
  await section(page, "agents", "[data-agent]");
  const HALF = `${AGENTS} [data-section="reports"]`;
  await page.until(() => page.$(`${HALF} [data-doc]`), 6000, "the reports half inside the section");
  const feet = page.$$(`${AGENTS} [data-list-foot]`).map(words);
  assert.equal(feet.length, 2, `one foot a half: ${feet}`);
  assert.match(feet[0], /^2 more/);
  assert.match(feet[1], /^14 more/);
  page.$(`${HALF} [data-doc]`).click();
  await page.until(() => page.$("[data-dialog] [data-doc-text]"), 6000, "the document");
});

test("#1346 C: with one half empty the head says so and the other stands; with both empty the section does not open", { timeout: 120000 }, async (t) => {
  const w = world(t);
  notes(w, 3);
  const page = await open(t, await w.server());
  await page.until(() => /Nobody at work/.test(summary(page, "agents")), 6000, "Nobody at work");
  await section(page, "agents", '[data-section="reports"] [data-doc]');
  const none = await open(t, await world(t).server());
  await none.until(() => /Nobody at work, no reports yet/.test(summary(none, "agents")), 6000, "both empty");
  need(none, `${AGENTS} summary`).click();
  assert.ok(!need(none, AGENTS).hasAttribute("open"));
});
