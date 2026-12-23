// #1142 (docs/specs/workflow-gaps-run-21-12-hook-caller-iden.md) rule tests: the verb tier of `callerAgent` (Part A, Spec value 2), the
// exported `words` and the new finder file (Part E, value 11), the gate-file hash rule of the approval carry (Part C, values 5 and 6).
// Journeys: test/*/gaps-run-21-12*.test.js. GUARD marks a test that passes today; the others are red today.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { repo } = require("../helpers/carry-repo");
const { logCall, callerAgent, storyText } = require("../../scripts/story/call-log");

/** a call-log folder (spaces and non-ASCII letters) */
function logDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster log é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}
const LONG = "N".repeat(320); // a batch name past CMD_MAX (300): its text is cut before the later flags, so the call's own text is unmatched
const ARGS = ["batch", "set", LONG, "1", "--goal", "g"];
const text = `trickster story batch set ${LONG} 1 --goal g`;

test("verb tier: a main line of the same verb, its text cut at CMD_MAX, counts as the caller when no agent line of that verb is in the window", { timeout: 60000 }, (t) => {
  const dir = logDir(t);
  logCall(dir, { agent: "builder", agentId: "b-1", cmd: storyText("trickster story card brief 5"), now: Date.now() - 5000 }); // another verb
  logCall(dir, { agent: null, cmd: storyText(text), cut: true, now: Date.now() - 2000 }); // the hook marks the line it cut
  assert.equal(callerAgent(dir, Date.now(), ARGS), null);
});

test("verb tier: an agent line of the same verb in the window keeps the refusal (GUARD)", { timeout: 60000 }, (t) => {
  const dir = logDir(t);
  logCall(dir, { agent: "builder", agentId: "b-1", cmd: storyText(`trickster story batch set ${LONG} 2 --goal h`), now: Date.now() - 5000 });
  logCall(dir, { agent: null, cmd: storyText(text), now: Date.now() - 2000 });
  assert.equal(callerAgent(dir, Date.now(), ARGS), "builder");
});

test("verb tier: any other unmatched case keeps the window rule: a main line of another verb never passes the call (GUARD)", { timeout: 60000 }, (t) => {
  const dir = logDir(t);
  logCall(dir, { agent: "builder", agentId: "b-1", cmd: null, now: Date.now() - 5000 });
  logCall(dir, { agent: null, cmd: storyText("trickster story card brief 5"), now: Date.now() - 2000 });
  assert.equal(callerAgent(dir, Date.now(), ARGS), "builder");
});

test("words is exported by learn-apply: the lower-case tokens of 4 letters or more, as a Set", { timeout: 60000 }, () => {
  const { words } = require("../../scripts/story/learn-apply");
  assert.equal(typeof words, "function", "learn-apply.js exports words (Part E reuses it, no second matcher)");
  assert.deepEqual([...words("The Hook-caller, an id é")].sort(), ["caller", "hook"]);
});

test("the related-stories finder is one new file, scripts/story/related.js, that exports a function", { timeout: 60000 }, () => {
  const file = path.join(ROOT, "scripts", "story", "related.js");
  assert.ok(fs.existsSync(file), "scripts/story/related.js is missing");
  assert.ok(Object.values(require(file)).some((one) => typeof one === "function"));
});

test("carry: a gate PR whose clean merge-in changes a gate file it leaves alone (merge-gate.js) is not carried", { timeout: 120000 }, (t) => {
  const gate = repo(t);
  gate.put("scripts/ship/approval-carry.js", "// the PR's edit of the gate\n");
  const approved = gate.commit("the PR edits the approval gate");
  gate.publish(approved);
  gate.onMain("main changes a gate file", { "scripts/ship/merge-gate.js": "// gate v2\n" });
  const head = gate.publish(gate.mergeIn());
  const got = gate.carry(head, { verdictShas: { card: approved, security: approved } });
  assert.equal(got.carried, false, JSON.stringify(got));
});

for (const judge of ["scripts/checks/short-path.js", "scripts/ship/review-refusal.js"]) test(`carry: a gate PR whose clean merge-in changes ${judge} is not carried`, { timeout: 120000 }, (t) => {
  const gate = repo(t);
  gate.put("scripts/ship/approval-carry.js", "// the PR's edit of the gate\n");
  const approved = gate.commit("the PR edits the approval gate");
  gate.publish(approved);
  gate.onMain("main changes a file that judges approvals", { [judge]: "// v2\n" });
  const got = gate.carry(gate.publish(gate.mergeIn()), { verdictShas: { card: approved, security: approved } });
  assert.equal(got.carried, false, JSON.stringify(got));
});

test("carry: a gate PR whose gate files are equal at both heads carries over a clean merge (GUARD)", { timeout: 120000 }, (t) => {
  const r = repo(t);
  r.put("scripts/ship/approval-carry.js", "// the PR's edit of the gate\n");
  const approved = r.commit("the PR edits the approval gate");
  r.publish(approved);
  r.onMain("main moves a file that is no gate file", { "src/app.js": "// app, moved\n" });
  const got = r.carry(r.publish(r.mergeIn()), { verdictShas: { card: approved, security: approved } });
  assert.equal(got.carried, true, JSON.stringify(got));
});

test("related: an unattended run closes a duplicate (same words, no step done) with a note naming the main, and leaves a non-duplicate for the report", { timeout: 120000 }, (t) => {
  const { inbox, story } = require("../helpers/inbox-work");
  const Related = require("../../scripts/story/related");
  const p = inbox(t, [story(1, { kind: "feature", level: "main", title: "Hook caller identity gaps dashboard colours é" }), story(2, { kind: "feature", title: "Hook caller identity refusals é" }),
    story(3, { kind: "feature", title: "Dashboard colours hook caller identity é, again" }), story(4, { kind: "feature", title: "Hook caller identity dashboard colours", steps: [{ id: 1, text: "x", type: "task", done: true }] })]);
  const store = p.store(), main = store.read().items.find((one) => one.id === 1), lines = [];
  const rows = Related.relatedOf(store, main);
  assert.deepEqual(rows.map((row) => [row.id, row.duplicate]).sort((a, b) => a[0] - b[0]), [[2, false], [3, true], [4, false]]);
  Related.applyDuplicates(store, main, rows, (line) => lines.push(line));
  const after = store.read().items;
  assert.equal(after.find((one) => one.id === 3).resolution?.kind, "duplicate", lines.join("\n"));
  assert.ok(after.find((one) => one.id === 3).log.some((one) => /duplicate of #1/.test(one.text)));
  assert.equal(after.find((one) => one.id === 2).resolution, undefined);
  assert.equal(after.find((one) => one.id === 4).resolution, undefined);
});

test("verb tier: a hook-blind agent call cannot borrow a main line: its own ';' or --force never opens the tier (the hook's cut mark is the only reason)", { timeout: 60000 }, (t) => {
  const dir = logDir(t);
  const was = process.env.CLAUDECODE; process.env.CLAUDECODE = "1"; t.after(() => { if (was === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = was; }); // inside Claude Code an unmatched owner verb falls to the window rule
  logCall(dir, { agent: "builder", agentId: "b-1", cmd: null, now: Date.now() - 5000 }); // a hook-blind agent line
  logCall(dir, { agent: null, cmd: storyText("trickster story set 7 --status ready"), now: Date.now() - 3000 });
  logCall(dir, { agent: null, cmd: storyText("trickster story batch add 5 --why plain"), now: Date.now() - 2000 });
  logCall(dir, { agent: null, cmd: storyText("trickster work set normal"), now: Date.now() - 1000 });
  for (const args of [["set", "7", "--status", "ready", ";", "--other", "x"], ["batch", "add", "5", "--why", "plain;", "--force", "9"], ["work", "set", "normal;x"], ["profile", "set", "a;b"]]) assert.equal(callerAgent(dir, Date.now(), args), "builder", args.join(" "));
});

test("verb tier: a cut mark opens the tier for its own verb only, never for an owner verb or a --force call", { timeout: 60000 }, (t) => {
  const dir = logDir(t);
  const was = process.env.CLAUDECODE; process.env.CLAUDECODE = "1"; t.after(() => { if (was === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = was; }); // inside Claude Code an unmatched owner verb falls to the window rule
  logCall(dir, { agent: "builder", agentId: "b-1", cmd: null, now: Date.now() - 5000 });
  logCall(dir, { agent: null, cmd: storyText("trickster work set normal"), cut: true, now: Date.now() - 2000 });
  logCall(dir, { agent: null, cmd: storyText("trickster story batch add 5 --why plain"), cut: true, now: Date.now() - 1000 });
  assert.equal(callerAgent(dir, Date.now(), ["batch", "add", "5", "--why", "plain; more"]), null);
  assert.equal(callerAgent(dir, Date.now(), ["batch", "add", "5", "--why", "plain; more", "--force"]), "builder");
  assert.equal(callerAgent(dir, Date.now(), ["work", "set", "normal;x"], undefined, true), "builder");
});

test("the hook marks a text it cut at CMD_MAX", { timeout: 60000 }, () => {
  const mark = {}; storyText(`trickster story batch add 5 --why ${"plain ".repeat(60)}`, () => true, mark);
  assert.equal(mark.cut, true);
  const none = {}; storyText("trickster story batch add 5 --why plain", () => true, none);
  assert.equal(none.cut, undefined);
});

test("related: a subset-title part story, a short title, a story with a PR, a hold or a running agent is never proposed as a duplicate", { timeout: 120000 }, (t) => {
  const { inbox, story } = require("../helpers/inbox-work");
  const Related = require("../../scripts/story/related");
  const same = "Dashboard colours filters pagination export é";
  const p = inbox(t, [story(1, { kind: "feature", level: "main", title: "Dashboard colours filters pagination export é" }), story(2, { kind: "feature", title: "Dashboard filters colours" }),
    story(3, { kind: "feature", title: same, link: { branch: "feature/3-x", pr: 9 } }), story(4, { kind: "feature", title: same, hold: { at: "2026-01-01T00:00:00.000Z", why: "wait" } }),
    story(5, { kind: "feature", title: same }), story(6, { kind: "feature", title: same })], { facts: [{ ts: "2026-10-01T09:00:00.000Z", story: "a-5", kind: "agent-started", by: "hook", data: { role: "builder" } }] });
  const store = p.store(), rows = Related.relatedOf(store, store.read().items.find((one) => one.id === 1));
  assert.deepEqual(rows.filter((row) => row.duplicate).map((row) => row.id), [6], JSON.stringify(rows.map((row) => [row.id, row.duplicate])));
});
