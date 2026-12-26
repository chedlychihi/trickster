// #1351 part A (docs/specs/merge-cleanup-loop.md, values 1 to 3): journeys handoffs-kept and sweep-retries 1 to 3.
// Value 4 (locks, deleted files): merge-cleanup-loop-lock.test.js. Temp repositories with a bare remote and the fake gh only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { read, put } = require("../helpers/ship");
const { J } = require("../helpers/own-cleanup");
const { sweeping, hoursAgo } = require("../helpers/own-sweep");
const { dropFolder } = require("../../scripts/story/worktree-do");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const LIMIT = { timeout: 120000 };
const HANDOFFS = ".trickster/handoffs";
const HELD = [{ role: "builder", job: "#1 PR 1 change", since: hoursAgo(1) }];
const copied = (t, opts = {}) => sweeping(t, { template: tpls, ...opts });
const say = (p, run) => assert.equal(run.status, 0, p.say(run));
const ignore = (p, ...names) => fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), `${names.join("\n")}\n`);
const write = (folder, file, text) => put(folder, file, text);
const text = (folder, file) => fs.readFileSync(path.join(folder, file), "utf8");
const record = (p) => { try { return fs.readFileSync(path.join(p.state, "cleanup-kept.json"), "utf8"); } catch (error) { if (error.code === "ENOENT") return ""; throw error; } };
const ready = (p) => { p.mergedOn(1); p.age(); };

// journey handoffs-kept
const ROUTES = {
  merge: (p) => p.run("merge", ["1"]),
  sweep: (p) => { ready(p); return p.sweep(); },
  "worktree remove": (p) => { ready(p); return p.run("worktree", ["remove", "1"]); },
};
for (const [route, go] of Object.entries(ROUTES)) {
  test(`${route}: the story folder's hand-off is in the main folder before the folder goes, never over one`, LIMIT, (t) => {
    const p = copied(t);
    ignore(p, ".trickster/");
    write(p.main, `${HANDOFFS}/1-builder.md`, "round one\n");
    write(p.tree, `${HANDOFFS}/1-builder.md`, "round two\n");
    const run = go(p);
    say(p, run);
    assert.equal(fs.existsSync(p.tree), false, p.say(run));
    assert.equal(text(p.main, `${HANDOFFS}/1-builder.md`), "round one\n");
    assert.equal(text(p.main, `${HANDOFFS}/1-builder-2.md`), "round two\n");
    assert.match(run.stdout, /Moved \.trickster\/handoffs\/1-builder\.md to [^\n]*1-builder-2\.md/);
  });
}

test("merge: reports in other profiles' folders and in `handoff` at the top, in any letter case, move into the main hand-off folder", LIMIT, (t) => {
  const p = copied(t, { config: { work: { profiles: { night: { handoffDir: "reports é/night" }, light: { handoffDir: "./reports/light" } } } } });
  const onDisk = "Reports E\u0301"; // the config has it in small letters and composed
  ignore(p, `${onDisk}/`, "reports/", "Handoff/", "undefined/", ".trickster/");
  write(p.tree, "undefined/cache.txt", "no hand-off\n"); write(p.tree, `${onDisk}/night/1-night.md`, "night\n");
  write(p.tree, "reports/light/1-light.md", "light\n");
  write(p.tree, "Handoff/1-codex.md", "codex\n");
  write(p.tree, ".trickster/Handoffs/1-builder.md", "builder\n");
  const run = p.run("merge", ["1"]);
  say(p, run);
  assert.equal(fs.existsSync(p.tree), false, p.say(run));
  for (const name of ["night", "light", "codex", "builder"]) assert.equal(text(p.main, `${HANDOFFS}/1-${name}.md`), `${name}\n`, name);
  assert.equal(fs.existsSync(path.join(p.main, HANDOFFS, "cache.txt")), false, "no source is named `undefined`");
});

test("merge: a hand-off that cannot be moved keeps the folder, the hand-off and the local branch; a later sweep takes them", LIMIT, (t) => {
  const p = copied(t);
  ignore(p, ".trickster/");
  write(p.tree, `${HANDOFFS}/1-builder.md`, "findings\n");
  write(p.main, HANDOFFS, "a file where the folder belongs\n");
  const run = p.run("merge", ["1"]);
  say(p, run);
  assert.equal(text(p.tree, `${HANDOFFS}/1-builder.md`), "findings\n", p.say(run));
  assert.ok(p.branches().includes("feature/pr1"), p.say(run));
  assert.match(run.stdout, /^Kept #1: [^\n]*1-builder\.md could not be moved/m);
  fs.rmSync(path.join(p.main, HANDOFFS));
  p.age();
  const swept = p.sweep();
  say(p, swept);
  assert.equal(fs.existsSync(p.tree), false, p.say(swept));
  assert.equal(text(p.main, `${HANDOFFS}/1-builder.md`), "findings\n");
});

// journey sweep-retries: the dev channel's Version commit leaves the local branch one commit behind the merged head
/** a merge that kept the folder for a listed agent → p with .head (merged) and .from */
function kept(t, config) {
  const p = copied(t, { dev: true, config });
  p.listAgents(HELD);
  const run = p.run("merge", ["1"]);
  say(p, run);
  assert.match(run.stdout, /^Kept #1: [^\n]*an agent works on it/m);
  p.head = p.merges()[0].head;
  p.from = p.git("rev-parse", "feature/pr1").trim();
  assert.notEqual(p.head, p.from, "one commit behind");
  p.listAgents([]);
  return p;
}
// the GitHub branch is not asserted: a merge that keeps the folder for an agent already deleted it
const untouched = (p, run) => {
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")), p.say(run));
  assert.ok(p.branches().includes("feature/pr1"), p.say(run));
};
const writeRecords = (p, ...list) => put(p.state, "cleanup-kept.json", J(list));
/** what a merge that kept the folder leaves, written by hand: PR 1 merged at a head the local branch is one commit behind, and its record */
function recorded(t, config) {
  const p = copied(t, { config });
  p.from = p.heads[0];
  p.head = p.teammate(1);
  put(p.dir, "github.json", J(read(p.file).map((pr) => ({ ...pr, state: "MERGED", headRefOid: p.head }))));
  p.remoteGit("update-ref", "refs/heads/main", p.head);
  writeRecords(p, { story: 1, pr: 1, head: p.head, from: p.from });
  return p;
}

test("sweep: what the merge kept for a listed agent goes once the agent is gone, and so does the record", LIMIT, (t) => {
  const p = kept(t);
  assert.ok(record(p).includes(p.head) && record(p).includes(p.from), "the merge recorded head and from");
  p.age();
  const run = p.sweep();
  say(p, run);
  p.gone();
  assert.ok(!record(p).includes(p.head), record(p));
});

test("sweep, cleanup local: the record goes with the folder and local branch; the GitHub branch does not count", LIMIT, (t) => {
  const p = recorded(t, { work: { profiles: { normal: { cleanup: "local" } } } });
  assert.ok(record(p).includes(p.head), "recorded");
  p.age();
  const run = p.sweep();
  say(p, run);
  assert.equal(fs.existsSync(p.tree), false, p.say(run));
  assert.ok(!p.branches().includes("feature/pr1") && p.remoteBranches().includes("feature/pr1"), p.say(run));
  assert.ok(!record(p).includes(p.head), record(p));
});

test("sweep: without a record the same folder stays, its local branch having moved", LIMIT, (t) => {
  const p = recorded(t);
  fs.rmSync(path.join(p.state, "cleanup-kept.json"), { force: true });
  p.age();
  const run = p.sweep();
  say(p, run);
  untouched(p, run);
  assert.match(run.stdout, /local branch moved since the merge/);
});

test("sweep: a recorded story with a file changed within 2 hours stays", LIMIT, (t) => {
  const p = recorded(t);
  p.age();
  fs.utimesSync(path.join(p.tree, "A", "pr1.txt"), new Date(), new Date());
  const run = p.sweep();
  say(p, run);
  untouched(p, run);
  assert.match(run.stdout, /changed in the last 2 hours/);
});

test("sweep: a recorded story with a commit made after the merge stays", LIMIT, (t) => {
  const p = recorded(t);
  gitIn(p.tree, "commit", "--allow-empty", "-qm", "late work");
  p.age();
  const run = p.sweep();
  say(p, run);
  untouched(p, run);
  assert.match(run.stdout, /local branch moved since the merge/);
});

test("sweep: the record's allowance holds only while GitHub's merged head is the recorded one", LIMIT, (t) => {
  const p = recorded(t);
  put(p.dir, "github.json", J(read(p.file).map((pr) => ({ ...pr, headRefOid: p.base }))));
  p.age();
  const run = p.sweep();
  say(p, run);
  untouched(p, run);
});

test("sweep --dry-run: names what would go for a recorded story, removes nothing, keeps the record", LIMIT, (t) => {
  const p = recorded(t);
  p.age();
  const before = record(p);
  const run = p.sweep("--dry-run");
  say(p, run);
  assert.match(run.stdout, /^worktrees: 1 removed/m);
  untouched(p, run);
  assert.equal(record(p), before);
});

test("sweep: a record for another PR than the story's linked one is dropped and the merged folder goes", LIMIT, (t) => {
  const p = copied(t);
  ready(p);
  writeRecords(p, { story: 1, pr: 99, head: p.base, from: p.base });
  const run = p.sweep();
  say(p, run);
  p.gone();
  assert.equal(record(p), "");
});

test("sweep: a record goes when nothing of its story is left, though its PR is not merged or the story left the list", LIMIT, (t) => {
  const p = copied(t, { worktree: false });
  p.git("branch", "-q", "-D", "feature/pr1");
  p.remoteGit("update-ref", "-d", "refs/heads/feature/pr1");
  p.git("update-ref", "-d", "refs/remotes/origin/feature/pr1");
  writeRecords(p, { story: 1, pr: 1, head: p.base, from: p.base }, { story: 42, pr: 7, head: p.base, from: p.base });
  const run = p.sweep();
  say(p, run);
  assert.equal(record(p), "", p.say(run));
});

test("sweep: an unreadable record is named, with the word that it may be deleted", LIMIT, (t) => {
  const p = copied(t);
  ready(p);
  put(p.state, "cleanup-kept.json", "{");
  const run = p.sweep();
  say(p, run);
  assert.ok(fs.existsSync(p.tree), p.say(run));
  assert.match(run.stdout, /cleanup-kept\.json \(it may be deleted\)/);
});

// in this process, so that a write can land between the copy and the removal
for (const [name, late] of [["a hand-off written after its copy", "1-builder.md"], ["a new hand-off written after the listing", "1-late.md"]]) {
  test(`removal: ${name} keeps the folder and the report`, LIMIT, (t) => {
    const p = copied(t);
    ignore(p, ".trickster/");
    write(p.tree, `${HANDOFFS}/1-builder.md`, "findings\n");
    const real = fs.copyFileSync;
    t.after(() => { fs.copyFileSync = real; });
    fs.copyFileSync = (...args) => { real(...args); fs.appendFileSync(path.join(p.tree, HANDOFFS, late), "late\n"); };
    assert.throws(() => dropFolder({ root: p.main, config: {} }, p.main, p.tree), /nothing was removed|was written/);
    assert.match(text(p.tree, `${HANDOFFS}/${late}`), /late/);
  });
}

test("merge with cleanup off: nothing removed, no record", LIMIT, (t) => {
  const p = copied(t, { config: { work: { profiles: { normal: { cleanup: "off" } } } } });
  say(p, p.run("merge", ["1"]));
  assert.ok(fs.existsSync(p.tree));
  assert.equal(record(p), "");
});

/** a preload for the CLI children: each `git worktree add|remove` start with its time limit and whether a record stood */
function watchGit(p) {
  const preload = path.join(p.dir, "watch git.js"), log = path.join(p.dir, "watched.log");
  fs.writeFileSync(preload, `const cp = require("node:child_process"), fs = require("node:fs"), real = cp.execFileSync;
cp.execFileSync = function (file, args, options) {
  if (Array.isArray(args) && args[0] === "worktree" && /^(add|remove)$/.test(args[1])) fs.appendFileSync(${J(log)}, JSON.stringify({ verb: args[1], of: args.slice(2).join(" "), timeout: options?.timeout, recorded: fs.existsSync(${J(path.join(p.state, "cleanup-kept.json"))}) }) + "\\n");
  return real.apply(this, arguments);
};
`);
  p.env.NODE_OPTIONS = `${p.env.NODE_OPTIONS || ""} --require ${J(preload.replace(/\\/g, "/"))}`.trim();
  return () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map(JSON.parse)
    .filter((one) => /story é|trees é/.test(one.of)); // the story's own folders, not the gate's
}

test("git worktree add (also a review copy) and remove get 10 minutes; the merge records before it removes and leaves no record", LIMIT, (t) => {
  const p = copied(t, { worktree: false });
  const seen = watchGit(p), sha = p.git("rev-parse", "feature/pr1").trim();
  say(p, p.run("worktree", ["add", "1", "--review", sha, "--as", "card-reviewer"]));
  say(p, p.run("worktree", ["add", "1", "--at", p.tree]));
  say(p, p.run("merge", ["1"]));
  assert.deepEqual(seen().map((one) => [one.verb, one.timeout]), [["add", 600000], ["add", 600000], ["remove", 600000]]);
  assert.equal(seen().at(-1).recorded, true, "a crash during the removal leaves the record");
  assert.equal(record(p).includes(sha), false, "nothing left, no record");
});

