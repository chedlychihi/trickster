// Story #1396 part A (docs/specs/tidy-once.md): `trickster cleanup --list` and `--remove <code>`. Journeys tidy-list and
// tidy-changed; what loses nothing comes first. Temp projects only (test/helpers/tidy.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { tidying, put, gitIn } = require("../helpers/tidy");
const { judge, asked, setSwitch, nightOn, awayOn } = require("../helpers/ask");
const { ROOT } = require("../helpers/project");

const done = (p, run) => { assert.equal(run.status, 0, p.say(run)); return run.stdout; };

test("tidy-changed: what changed after the list stays, the rest goes, a new branch is not touched", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  for (const name of ["feature/fine", "feature/dirty", "feature/committed"]) p.branch(name, { merged: true });
  p.branch("feature/moved", { merged: true, folder: false });
  const list = p.list();
  put(p.folder["feature/dirty"], "new.txt", "unsaved work\n");
  put(p.folder["feature/committed"], "late.txt", "late\n");
  gitIn(p.folder["feature/committed"], "add", "-A");
  gitIn(p.folder["feature/committed"], "commit", "-qm", "late work");
  const late = p.tip("refs/heads/feature/committed");
  const moved = p.git("commit-tree", "-p", "feature/moved", "-m", "moved on", "feature/moved^{tree}").trim();
  p.git("update-ref", "refs/heads/feature/moved", moved);
  p.branch("feature/after", { merged: true });
  const out = done(p, p.remove(list.code));
  p.removed("feature/fine");
  p.kept("feature/dirty", "feature/committed", "feature/after");
  assert.equal(fs.readFileSync(path.join(p.folder["feature/dirty"], "new.txt"), "utf8"), "unsaved work\n");
  assert.equal(p.tip("refs/heads/feature/committed"), late);
  assert.equal(p.tip("refs/heads/feature/moved"), moved);
  assert.match(out, /removed 1, kept 3/);
});

test("tidy-changed: a program working in a folder keeps it whole; a later list takes it",
  { timeout: 120000, skip: process.platform !== "win32" && "only Windows refuses to move a folder in use" }, async (t) => {
    const p = tidying(t);
    p.branch("feature/busy", { merged: true });
    const list = p.list();
    const child = spawn(process.execPath, ["-e", "process.stdout.write('up'); setInterval(() => {}, 1000)"],
      { cwd: p.folder["feature/busy"], stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const closed = new Promise((resolve) => child.on("close", resolve));
    t.after(() => { child.kill(); });
    await new Promise((resolve, reject) => { child.stdout.once("data", resolve); child.on("error", reject); });
    const out = done(p, p.remove(list.code));
    p.kept("feature/busy");
    assert.match(out, /in use/);
    child.kill();
    await closed;
    done(p, p.remove(p.list().code));
    p.removed("feature/busy");
  });

test("tidy-changed: a removal that stops halfway leaves its row in the record", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/fine", { merged: true });
  const sha = p.branch("feature/half", { merged: true, folder: false });
  const list = p.list();
  put(p.main, ".git/refs/heads/feature/half.lock", "");
  const out = done(p, p.remove(list.code));
  assert.equal(p.tip("refs/heads/feature/half"), sha);
  assert.match(out, /removed 1, kept 1/);
  const record = fs.readFileSync(path.join(p.state, `cleanup-removed-${list.code}.json`), "utf8");
  assert.ok(record.includes("feature/half") && record.includes(sha), record);
});

test("tidy-changed: while a listed agent runs, a folder no story links stays", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/loose", { merged: true });
  p.branch("feature/linked", { merged: true, story: "done" });
  put(p.state, "agents-active.json", JSON.stringify([{ job: "#999 other work", role: "builder", since: new Date().toISOString() }]));
  const list = p.list();
  assert.match(list.row("feature/loose").line, /an agent runs; try again when none does/);
  done(p, p.remove(list.code));
  p.kept("feature/loose");
  p.removed("feature/linked");
});

test("tidy-list: unsaved, unmerged and in-use work is kept with its reason and stays after the yes", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/fine", { merged: true });
  p.branch("feature/changed", { merged: true });
  p.branch("feature/untracked", { merged: true });
  p.branch("feature/unmerged");
  p.branch("feature/open-story", { merged: true, story: "open" });
  p.branch("release", { merged: true, folder: false });
  p.branch("feature/pr-base", { merged: true });
  p.pr("feature/pr-child", { number: 90, state: "OPEN", baseRefName: "feature/pr-base", headRefOid: p.tip("main"), mergedAt: null, closedAt: null });
  p.branch("feature/locked", { merged: true });
  p.branch("feature/repo", { merged: true });
  p.branch("feature/detached-tip", { merged: "squash", folder: false });
  put(p.folder["feature/changed"], "src/changed.txt", "edited\n");
  put(p.folder["feature/untracked"], "notes.txt", "mine\n");
  p.git("worktree", "lock", p.folder["feature/locked"]);
  const inner = path.join(p.folder["feature/repo"], "build", "inner");
  fs.mkdirSync(inner, { recursive: true });
  gitIn(inner, "init", "-q");
  put(inner, "work.txt", "only here\n");
  const detached = path.join(p.trees, "detached");
  p.git("worktree", "add", "-q", "--detach", detached, "feature/detached-tip");
  p.folder.detached = detached;
  const list = p.list();
  const reasons = { "feature/changed": /changed/, "feature/untracked": /untracked/, "feature/unmerged": /not merged|unmerged/,
    "feature/open-story": /open/, release: /protected/, "feature/pr-base": /open PR/, "feature/locked": /locked/, "feature/repo": /repository/ };
  for (const [name, why] of Object.entries(reasons)) assert.match(list.row(name)?.line || `no row for ${name}\n${list.out}`, why, name);
  assert.equal(list.row("main"), null, "the main folder's branch is never a row");
  done(p, p.remove(list.code));
  p.removed("feature/fine");
  p.kept(...Object.keys(reasons), "main");
  assert.ok(fs.existsSync(path.join(inner, "work.txt")));
  assert.ok(fs.existsSync(path.join(detached, "src", "detached-tip.txt")), "its commit is only on a branch this run removes");
});

test("tidy-list: an ignored file keeps its folder until its row is released; --release frees nothing else", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  for (const name of ["feature/ignored", "feature/untracked"]) p.branch(name, { merged: true });
  put(p.folder["feature/ignored"], "build/deep/env.secret", "key\n");
  put(p.folder["feature/untracked"], "notes.txt", "mine\n");
  const list = p.list();
  assert.match(list.row("feature/ignored").line, /env\.secret/);
  done(p, p.remove(list.code));
  p.kept("feature/ignored", "feature/untracked");
  const again = p.list();
  done(p, p.remove(again.code, "--release", again.numbers("feature/ignored", "feature/untracked")));
  p.removed("feature/ignored");
  p.kept("feature/untracked");
});

test("tidy-list: merged rows show their columns and go, hand-off moved, links not followed, an undo line each", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  const merged = p.branch("feature/done", { merged: true, story: "done" });
  const squash = p.branch("feature/squashed", { merged: "squash", story: "done" });
  p.branch("feature/stray", { merged: true });
  p.branch("feature/unmerged");
  put(p.folder["feature/done"], ".trickster/handoffs/note é.md", "hand-off\n");
  const outside = path.join(p.dir, "outside");
  put(outside, "keep.txt", "keep\n");
  fs.symlinkSync(outside, path.join(p.folder["feature/done"], "node_modules"), "junction");
  put(p.folder["feature/stray"], "node_modules/dep/index.js", "x\n"); // ignored, and no reason to keep
  const list = p.list();
  const column = list.row("feature/done").line;
  assert.match(column, new RegExp(`#${p.story["feature/done"]}\\b`));
  assert.match(column, /\d{4}-\d\d-\d\d|\d{1,2} \w{3}|\d\d-\d\d/, "the merge date");
  assert.match(list.row("feature/squashed").line, /#2\b|PR 2\b/);
  assert.match(list.row("feature/stray").line, /no story/);
  assert.match(list.row("feature/stray").line, /no PR/);
  assert.ok(fs.existsSync(path.join(p.state, "cleanup-list.json")) && fs.existsSync(path.join(p.state, "cleanup-list.md")));
  p.kept("feature/done", "feature/squashed", "feature/stray"); // a list removes nothing
  const out = done(p, p.remove(list.code));
  p.removed("feature/done", "feature/squashed", "feature/stray");
  p.kept("feature/unmerged");
  assert.equal(fs.readFileSync(path.join(p.main, ".trickster", "handoffs", "note é.md"), "utf8"), "hand-off\n");
  assert.equal(fs.readFileSync(path.join(outside, "keep.txt"), "utf8"), "keep\n");
  assert.match(out, /removed 3, kept \d+/);
  assert.ok(out.includes(`git branch feature/done ${merged}`), out);
  assert.ok(out.includes("git fetch origin refs/pull/2/head:feature/squashed"), out);
  assert.ok(fs.readFileSync(path.join(p.state, `cleanup-removed-${list.code}.json`), "utf8").includes(squash));
});

test("tidy-list: a PR merged into another branch, or a PR list that cannot be read, keeps the row", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/into-story", { folder: false });
  p.pr("feature/into-story", { baseRefName: "story/1-x" });
  p.branch("feature/squashed", { merged: "squash", folder: false });
  p.env.FAKE_GH_DOWN = "1";
  const list = p.list();
  done(p, p.remove(list.code));
  assert.ok(p.branches().includes("feature/squashed") && p.branches().includes("feature/into-story"), "an unread list keeps");
  delete p.env.FAKE_GH_DOWN;
  done(p, p.remove(p.list().code));
  assert.ok(!p.branches().includes("feature/squashed"));
  assert.ok(p.branches().includes("feature/into-story"), "merged into a story branch is not merged");
});

test("tidy-list: a Claude session's own folder goes only when its row is released", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/session", { merged: true, at: path.join(p.main, ".claude", "worktrees", "session") });
  const list = p.list();
  assert.match(list.row("feature/session").line, /a Claude session's own folder/);
  done(p, p.remove(list.code));
  p.kept("feature/session");
  const again = p.list();
  done(p, p.remove(again.code, "--release", again.numbers("feature/session")));
  p.removed("feature/session");
});

test("tidy-list: removing a GitHub branch leaves a tag of the same name", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/tagged", { merged: true, folder: false, story: "done" });
  p.git("push", "-q", "origin", "refs/heads/feature/tagged", "main:refs/tags/feature/tagged");
  const remote = (ref) => gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", ref).trim();
  const out = done(p, p.cli("cleanup")); // the plain sweep: the same removeRemote as after a merge
  assert.equal(remote("refs/heads/feature/tagged"), "", out);
  assert.ok(remote("refs/tags/feature/tagged"), "the tag");
});

test("tidy-list: a wrong or 25-hour-old code and a bad --keep remove nothing; --keep keeps its rows", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  for (const name of ["feature/one", "feature/two"]) p.branch(name, { merged: true });
  const list = p.list();
  const nothing = (why, ...args) => {
    const run = p.remove(...args);
    assert.notEqual(run.status, 0, p.say(run));
    assert.match(p.say(run), why);
    p.kept("feature/one", "feature/two");
  };
  nothing(/code/i, "0000000");
  nothing(/keep/i, list.code, "--keep", "x");
  p.ageList(25);
  nothing(/24 hours|too old/i, list.code);
  const again = p.list();
  done(p, p.remove(again.code, "--keep", again.numbers("feature/one")));
  p.kept("feature/one");
  p.removed("feature/two");
});

test("tidy-list: a night run, Away and an agent are refused with the reason; the question names what goes", { timeout: 120000 }, (t) => {
  const p = tidying(t);
  p.branch("feature/one", { merged: true });
  p.branch("feature/two", { merged: true });
  const list = p.list();
  const keeping = list.numbers("feature/two");
  const question = new RegExp(`^Remove 1 folders? and 1 branch(es)? from the list of .+ \\(code ${list.code}\\), keeping ${keeping}\\?`);
  assert.match(asked(p.main, `trickster cleanup --remove ${list.code} --keep ${keeping}`), question);
  const refused = (why, env) => {
    const run = p.run("cleanup", ["--remove", list.code], env);
    assert.notEqual(run.status, 0, p.say(run));
    assert.match(p.say(run), why);
    p.kept("feature/one", "feature/two");
  };
  nightOn(p.main);
  refused(/night/i); // typed in a terminal too
  setSwitch(p.main, "nightRun", "off");
  awayOn(p);
  refused(/away/i);
  for (const key of ["mode", "awayStarted", "awayUntil"]) p.git("config", "--unset", `trickster.${key}`);
  const hook = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], {
    cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, encoding: "utf8", windowsHide: true, timeout: 60000,
    input: JSON.stringify({ tool_name: "Bash", cwd: p.main, agent_id: "a1", agent_type: "trickster:builder", tool_input: { command: `trickster cleanup --remove ${list.code}` } }),
  });
  assert.equal(hook.status, 2, `fact-guard refuses an agent's --remove: ${hook.stdout}${hook.stderr}`);
  refused(/agent|builder/i, { ...p.env, CLAUDECODE: "1" });
  assert.equal(judge(p.main, "trickster cleanup").out, "", "a plain cleanup never asks");
});
