// #313 part 5 (docs/specs/self-maintaining-stories.md Flow 3 and 9, Test plan "Part 5"; parts file item 5): the merge
// path and the in-flight caps, run through the CLI and the store on a fixture list in a temp project (spaces and
// non-ASCII letters in its path), gh faked (TRICKSTER_GH). The race starts two story commands and waits for both.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const AT = "2026-11-20T10:00:00.000Z";
const item = (id, title, fields = {}) => ({ id, title, details: "", kind: "feature", stage: "todo", needs: null, agent: null, link: null, steps: [], nextStep: 1,
  order: id, by: "you", addedAt: AT, updatedAt: AT, touchedAt: AT, doneAt: null, closedBy: null, level: "story", stageLog: [{ stage: fields.stage || "todo", at: AT, by: "you" }], log: [], ...fields });
const steps = (texts) => texts.map((text, at) => ({ id: at + 1, text, type: "task", done: false, at: AT, addedAt: AT, serves: 1 }));
const pr = (number, state, branch) => ({ number, state, title: `PR ${number}`, headRefName: branch, baseRefName: "main", ...(state === "MERGED" ? { mergedAt: AT, closedAt: AT } : {}) });
const main = (id, title, doneWhen = ["The totals add up"]) => item(id, title, { level: "main", mainState: "active", doneWhen });

/** A project with the list written, its facts and its fake GitHub; story(...) runs the CLI with gh faked */
function listed(t, items, { facts = [], prs = [], config = {} } = {}) {
  const p = storyProject(t, config);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify({ version: 3, next: items.length + 1, items, foreign: [] }, null, 2));
  fs.writeFileSync(path.join(p.state, "facts.jsonl"), facts.map((one) => `${JSON.stringify(one)}\n`).join(""));
  const ghFile = path.join(p.dir, "gh prs é.json");
  fs.writeFileSync(ghFile, JSON.stringify(prs));
  const env = { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: ghFile };
  const story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const store = () => openStore(p.wt);
  return { ...p, story, store };
}
const fact = (story, kind, data = {}) => ({ ts: AT, story: String(story), kind, by: "trickster", via: "tool", data });
const cappedBy = (p, id, cap) => p.facts().filter((one) => String(one.story).replace(/^\D*/, "") === String(id) && one.data?.cap === cap);
const started = (p, id) => p.store().record({ story: String(id), kind: "agent-started", by: "builder", data: { role: "builder", branch: `feature/a-${id}-x` } });

test("merge: a story with two open steps is Done with its stage-move and merged entries, its old needs line gone, and one question proposing a home for both steps", { timeout: 120000 }, (t) => {
  const p = listed(t, [item(1, "Cart total é", { stage: "merge", needs: "Merge PR #101 when it is green", link: { pr: 101, branch: "feature/1-cart" },
    steps: steps(["Try a cache for totals é", "Document the rounding"]), nextStep: 3 })], { facts: [fact(1, "pr", { pr: 101 })], prs: [pr(101, "MERGED", "feature/1-cart")] });
  assert.equal(p.store().record({ story: "1", kind: "merged", by: "trickster", data: { pr: 101 } }).status, 200);
  const done = p.item(1);
  assert.equal(done.stage, "done", "open steps do not block the move");
  assert.equal(done.needs, null, "the merge's needs-you line is gone");
  assert.ok(done.log.some((entry) => entry.type === "stage-move" && entry.to === "done"), "a stage-move entry");
  assert.ok(done.log.some((entry) => entry.type === "fact" && entry.kind === "merged"), "a fact entry");
  const asks = done.log.filter((entry) => entry.type === "proposal");
  assert.equal(asks.length, 1, "one Needs-you question");
  assert.match(asks[0].text, /Try a cache for totals é/);
  assert.match(asks[0].text, /Document the rounding/);
  const check = p.story("check");
  assert.doesNotMatch(check.stdout, /#1\b/, `invariants 1-3 clean for #1:\n${check.stdout}`);
});

test("merge: a story under a main with twelve open steps is Done at its merge; its steps get the one question, the move never refused", { timeout: 120000 }, (t) => {
  const many = steps(["Part 2: wire the dashboard", ...Array.from({ length: 11 }, (_, at) => `Leftover ${at + 1}`)]);
  const p = listed(t, [main(1, "Checkout"), item(2, "Self-maintaining part 5", { parent: 1, stage: "merge", link: { pr: 301, branch: "feature/2-part5" }, steps: many, nextStep: 13 })],
    { facts: [fact(2, "pr", { pr: 301 })], prs: [pr(301, "MERGED", "feature/2-part5")] });
  assert.equal(p.store().record({ story: "2", kind: "merged", by: "trickster", data: { pr: 301 } }).status, 200);
  const done = p.item(2);
  assert.equal(done.stage, "done");
  assert.equal(done.pendingMerge, undefined, "no pending merge waits for the steps");
  assert.doesNotMatch(String(done.needs), /Move refused/);
  assert.equal(done.log.filter((entry) => entry.type === "proposal").length, 1, "one question for all twelve steps");
});

test("merge: separate children keep their own PRs, and only the merged child closes", { timeout: 120000 }, (t) => {
  const p = listed(t, [main(1, "Importer"), item(2, "Import state", { parent: 1, stage: "merge", link: { pr: 102, branch: "feature/state" } }),
    item(3, "Import config", { parent: 1, stage: "merge", link: { pr: 103, branch: "feature/config" } })],
    { facts: [fact(2, "pr", { pr: 102 }), fact(3, "pr", { pr: 103 })], prs: [pr(102, "MERGED", "feature/state"), pr(103, "OPEN", "feature/config")] });
  assert.equal(p.store().record({ story: "2", kind: "merged", by: "trickster", data: { pr: 102 } }).status, 200);
  assert.equal(p.item(2).stage, "done");
  assert.equal(p.item(3).link.pr, 103);
  assert.equal(p.item(3).resolution, undefined, "the other child is not closed"); // its stage is derived from the view since #438 Fix 7
  assert.equal(p.item(1).stage, "todo");
  assert.doesNotMatch(p.story("check").stdout, /merged, story still/);
});

test("caps: a third story starting under a main with two in flight stays in To do with a fact naming inFlightPerMain; no Inbox item", { timeout: 120000 }, (t) => {
  const p = listed(t, [main(1, "Checkout"), item(2, "Running tests", { parent: 1, stage: "tests", doneWhen: ["x"] }), item(3, "Running build", { parent: 1, stage: "building", doneWhen: ["x"] }),
    item(4, "Waits for a place", { parent: 1, doneWhen: ["x"] })]);
  started(p, 4);
  assert.equal(p.item(4).stage, "todo", "held by the cap");
  assert.equal(cappedBy(p, 4, "inFlightPerMain").length, 1, "one cap fact naming the cap");
  assert.equal(p.list().items.filter((one) => one.stage === "inbox").length, 0, "no cap-queued Inbox item");
});

test("caps: a fifth story starting with four in flight across mains stays in To do with a fact naming inFlight", { timeout: 120000 }, (t) => {
  const flight = (id, parent, stage) => item(id, `In flight ${id}`, { parent, stage, doneWhen: ["x"] });
  const p = listed(t, [main(1, "One"), main(2, "Two"), main(3, "Three"), flight(4, 1, "tests"), flight(5, 1, "building"), flight(6, 2, "checks"), flight(7, 2, "building"),
    item(8, "Fifth", { parent: 3, doneWhen: ["x"] })], { config: { stories: { caps: { inFlight: 4 } } } });
  started(p, 8);
  assert.equal(p.item(8).stage, "todo");
  assert.equal(cappedBy(p, 8, "inFlight").length, 1);
  assert.equal(cappedBy(p, 8, "inFlightPerMain").length, 0, "its own main has room");
  assert.equal(p.list().items.filter((one) => one.stage === "inbox").length, 0);
});

test("caps: stories in To do never count; a third starts when the others only wait", { timeout: 120000 }, (t) => {
  const p = listed(t, [main(1, "Checkout"), ...[2, 3, 4, 5].map((id) => item(id, `Planned ${id}`, { parent: 1, doneWhen: ["x"] }))]);
  started(p, 5);
  assert.ok(p.item(5).agent, "a planned story starts: an agent is on it (a started agent counts in flight before its branch is ahead, #438 Fix 7)");
  assert.equal(cappedBy(p, 5, "inFlightPerMain").length, 0);
});

test("merge race: two stories under one main merge at the same second; both Done, both merged facts kept", { timeout: 120000 }, async (t) => {
  const p = listed(t, [main(1, "Checkout"), ...[2, 3].map((id) => item(id, `Racer ${id}`, { parent: 1, stage: "merge", link: { pr: 400 + id, branch: `feature/${id}-race` } }))],
    { facts: [fact(2, "pr", { pr: 402 }), fact(3, "pr", { pr: 403 })], prs: [pr(402, "MERGED", "feature/2-race"), pr(403, "MERGED", "feature/3-race")] });
  const env = { ...process.env, TRICKSTER_GH: FAKE_GH };
  const kids = [];
  const merge = (id) => {
    const kid = spawn(process.execPath, [CLI, "story", "fact", String(id), "merged", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ pr: 400 + id })], { cwd: p.wt, env, windowsHide: true, stdio: "ignore" });
    kids.push(kid);
    return kid;
  };
  t.after(() => kids.forEach((kid) => { if (kid.exitCode === null) kid.kill(); }));
  [2, 3].forEach(merge);
  const codes = await Promise.all(kids.map((kid) => new Promise((resolve) => { kid.on("close", resolve); kid.on("error", () => resolve(-1)); })));
  assert.deepEqual(codes, [0, 0]);
  assert.deepEqual([p.item(2).stage, p.item(3).stage], ["done", "done"]);
  assert.equal(p.facts().filter((one) => one.kind === "merged").length, 2, "no lost fact");
  assert.equal(p.item(2).log.filter((entry) => entry.type === "stage-move" && entry.to === "done").length, 1, "one write each");
});

test("triage: accepting a story on line 2 of a main stores moves 2; story show lists it under that line; a sixth accept is not refused", { timeout: 120000 }, (t) => {
  const inbox = [2, 3, 4, 5, 6, 7].map((id) => item(id, `Idea ${id} é`, { stage: "inbox" }));
  const p = listed(t, [main(1, "Checkout", ["Totals add up", "Tax is right", "Receipts print"]), ...inbox]);
  const first = p.story("triage", "2", "accept", "--main", "1", "--moves", "2");
  assert.equal(first.status, 0, first.stderr);
  assert.equal(p.item(2).moves, 2);
  const shown = p.story("show", "1").stdout;
  const [one, two, three] = ["Totals add up", "Tax is right", "Receipts print"].map((line) => shown.indexOf(line));
  const at = shown.indexOf("#2");
  assert.ok(one >= 0 && two > one && three > two && at > two && at < three, `#2 sits under line 2:\n${shown}`);
  for (const id of [3, 4, 5, 6, 7]) {
    const run = p.story("triage", String(id), "accept", "--main", "1");
    assert.equal(run.status, 0, `accept ${id}: ${run.stderr}`);
    assert.equal(p.item(id).stage, "todo");
  }
  assert.equal(p.item(3).moves ?? null, null, "no line given: moves stays null");
});

// ---------- fix round 1: the start hook refuses a start over a cap; two parallel starts never both pass

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
/** The PreToolUse input of an agent start on story `id` */
const startOf = (p, role, id) => ({ hook_event_name: "PreToolUse", tool_name: "Agent", cwd: p.wt, tool_input: { subagent_type: role, description: "job", prompt: `Job card on story #${id}, branch feature/a-${id}-x. Read it with: trickster story card show ${id}` } });
const runHook = (p, input) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt } });
const written = (id) => fact(id, "tests-written", { branch: `feature/a-${id}-x`, commit: "abc1234", failing: 1 }); // the builder's tests-first gate
const flight = (id, stage) => item(id, `In flight ${id}`, { parent: 1, stage, doneWhen: ["x"] });

test("start hook: a builder start over inFlightPerMain is refused naming the cap and the stories in flight; a cap fact is left, the story stays in To do", { timeout: 120000 }, (t) => {
  const p = listed(t, [main(1, "Checkout"), flight(2, "tests"), flight(3, "building"), item(4, "Waits", { parent: 1, doneWhen: ["x"], factsSeen: 1 })], { facts: [written(4)] }); // factsSeen: its tests-written is already applied, the story still in To do
  const refused = runHook(p, startOf(p, "builder", 4));
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /inFlightPerMain/);
  assert.match(refused.stderr, /#2/);
  assert.match(refused.stderr, /#3/);
  assert.match(refused.stderr, /stories\.caps/, "it says where to raise the cap");
  assert.equal(p.item(4).stage, "todo");
  assert.equal(cappedBy(p, 4, "inFlightPerMain").length, 1);
});

test("start hook: a test-writer start over inFlight is refused naming that cap; a start with room goes through", { timeout: 120000 }, (t) => {
  const p = listed(t, [main(1, "One"), main(2, "Two"), main(3, "Three"), flight(4, "tests"), flight(5, "building"), { ...flight(6, "checks"), parent: 2 }, { ...flight(7, "building"), parent: 2 },
    item(8, "Fifth", { parent: 3, doneWhen: ["x"] })], { config: { stories: { caps: { inFlight: 4 } } } });
  require("../helpers/spec-ready").readySpec(p, 8); // #857: the test-writer starts on a ready spec
  const refused = runHook(p, startOf(p, "test-writer", 8));
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /inFlight\b/);
  assert.match(refused.stderr, /#4/);
  const room = listed(t, [main(1, "One"), flight(2, "building"), item(3, "Has room", { parent: 1, doneWhen: ["x"], factsSeen: 1 })], { facts: [written(3)] });
  assert.equal(runHook(room, startOf(room, "builder", 3)).status, 0);
  assert.ok(room.item(3).agent, "the start went through: an agent is on it");
});

test("caps: two starts at the same moment under a main with room for one: one builds, the other stays in To do with a cap fact", { timeout: 120000 }, async (t) => {
  const p = listed(t, [main(1, "Checkout"), ...[2, 3].map((id) => item(id, `Racer ${id}`, { parent: 1, doneWhen: ["x"] }))], { config: { stories: { caps: { inFlightPerMain: 1 } } } });
  const env = { ...process.env, TRICKSTER_GH: FAKE_GH };
  const kids = [];
  const begin = (id) => {
    const kid = spawn(process.execPath, [CLI, "story", "fact", String(id), "agent-started", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ role: "builder", branch: `feature/a-${id}-x` })], { cwd: p.wt, env, windowsHide: true, stdio: "ignore" });
    kids.push(kid);
    return kid;
  };
  t.after(() => kids.forEach((kid) => { if (kid.exitCode === null) kid.kill(); }));
  const codes = await Promise.all([2, 3].map(begin).map((kid) => new Promise((resolve) => { kid.on("close", resolve); kid.on("error", () => resolve(-1)); })));
  assert.deepEqual(codes, [0, 0]);
  assert.deepEqual([Boolean(p.item(2).agent), Boolean(p.item(3).agent)].sort(), [false, true], "one slot, one start");
  assert.equal(cappedBy(p, 2, "inFlightPerMain").length + cappedBy(p, 3, "inFlightPerMain").length, 1, "one cap fact, on the one held");
});

test("config: this repo's own caps are inFlightPerMain 3 and inFlight 8; the product default is inFlightPerMain 2 and the normal profile's 6 stories (#813)", () => {
  const own = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  assert.deepEqual([own.stories?.caps?.inFlightPerMain, own.stories?.caps?.inFlight], [3, 8]);
  assert.deepEqual([require("../../scripts/lib/config").withDefaults({}).stories.caps.inFlightPerMain, require("../../scripts/lib/config").withDefaults({}).work.profiles.normal.stories], [2, 6]);
});

test("caps: a start whose fact another process appended but has not reconciled yet counts: the next start is held", { timeout: 120000 }, (t) => {
  const p = listed(t, [main(1, "Checkout"), ...[2, 3].map((id) => item(id, `Racer ${id}`, { parent: 1, doneWhen: ["x"] }))], { config: { stories: { caps: { inFlightPerMain: 1 } } } });
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: AT, story: "2", kind: "agent-started", by: "builder", via: "tool", data: { role: "builder", branch: "feature/a-2-x" } })}\n`);
  assert.equal(p.item(2).stage, "todo", "its reconcile is still to come");
  const run = p.story("fact", "3", "agent-started", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ role: "builder", branch: "feature/a-3-x" }));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(p.item(3).stage, "todo", "held: #2's start is already in the facts");
  assert.equal(cappedBy(p, 3, "inFlightPerMain").length, 1);
  assert.ok(p.item(2).agent, "the reconcile put the agent of #2 on it too");
});
