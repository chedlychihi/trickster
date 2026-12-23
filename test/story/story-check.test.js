// `trickster story check` (docs/specs/self-maintaining-stories.md Flow 8, Invariants; parts file, part 1): the
// invariant checker run through the CLI on a fixture list in a temp project, gh faked (TRICKSTER_GH); and `story log`
// / `story show --full` printing every log entry of an Inbox item; `--new` against the last check's snapshot, and the
// merge gate refusing a break new since it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { onPath } = require("../../scripts/install/analyse");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { shipping, read } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { addStory, setStory } = require("../../scripts/story/stories");

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const AT = new Date(Date.now() - 24 * 3600000).toISOString(); // recent: orchestrate declines Inbox items untouched for findings.inboxDays
const LONG = "Write the importer's retry so a dropped connection resumes from the last saved page, é ü, and the owner sees one line per resumed page, never a duplicate story or a lost step in the list";

/** A story as stories.json stores it */
const item = (id, title, fields = {}) => ({ id, title, details: "", kind: "feature", stage: "todo", needs: null, agent: null, link: null, steps: [],
  nextStep: 1, order: id, by: "you", addedAt: AT, updatedAt: AT, doneAt: null, closedBy: null, stageLog: [{ stage: "todo", at: AT, by: "you" }], log: [], ...fields });
const steps = (count) => Array.from({ length: count }, (_, at) => ({ id: at + 1, text: `Step ${at + 1} é`, done: false, at: AT, addedAt: AT, serves: 1 }));
const fact = (story, kind, data = {}, extra = {}) => ({ ts: AT, story: String(story), kind, by: "trickster", data, ...extra });
const pr = (number, state, branch) => ({ number, state, title: `PR ${number}`, headRefName: branch, baseRefName: "main", ...(state === "MERGED" ? { mergedAt: AT, closedAt: AT } : state === "CLOSED" ? { closedAt: AT } : {}) });

/** Each of the 7 invariants that can still break, broken once, by story #<n> for invariant n (invariant 2, a Done story with no record, cannot happen since #438 Fix 7: Done is a resolution or a merge, so #2 is clean); #9 a main at its cap with #10-#14 under it */
const BROKEN = {
  items: [
    item(1, "Merged not moved é", { stage: "merge", link: { pr: 101, branch: "feature/1-merged" } }),
    item(2, "Done without a merge ü", { stage: "done", doneAt: AT }),
    item(3, "Done with a stale needs line", { stage: "done", doneAt: AT, needs: "Merge PR #103 when it is green", link: { pr: 103, branch: "feature/3-merged" }, closedBy: { by: "merge", pr: 103 } }),
    item(4, "Eleven open steps", { steps: steps(11), nextStep: 12 }),
    item(5, "A step cut at 120", { steps: [{ id: 1, text: LONG.slice(0, 120), details: LONG, done: true, at: AT, addedAt: AT, serves: 1 }], nextStep: 2 }),
    item(6, "Tests fact by hand", { stage: "building" }),
    item(7, "Queued by the cap", { stage: "inbox", parent: 9, stageLog: [{ stage: "inbox", at: AT, by: "you" }] }),
    item(8, "Linked to a closed PR", { stage: "checks", link: { pr: 108, branch: "feature/8-closed" } }),
    item(9, "Main at its cap", { level: "main", doneWhen: ["the board reads true"] }),
    ...[10, 11].map((id) => item(id, `In flight ${id}`, { parent: 9, stage: "building" })),
    ...[12, 13, 14].map((id) => item(id, `Planned ${id}`, { parent: 9 })),
  ],
  facts: [fact(1, "pr", { pr: 101 }), fact(3, "pr", { pr: 103 }), fact(3, "merged", { pr: 103 }),
    fact(6, "tests-written", { branch: "feature/6-hand", commit: "abc1234", failing: 1 }, { by: "claude", via: "hand" })],
  prs: [pr(101, "MERGED", "feature/1-merged"), pr(103, "MERGED", "feature/3-merged"), pr(108, "CLOSED", "feature/8-closed")],
};

/** Nothing broken: a merged Done story with its record, a Done by --no-pr, steps under the limit, an open PR with its needs line */
const CLEAN = {
  items: [
    item(1, "Shipped é", { stage: "done", doneAt: AT, link: { pr: 201, branch: "feature/1-shipped" }, closedBy: { by: "merge", pr: 201 } }),
    item(2, "Planned with steps ü", { steps: [...steps(2).slice(0, 1), { ...steps(2)[1], done: true, doneBy: "you", doneAt: AT }], nextStep: 3 }),
    item(3, "Open PR", { stage: "building", needs: "Look at the pictures of PR #203", link: { pr: 203, branch: "feature/3-open" } }),
    item(4, "Docs only", { stage: "done", doneAt: AT, resolution: { kind: "done", reason: "docs only, no PR", by: "you", at: AT } }),
  ],
  facts: [fact(1, "pr", { pr: 201 }), fact(1, "merged", { pr: 201 }), fact(1, "tests-written", { branch: "feature/1-shipped", commit: "def5678", failing: 2 }, { by: "test-writer", via: "hook" }),
    fact(4, "resolved", { kind: "done", reason: "docs only, no PR" }, { by: "you" })],
  prs: [pr(201, "MERGED", "feature/1-shipped"), pr(203, "OPEN", "feature/3-open")],
};

/** A temp project holding a fixture list, its facts and its fake GitHub; check(args, { gh }) runs `story check` */
function checked(t, fixture) {
  const p = storyProject(t);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify({ version: 2, next: fixture.items.length + 1, items: fixture.items, foreign: [] }, null, 2));
  fs.writeFileSync(path.join(p.state, "facts.jsonl"), fixture.facts.map((one) => `${JSON.stringify(one)}\n`).join(""));
  const ghFile = path.join(p.dir, "gh prs.json");
  fs.writeFileSync(ghFile, JSON.stringify(fixture.prs));
  const bytes = () => ["stories.json", "facts.jsonl"].map((name) => fs.readFileSync(path.join(p.state, name), "utf8"));
  const run = (args, { gh = true } = {}) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^path$/i.test(key)));
    env.PATH = gh ? process.env.PATH ?? process.env.Path : withoutGh(path.join(p.dir, "git only"));
    Object.assign(env, gh ? { TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: ghFile } : { TRICKSTER_GH: "" });
    return spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  };
  return { ...p, bytes, story: run, check: (args = [], options) => run(["check", ...args], options) };
}

/** PATH with every folder holding a gh executable left out (git and the rest stay); a git that shared gh's folder
 * (Ubuntu's /usr/bin) is linked (else copied) into `spare`, a folder of its own */
function withoutGh(spare) {
  const dirs = String(process.env.PATH ?? process.env.Path ?? "").split(path.delimiter).filter(Boolean);
  const kept = dirs.filter((dir) => !["gh", "gh.exe", "gh.cmd"].some((name) => fs.existsSync(path.join(dir, name))));
  const git = onPath("git", { ...process.env, PATH: dirs.join(path.delimiter) });
  if (!git || onPath("git", { ...process.env, PATH: kept.join(path.delimiter) })) return kept.join(path.delimiter);
  const link = path.join(spare, path.basename(git));
  fs.mkdirSync(spare, { recursive: true });
  if (!fs.existsSync(link)) {
    try { fs.symlinkSync(git, link); } catch (error) { if (error.code !== "EPERM") throw error; fs.copyFileSync(git, link); } // EPERM: no symlink right (Windows)
  }
  return [spare, ...kept].join(path.delimiter);
}

const lines = (stdout) => String(stdout).split(/\r?\n/).filter((line) => line.trim());
const naming = (stdout, id) => lines(stdout).filter((line) => new RegExp(`#${id}\\b`).test(line));
/** Every { invariant, story } object anywhere in --json's data */
function breaksIn(data) {
  const found = [];
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") {
      if (Number.isInteger(Number(value.invariant)) && value.story !== undefined) found.push(`${Number(value.invariant)}:${String(value.story).replace(/^#/, "")}`);
      Object.values(value).forEach(walk);
    }
  };
  walk(data);
  return found.sort();
}

test("story check: each of the 7 reachable invariants broken once is one line naming its story and a fix command; exit 1; nothing written", (t) => {
  const p = checked(t, BROKEN);
  const before = p.bytes();
  const run = p.check();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  for (const id of [1, 3, 4, 5, 6, 7, 8]) {
    const named = naming(run.stdout, id);
    assert.equal(named.length, 1, `#${id}: one line\n${run.stdout}`);
    assert.match(named[0], /trickster \S+/, `#${id}: its fix command`);
  }
  for (const id of [2, 10, 11, 12, 13, 14]) assert.deepEqual(naming(run.stdout, id), [], `#${id} breaks nothing`);
  assert.deepEqual(p.bytes(), before, "the check never writes");
});

test("story check --json: the same breaks as data, invariant n on story #n", (t) => {
  const p = checked(t, BROKEN);
  const run = p.check(["--json"]);
  assert.equal(run.status, 1, run.stderr);
  let data;
  assert.doesNotThrow(() => { data = JSON.parse(run.stdout); }, `--json prints JSON: ${run.stdout}${run.stderr}`);
  assert.deepEqual(breaksIn(data),[1, 3, 4, 5, 6, 7, 8].map((n) => `${n}:${n}`).sort());
});

test("story check: a clean list prints one line 'story check: clean' and exits 0; nothing written", (t) => {
  const p = checked(t, CLEAN);
  const before = p.bytes();
  const run = p.check();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(lines(run.stdout), ["story check: clean"]);
  assert.deepEqual(p.bytes(), before);
});

test("story check without gh on PATH: invariant 8 skipped with its reason, the other 5 still reported (invariant 1 needs gh: no merged fact is left open)", (t) => {
  const p = checked(t, BROKEN);
  const run = p.check([], { gh: false });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.ok(lines(run.stdout + run.stderr).some((line) => /\b8\b/.test(line) && /skip/i.test(line) && /\bgh\b/.test(line)), `invariant 8 skipped, naming gh\n${run.stdout}`);
  for (const id of [3, 4, 5, 6, 7]) assert.equal(naming(run.stdout, id).length, 1, `#${id} still checked\n${run.stdout}`);
  assert.deepEqual(naming(run.stdout, 1), [], "a merge seen only by gh is not judged without gh");
  assert.deepEqual(naming(run.stdout, 8), [], "the closed PR is not judged without gh");
});

/** A story with eleven open steps: an invariant 4 break added to a list */
const addBreak = (file, id) => {
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items.push(item(id, `New break ${id} é`, { steps: steps(11), nextStep: 12 }));
  list.next = id + 1;
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
};

test("story check --new: only a break added since the last check's snapshot is reported", (t) => {
  const p = checked(t, BROKEN);
  assert.equal(p.check().status, 1, "the snapshot: the 7 known breaks");
  let run = p.check(["--new"]);
  assert.equal(run.status, 0, `nothing new\n${run.stdout}${run.stderr}`);
  for (const id of [1, 3, 4, 5, 6, 7, 8]) assert.deepEqual(naming(run.stdout, id), [], `#${id} is known`);
  addBreak(path.join(p.state, "stories.json"), 15);
  run = p.check(["--new"]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(naming(run.stdout, 15).length, 1, `the new break named\n${run.stdout}`);
  for (const id of [1, 3, 4, 5, 6, 7, 8]) assert.deepEqual(naming(run.stdout, id), [], `#${id} is not new`);
});

/** stories.json rewritten through fn(list) (a hand edit, as the owner or an old writer leaves it) */
const editList = (file, fn) => fs.writeFileSync(file, JSON.stringify(fn(JSON.parse(fs.readFileSync(file, "utf8"))), null, 2));
const withSteps = (id, stepList) => (list) => ({ ...list, items: list.items.map((one) => (one.id === id ? { ...one, steps: stepList, nextStep: stepList.length + 1 } : one)) });

/** A shipping project whose story #1 is linked to the shipped PR #1 on feature/x, with its tests-written fact */
function shippedStory(t) {
  const p = shipping(t); const store = openStore(p.wt);
  store.change((list) => addStory(list, { title: "Gate chore", kind: "chore" }));
  p.commit("A/input.txt", "implemented"); assert.equal(p.run("ship", p.args).status, 0);
  store.change((list) => setStory(list, 1, { pr: 1, branch: "feature/x" }));
  store.record({ story: "1", kind: "tests-written", by: "test-writer", data: { commit: "abc1234", branch: "feature/x", failing: 1 } });
  return { p, store, snapshot: path.join(store.dir, "check-snapshot.json") };
}

test("trickster merge refuses a break new on the merging PR's own story, and merges with 'story check: clean' once it is gone", (t) => {
  const { p, store } = shippedStory(t);
  const snapshot = p.run("story", ["check"]);
  assert.equal(snapshot.status, 0, snapshot.stdout + snapshot.stderr);
  editList(store.file, withSteps(1, steps(11)));
  let run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, `refused on the new break\n${run.stdout}${run.stderr}`);
  assert.match(run.stdout + run.stderr, /#1\b/);
  assert.equal(read(p.file)[0].state, "OPEN", "nothing merged");
  editList(store.file, withSteps(1, steps(2).map((step) => ({ ...step, done: true }))));
  run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /story check: clean/);
});

test("trickster merge with no snapshot yet saves today's breaks as the snapshot and passes", (t) => {
  const { p, store, snapshot } = shippedStory(t);
  addBreak(store.file, 2);
  assert.equal(fs.existsSync(snapshot), false, "no check ran yet");
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, `an existing break never blocks a fresh install\n${run.stdout}${run.stderr}`);
  assert.ok(fs.existsSync(snapshot), "the gate saved today's state as the snapshot");
});

test("two merges in a row: the first leaves its worktree and a long step, other stories drift, and the second still merges", (t) => {
  const { p, store, snapshot } = shippedStory(t);
  editList(store.file, withSteps(1, [{ id: 1, text: LONG.slice(0, 120), details: LONG, done: true, at: AT, addedAt: AT, serves: 1 }]));
  let run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(fs.existsSync(snapshot), "refreshed after the merge");
  editList(store.file, (list) => ({ ...list, items: list.items.map((one) => (one.id === 1 ? { ...one, link: null } : one)) }));
  addBreak(store.file, 2); // #1 is repaired (one PR): the second PR is its own story; the break is drift it does not touch
  p.commit("A/input.txt", "second change"); assert.equal(p.run("ship", p.args).status, 0); run = p.run("merge", ["2"]);
  assert.equal(run.status, 0, `the leftover worktree, the long step and the drift never block\n${run.stdout}${run.stderr}`);
});

test("session start (story orchestrate, run by the welcome hook) saves the snapshot and puts the count in Needs you, never a block; clean prints 'story check: clean'", (t) => {
  const p = checked(t, BROKEN);
  const snapshot = path.join(p.state, "check-snapshot.json");
  let run = p.story(["orchestrate"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(fs.existsSync(snapshot), "the session start saved the snapshot");
  const out = lines(run.stdout);
  assert.ok(out.some((line) => /Needs you/.test(line) && /\b7\b/.test(line) && /trickster story check/.test(line)), `the count and the command under Needs you\n${run.stdout}`);
  assert.deepEqual(out.filter((line) => /^- \[\d\] .*\(#\d+\)/.test(line)), [], "not every break line");
  assert.equal(p.check(["--new"]).status, 0, "the saved snapshot holds today's breaks");
  run = checked(t, CLEAN).story(["orchestrate"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(lines(run.stdout).includes("story check: clean"), run.stdout);
});

test("story check: a forced fact is listed after the invariants; an old agent fact without via is no break", (t) => {
  const p = checked(t, { ...CLEAN, facts: [...CLEAN.facts, fact(2, "tests-written", { branch: "feature/2-old", commit: "0123abc", failing: 1 }, { by: "test-writer" })] });
  p.ok("set", "3", "--agent", "builder", "--force", "the owner moved it by hand é");
  const run = p.check();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const out = lines(run.stdout);
  const clean = out.findIndex((line) => /story check: clean/.test(line));
  const forced = out.findIndex((line) => line.includes("the owner moved it by hand é"));
  assert.ok(clean >= 0 && forced > clean, `the forced fact after the invariants\n${run.stdout}`);
  assert.deepEqual(naming(run.stdout, 2), [], "a fact from before the migration (no via) is exempt from invariant 6");
});

test("story log and story show --full print every log entry of an Inbox item", (t) => {
  const p = storyProject(t);
  p.ok("idea", "An idea with decisions é", "--why", "Why and what");
  const id = p.id("An idea with decisions é");
  const texts = [1, 2, 3, 4].map((n) => `Decision ${n} ü: ${"the owner chose the smaller board and keeps the Inbox as it is ".repeat(4)}end ${n}`);
  for (const text of texts) p.ok("log", String(id), "--kind", "decision", "--source", "owner 28-11", text); // #313: a decision names its source
  const log = p.ok("log", String(id));
  for (const text of texts) assert.ok(log.includes(text.slice(0, 40)), `story log prints: ${text.slice(0, 40)}\n${log}`);
  const full = p.ok("show", String(id), "--full");
  for (const text of texts) assert.ok(full.includes(text), `story show --full prints whole: ${text.slice(0, 40)}\n${full}`);
});
