// `trickster story look-shown <id>` (#962, docs/features/screen-work.md, Test plan "story-look-shown"): the one writer of
// "the pictures were shown": one look-asked fact (never a look-shown kind) with data.shownAt, the story's picture labels and
// the head of the checkout it runs in (#1493: with the look step off, the pictures go after the merge); labels bounded to 20 of 80 characters; an empty list for a story with no pictures;
// a re-ask keeps the stage look and shows once; a subagent is refused. Choice the spec leaves open: the labels are read from
// the story's stored pictures (what the check or `story picture --label` put there).
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { ready } = require("../helpers/own-start");
const { serve, ask, json } = require("../helpers/dashboard-live");
const { appendFact } = require("../../scripts/story/facts");
const { openStore } = require("../../scripts/story/store");

const PR_HEAD = "d".repeat(40); // never the head of any checkout of the fixture: the ask must name the PR's

function project(t, labels = [], { pr = true, ui = { lookStep: true, uxReviewer: false }, work } = {}) {
  const gh = path.join(require("node:os").tmpdir(), `look-shown-gh-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(gh, JSON.stringify(pr ? [{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: PR_HEAD, baseRefName: "main" }] : []));
  t.after(() => fs.rmSync(gh, { force: true }));
  // uxReviewer off: these tests are about the ask; the check before it is test/story/try-out.test.js (#1228)
  const p = storyProject(t, { ...(ui ? { ui } : {}), ...(work ? { work } : {}) }, { TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh.js"), FAKE_GH_FILE: gh });
  p.ok("add", "Cart é"); p.ok("set", "1", "--branch", "feature/x");
  p.runIn = (cwd, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, pictures: labels.map((label) => ({ label, path: `${label.slice(0, 20)}.png`, by: "claude", at: new Date().toISOString() })) })) } }));
  p.asks = () => p.facts().filter((fact) => fact.kind === "look-asked");
  return p;
}

test("one look-asked fact: shownAt from its own clock, the labels only, the checkout's head; the story is in its look", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /cart", "after /cart"]);
  const before = Date.now();
  const done = p.run("look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  const asks = p.asks(); assert.equal(asks.length, 1);
  assert.equal(p.facts().filter((fact) => fact.kind === "look-shown").length, 0, "there is no look-shown fact kind");
  const { data } = asks[0];
  assert.ok(Date.parse(data.shownAt) >= before - 1000 && Date.parse(data.shownAt) <= Date.now() + 1000, data.shownAt);
  assert.deepEqual(data.pictures, ["after /cart", "before /cart"], "newest first (#1086 value 2)");
  assert.equal(data.head, PR_HEAD, "the PR head, never the checkout's HEAD"); assert.equal(data.pr, 1);
  assert.equal(p.item(1).stage, "look");
});

test("at most 20 labels of at most 80 characters", { timeout: 60000 }, (t) => {
  const p = project(t, Array.from({ length: 25 }, (_, at) => `${String(at).padStart(2, "0")} ${"x".repeat(100)}`));
  assert.equal(p.run("look-shown", "1").status, 0);
  const { pictures } = p.asks()[0].data;
  assert.equal(pictures.length, 20);
  for (const label of pictures) assert.ok([...label].length <= 80, label);
});

test("a story with no pictures: an empty list, and the ask is still written", { timeout: 60000 }, (t) => {
  const p = project(t);
  assert.equal(p.run("look-shown", "1").status, 0);
  const [ask] = p.asks(); assert.deepEqual(ask.data.pictures, []); assert.ok(Date.parse(ask.data.shownAt) > 0);
  assert.equal(p.item(1).stage, "look");
});

test("a re-ask keeps the stage look and shows it once: one entry in its history, one needs line", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /"]);
  assert.equal(p.run("look-shown", "1").status, 0); assert.equal(p.run("look-shown", "1").status, 0);
  assert.equal(p.asks().length, 2);
  const item = p.item(1);
  assert.equal(item.stage, "look");
  assert.equal(item.history.filter((entry) => entry.stage === "look").length, 1);
  assert.equal(String(item.needs || "").split("\n").filter((line) => /your look/.test(line)).length, 1, item.needs);
  const { displayOf } = require("../../scripts/story/history");
  assert.equal(displayOf("merge", p.facts()), "look");
});

test("a subagent is refused and writes nothing; so is an unknown story", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /"]);
  const agent = spawnSync(process.execPath, [CLI, "story", "look-shown", "1"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(agent.status, 1, agent.stdout); assert.deepEqual(p.asks(), []);
  assert.equal(p.run("look-shown", "99").status, 1); assert.deepEqual(p.asks(), []);
  assert.equal(p.run("look-shown").status, 1);
  for (const refusal of [agent.stderr, p.run("look-shown", "99").stderr, p.run("look-shown").stderr]) assert.doesNotMatch(refusal, /unknown command/, "a refusal of the command, not a missing command");
  assert.equal(p.run("look-shown", "1").status, 0, "the main conversation's own call works");
  assert.equal(p.asks().length, 1);
});

test("run from the main checkout (not the PR's worktree) the ask still names the PR head", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /"]);
  const done = p.runIn(p.main, "look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.asks()[0].data.head, PR_HEAD);
});

// #1328 (docs/features/screen-work.md): the pictures may be shown before the PR
test("a story with no PR: the ask names the branch's head and the needs line names the branch", { timeout: 120000 }, (t) => {
  const p = project(t, ["before /"], { pr: false });
  const done = p.runIn(p.main, "look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  const [{ data }] = p.asks();
  assert.equal(data.head, gitIn(p.wt, "rev-parse", "refs/heads/feature/x").trim());
  assert.equal(data.pr, null);
  assert.match(p.item(1).needs, /your look: branch feature\/x, then a "Look OK" step/);
});

test("no PR and no branch, or GitHub not readable (which is not \"no PR\"): refused, no ask recorded", { timeout: 120000 }, (t) => {
  const none = project(t, ["before /"], { pr: false });
  none.ok("add", "No branch é");
  const bare = none.run("look-shown", "2");
  assert.equal(bare.status, 1, bare.stdout); assert.match(bare.stderr, /branch/i); assert.deepEqual(none.asks(), []);
  const offline = spawnSync(process.execPath, [CLI, "story", "look-shown", "1"], { cwd: none.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...none.env, FAKE_GH_DOWN: "1" } });
  assert.equal(offline.status, 1, offline.stdout); assert.doesNotMatch(offline.stderr, /no open PR/i); assert.deepEqual(none.asks(), []);
});

test("a PR head that cannot be read: refused in a plain sentence, no ask recorded", { timeout: 60000 }, (t) => {
  const down = project(t, ["before /"]);
  fs.writeFileSync(down.env.FAKE_GH_FILE, JSON.stringify([{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: "not a sha", baseRefName: "main" }])); // GitHub answers no usable head
  const bad = spawnSync(process.execPath, [CLI, "story", "look-shown", "1"], { cwd: down.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...down.env } });
  assert.equal(bad.status, 1, bad.stdout); assert.match(bad.stderr, /PR head/i); assert.deepEqual(down.asks(), []);
});

// #1493 (docs/specs/screens-get-simpler.md), journeys look-off and freed
const OFF = { lookStep: false, uxReviewer: false };
const LINE = /\(#1\): merged, send its pictures, ask nothing: trickster story look-shown 1\b/;
const AFTER = ["before /cart", "After: cart"];
const T = { timeout: 180000 };

/** `trickster next` as the main conversation */
function next(p) {
  const done = spawnSync(process.execPath, [CLI, "next"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "", CLAUDE_CODE_SESSION_ID: "s1" } });
  assert.equal(done.status, 0, done.stderr);
  return done.stdout;
}
/** The merged fact as the merge tool or the watcher writes it, `minutes` ago */
function merged(p, { pr = 1, files = "work", minutes = 0 } = {}) {
  appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "merged", by: "watcher", data: { pr, sha: "e".repeat(40), files, branch: "feature/x" } }, Date.now() - minutes * 60000);
  assert.ok(!openStore(p.main).reconcile().error);
}
const sent = (p) => p.facts().filter((fact) => fact.kind === "pictures-sent");
/** The look step changed in the project's config, in both checkouts */
function setUi(p, ui) {
  for (const root of [p.main, p.wt]) {
    const file = path.join(root, "trickster.config.json");
    const { ui: old, ...raw } = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify(ui ? { ...raw, ui } : raw));
  }
}

test("step off, or no ui: look-shown before the merge is refused with what to do instead, and writes no fact", T, (t) => {
  for (const ui of [OFF, null]) {
    const p = project(t, AFTER, { ui });
    const done = p.run("look-shown", "1");
    assert.equal(done.status, 1, done.stdout);
    assert.match(done.stderr, /the look step is off \(ui\.lookStep\): ask nothing; send the pictures after the merge/);
    assert.deepEqual(p.facts().filter((fact) => ["look-asked", "pictures-sent"].includes(fact.kind)), []);
  }
});

test("a merge the watcher reads from GitHub is named by next until look-shown records the pictures as sent", T, (t) => {
  const p = project(t, AFTER, { ui: OFF });
  assert.doesNotMatch(next(p), /send its pictures/);
  const at = new Date().toISOString();
  fs.writeFileSync(p.env.FAKE_GH_FILE, JSON.stringify([{ number: 1, state: "MERGED", title: "Cart é", headRefName: "feature/x", headRefOid: PR_HEAD, baseRefName: "main", mergedAt: at, closedAt: at }]));
  const read = require("../../scripts/story/watcher").tick(openStore(p.main), { pr: 1, env: { ...process.env, ...p.env }, cwd: p.main });
  assert.equal(read.recorded, 1, JSON.stringify(read));
  assert.match(next(p), LINE);
  const done = p.runIn(p.main, "look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /\b2\b/, "the count of pictures");
  assert.equal(sent(p).length, 1);
  assert.deepEqual(p.facts().filter((fact) => fact.kind === "look-asked"), []);
  assert.doesNotMatch(next(p), /send its pictures/);
});

test("a merge by trickster merge prints nothing about pictures; next names them", { timeout: 400000 }, (t) => {
  const p = ready(t, { on: false, extra: { ui: { ...OFF, files: ["web/**"] } } });
  const store = openStore(p.main);
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, pictures: [{ label: "After: cart", path: "after.png", by: "claude", at: new Date().toISOString() }] })) } }));
  p.next(); // the first read by this version
  p.approved();
  const done = p.run("merge", ["1"], { env: { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
  assert.equal(done.status, 0, p.say(done));
  assert.doesNotMatch(p.say(done), /send its pictures|look-shown/);
  assert.match(p.next(), LINE);
});

for (const [name, options] of [["with the recap on ask", { ui: OFF, work: { profiles: { normal: { recap: "ask" } } } }], ["in a project with no ui", { ui: null }]]) {
  test(`the pictures line comes ${name}`, T, (t) => {
    const p = project(t, AFTER, options);
    next(p);
    merged(p);
    assert.match(next(p), LINE);
  });
}

test("a story merged again after its pictures were sent is named again", T, (t) => {
  const p = project(t, AFTER, { ui: OFF });
  next(p);
  merged(p, { minutes: 0 });
  assert.match(next(p), LINE);
  assert.equal(p.run("look-shown", "1").status, 0);
  assert.doesNotMatch(next(p), /send its pictures/);
  merged(p, { pr: 2 });
  assert.match(next(p), LINE);
});

test("no pictures line: no After: picture, the step on, a specs-only merge, a merge from before the first read or older than the run log", T, (t) => {
  const silent = (name, p) => assert.doesNotMatch(next(p), /send its pictures/, name);
  const after = (name, labels, options, fact) => {
    const p = project(t, labels, options);
    next(p);
    merged(p, fact);
    silent(name, p);
    return p;
  };
  after("no After: picture", ["before /cart", "Target: cart"], { ui: OFF });
  after("the step on", AFTER, {});
  after("a specs-only merge", AFTER, { ui: OFF }, { files: "specs" });

  const early = project(t, AFTER, { ui: OFF });
  merged(early, { minutes: 1 });
  silent("merged before the first read", early);

  // an older version's start mark is not the first read by this one
  const old = project(t, AFTER, { ui: OFF });
  fs.mkdirSync(old.state, { recursive: true });
  fs.writeFileSync(path.join(old.state, "merge-state.json"), JSON.stringify({ since: new Date(Date.now() - 10 * 86400000).toISOString() }));
  merged(old, { minutes: 24 * 60 });
  silent("merged before the update, after an older start mark", old);

  // state.retentionDays is 30: the first read 60 days ago, the merge 40
  const stale = project(t, AFTER, { ui: OFF });
  next(stale);
  const mark = path.join(stale.state, "merge-state.json");
  if (fs.existsSync(mark)) fs.writeFileSync(mark, fs.readFileSync(mark, "utf8").replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, new Date(Date.now() - 60 * 86400000).toISOString()));
  merged(stale, { minutes: 40 * 24 * 60 });
  silent("older than state.retentionDays", stale);
});

/** story #1 waiting for the owner's look, asked while the step was on */
function waiting(t) {
  const p = project(t, AFTER);
  assert.equal(p.run("look-shown", "1").status, 0);
  assert.equal(p.item(1).stage, "look", "fixture: it waits for the look");
  return p;
}
const waitsForLook = (p) => {
  const store = openStore(p.main);
  const list = store.read(), [item] = list.items;
  const { needsLines } = require("../../scripts/story/needs-you");
  return {
    stage: item.stage === "look",
    needs: /your look/.test(item.needs || ""),
    needsYou: needsLines(list, store.facts?.() ?? []).some((line) => line.source === "look" || /your look/.test(line.text)),
    autoMerge: Boolean(require("../../scripts/story/steps-merge").keysOf(store, item, PR_HEAD, 1).waitingOnUser),
  };
};
const FREE = { stage: false, needs: false, needsYou: false, autoMerge: false };

for (const [name, ui] of [["the step turned off", OFF], ["ui taken out of the config", null]]) {
  test(`${name} frees a story that waits for a look: not at look, no needs line, nothing for the merge to wait on`, T, (t) => {
    const p = waiting(t);
    setUi(p, ui);
    assert.deepEqual(waitsForLook(p), FREE);
  });
}

test("a freed story leaves the dashboard's needs list and its look column", T, async (t) => {
  const p = waiting(t);
  setUi(p, OFF);
  const body = json(await ask(await serve(t, p.main), "/api/state"));
  assert.deepEqual(body.status.needsList.filter((row) => row.id === 1 && ["look", "question"].includes(row.kind)), []);
  assert.notEqual(body.views[1].stage, "look");
});

test("freeing drops the look line only, another question stays; the step on again waits as before", T, (t) => {
  const p = waiting(t);
  openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, needs: `${item.needs}\nWhich colour é?` })) } }));
  setUi(p, OFF);
  assert.equal(p.item(1).needs, "Which colour é?");
  setUi(p, { lookStep: true, uxReviewer: false });
  assert.equal(p.item(1).stage, "look");
  assert.match(p.item(1).needs, /your look/);
});
