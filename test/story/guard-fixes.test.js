// #1184 (docs/specs/guard-fixes-an-agent-cannot-delete-or-re.md, values 1, 2, 5, 7, 8, 12): an agent cannot delete or rewrite
// trickster's own state, the git hooks stay on, a failed read refuses. The hooks run as Claude Code runs them, one input on stdin;
// only git faults and Codex are faked. Every command is only judged, never run; every project is a throwaway folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");

const T = { timeout: 180000 };
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const FLAGS = path.join(ROOT, "scripts", "hooks", "git-flags.js");
const FAULTS = path.join(__dirname, "..", "helpers", "fake-faults.js").split(path.sep).join("/");
const CPU = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");

const bash = (command, cwd) => ({ tool_name: "Bash", tool_input: { command }, ...(cwd ? { cwd } : {}) });
const power = (command, cwd) => ({ tool_name: "PowerShell", tool_input: { command }, ...(cwd ? { cwd } : {}) });
const tool = (tool_name, file_path) => ({ tool_name, tool_input: { file_path } });
const files = (paths) => paths.flatMap((one) => [tool("Write", one), tool("Edit", one)]);

/** One hook run: { status, stderr } */
const hook = (script, p, input) => new Promise((done, fail) => {
  const cwd = input.cwd || p.main;
  const child = spawn(process.execPath, [script], { cwd, windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdout.resume();
  child.on("error", (error) => { child.kill(); fail(error); });
  child.on("close", (status) => done({ status, stderr }));
  child.stdin.end(JSON.stringify({ hook_event_name: "PreToolUse", ...input, cwd }));
});

/**
 * `refused` must exit 2 with a refusal (and `says`) for a subagent and pass for the main conversation (value 6);
 * `passed` passes for a subagent. With `everyone` the refusal is every caller's and `passed` runs as both. Returns what went wrong.
 */
async function judge(p, refused, passed, { script = GUARD, everyone = false, says = [] } = {}) {
  const cases = [...refused.flatMap((input) => [{ input, agent: true, want: 2 }, { input, agent: false, want: everyone ? 2 : 0 }]),
    ...passed.flatMap((input) => (everyone ? [true, false] : [true]).map((agent) => ({ input, agent, want: 0 })))];
  const wrong = [];
  const next = async () => {
    for (let one = cases.shift(); one; one = cases.shift()) {
      const done = await hook(script, p, one.agent ? { ...one.input, agent_id: "a1", agent_type: "trickster:builder" } : one.input);
      const said = one.want !== 2 || (/^(?:git-flags: |Blocked: )/.test(done.stderr) && says.every((word) => word.test(done.stderr)));
      if (done.status !== one.want || !said) wrong.push(`${one.agent ? "subagent" : "main"} ${one.input.tool_name} ${JSON.stringify(one.input.tool_input.command ?? one.input.tool_input.file_path)}: want ${one.want}, got ${done.status} ${done.stderr.trim()}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  return wrong.sort();
}

/** a project with a state folder that holds the usual files; `state` is its path, `slash` the main checkout with forward slashes */
function world(t, options) {
  const p = project(t, options);
  p.state = path.join(p.main, ".trickster");
  p.slash = p.main.split(path.sep).join("/");
  for (const folder of ["backups", "handoffs", "cards"]) fs.mkdirSync(path.join(p.state, folder), { recursive: true });
  fs.writeFileSync(path.join(p.state, "stories.json"), "{}");
  return p;
}

test("a subagent's Write and Edit on the story list and facts under odd names are refused", T, async (t) => {
  const p = world(t);
  const names = ["facts.jsonl. ", "stories.json.", "stories.json ", "agents-active.json", "own-writes.json", "tracks.json"];
  assert.deepEqual(await judge(p, files(names.map((name) => path.join(p.state, name))), files([path.join(p.main, "docs", "tracks.json")])), []);
});

test("a subagent's `cd .git && cd trickster && echo x > settings.json` is refused", T, async (t) => {
  const p = world(t);
  assert.deepEqual(await judge(p, [bash("cd .git && cd trickster && echo x > settings.json"), power("cd .git; cd trickster; echo x > settings.json")],
    [bash("cd .git && cat config"), bash("cd src && echo x > settings.json")]), []);
});

test("a subagent cannot remove or move the state folder, a file in it or a folder that holds it", T, async (t) => {
  const p = world(t);
  const refused = [...["rm -rf .trickster", "rm -rf ./.trickster/", `rm -rf "${p.slash}/.trickster"`, "rm -rf .trickster/backups", "rm .trickster/clone.json",
    "mv .trickster old", "mv .trickster/backups backups.old", `rm -rf "${p.slash}"`, "rm -rf .git", "mv .git .git-old", "rm -rf .git/trickster"].map((one) => bash(one)),
  ...["Remove-Item -Recurse -Force .trickster", "rmdir /s /q .trickster", "del .trickster\\view.json", "Move-Item .trickster old", "Rename-Item .trickster old",
    "Remove-Item -Recurse -Force .git"].map((one) => power(one))];
  const passed = [bash("rm -rf node_modules"), bash("cp notes.md ."), bash(`cp notes.md "${p.slash}/"`), bash("mv notes.md docs"), bash("ls .trickster"),
    bash("cat .trickster/stories.json"), bash('echo "rm -rf .trickster" > notes.md'), bash('git commit -m "rm -rf .trickster"'), bash('echo ".trickster/" >> .gitignore'),
    power("Remove-Item -Recurse dist"), bash("rm -rf .trickster", p.wt)];
  assert.deepEqual(await judge(p, refused, passed), []);
});

test("a subagent cannot write anything else into the state folder or the trust folder", T, async (t) => {
  const p = world(t);
  const trust = path.join(p.main, ".git", "trickster");
  fs.mkdirSync(trust, { recursive: true });
  const refused = [...files([path.join(p.state, "notes.md"), path.join(p.state, "backups", "list", "1.json"), path.join(p.state, "codex", "1.json"), path.join(trust, "lanes.json")]),
    ...["echo x > .trickster/agents-active.json", "echo x >| .trickster/own-writes.json", "perl -pi -e s/a/b/ .trickster/tracks.json", "echo x > .git/trickster/lanes.json",
      "cp x.json .trickster/config.json"].map((one) => bash(one)), power("Set-Content .trickster\\tracks.json x")];
  const passed = [bash("perl -pi -e s/a/b/ docs/tracks.json"), bash("echo x >| out.txt"), ...files([path.join(p.wt, ".trickster", "notes.md")])];
  assert.deepEqual(await judge(p, refused, passed), []);
});

test("a subagent cannot git clean ignored files in the main checkout", T, async (t) => {
  const p = world(t);
  const refused = [bash("git clean -fdx"), bash("git clean -f -d -X"), bash("git clean -xdf"), bash(`git -C "${p.slash}" clean -fdx`), bash(`cd "${p.slash}" && git clean -fdx`, p.wt), power("git clean -fdx")];
  const passed = [bash("git clean -fd"), bash("git clean -ndx"), bash("git clean -fdx", p.wt)];
  assert.deepEqual(await judge(p, refused, passed), []);
});

test("a subagent's glob or find -delete that reaches the state folder is refused", T, async (t) => {
  const p = world(t);
  const refused = [bash("rm -rf .trick*"), bash("rm -rf .t*"), bash("rm -f .trickster/*.json"), bash("find . -delete"), bash("find .trickster -type f -delete"), power("Remove-Item -Recurse -Force .trick*")];
  const passed = [bash("rm -f *.log"), bash("rm -rf dist/*"), bash("find src -name x.tmp -delete"), bash("find . -name x.tmp")];
  assert.deepEqual(await judge(p, refused, passed), []);
});

test("a relative target is read after every cd of the call, literal or not", T, async (t) => {
  const p = world(t);
  const refused = [bash("cd .trickster && rm stories.json"), bash("cd .trickster/backups && rm -rf ."), power("Set-Location .trickster; Remove-Item stories.json"),
    bash('cd "$HOME" && rm -rf .trickster'), bash("cd $DIR && echo x > .trickster/tracks.json"), power("cd $dir; Remove-Item -Recurse .trickster")];
  const passed = [bash("cd src && rm stories.json"), bash("cd $DIR && rm -rf build"), bash("cd .trickster && cat stories.json")];
  assert.deepEqual(await judge(p, refused, passed), []);
});

test("a config that cannot be read keeps the guard on .trickster", T, async (t) => {
  const p = world(t, { config: "{ not json" });
  assert.deepEqual(await judge(p, [bash("rm -rf .trickster"), ...files([path.join(p.state, "stories.json")])], [bash("rm -rf build"), ...files([path.join(p.main, "trickster.config.json")])]), []);
});

test("the refusal names the places a subagent may write, and those pass", T, async (t) => {
  const p = world(t);
  const places = ["handoffs", "reports", "pictures", "tmp"];
  const passed = [...files(places.map((one) => path.join(p.state, one, "a é.md"))), bash("echo x > .trickster/handoffs/a.md"), bash("rm -rf .trickster/tmp/run"),
    bash("cp shot.png .trickster/pictures/"), power("Set-Content .trickster\\reports\\a.md x")];
  assert.deepEqual(await judge(p, [bash("echo x > .trickster/notes.md"), tool("Write", path.join(p.state, "notes.md"))], passed, { says: places.map((one) => new RegExp(one)) }), []);
});

test("the profile's handoffDir is allowed only strictly below the state folder, never in backups", T, async (t) => {
  for (const [handoffDir, refused, passed] of [
    [".trickster/notes out", [".trickster/other.md"], [".trickster/notes out/a.md"]],
    [".trickster", [".trickster/other.md"], [".trickster/handoffs/a.md"]],
    [".trickster/backups", [".trickster/backups/new.md"], [".trickster/handoffs/a.md"]],
  ]) {
    const p = world(t, { config: minimalConfig({ work: { default: "normal", profiles: { normal: { handoffDir } } } }) });
    const at = (names) => files(names.map((name) => path.join(p.main, name)));
    assert.deepEqual(await judge(p, at(refused), at(passed)), [], handoffDir);
  }
});

test("every caller is refused a detour that switches the git hooks off, and every read passes", T, async (t) => {
  const p = world(t);
  const refused = [...["git config include.path ../x.cfg", "git config --global includeIf.gitdir:a/.path x.cfg", 'git config alias.ci "commit -n"', "git config --add alias.ci commit",
    "git config set alias.ci commit", "git -c include.path=x.cfg status", "git -c alias.ci=commit status", "git -c includeIf.onbranch:main.path=x.cfg status",
    'git config "$KEY" x', "git config 'al\\ias.ci' commit"].map((one) => bash(one)), power('git config alias.ci "commit -n"'), power("git config $key x")];
  const passed = ["git config alias.ci", "git config --get alias.ci", "git config get include.path", "git config --list", "git config --get-regexp '^alias\\.'",
    "git config --unset alias.ci", "git config --unset include.path", "git config user.name é", 'git commit -m "git config alias.ci x"'].map((one) => bash(one));
  assert.deepEqual(await judge(p, refused, passed, { script: FLAGS, everyone: true, says: [/own terminal/i] }), []);
});

/** `code` run in a child with the git fault preloaded, argv[1] the project; { status, stdout, stderr } */
const faulty = (p, fault, code) => spawnSync(process.execPath, ["--require", FAULTS, "-e", code, p.main], {
  encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, FAKE_GIT_FAIL: JSON.stringify(fault) },
});
const FIND_BASE = `require(${JSON.stringify(path.join(ROOT, "scripts", "checks", "feature-tests.js"))}).baseRef(process.argv[1], "main")`;
const lookup = { match: ["--quiet", "main^{commit}"] };
const BOOM = { ...lookup, status: 128, stderr: "fatal: boom é\nsecond line\n" };

test("a git that fails while the base branch is looked up is named, never read as a missing branch", T, (t) => {
  const p = project(t);
  const failed = faulty(p, BOOM, FIND_BASE);
  assert.match(failed.stderr, /git could not answer: fatal: boom é/);
  assert.doesNotMatch(failed.stderr, /base branch not found/);
  const slow = faulty(p, { ...lookup, code: "ETIMEDOUT", message: "spawnSync git ETIMEDOUT" }, FIND_BASE);
  assert.match(slow.stderr, /git could not answer: spawnSync git ETIMEDOUT/);
  assert.match(faulty(p, { ...lookup, status: 1 }, FIND_BASE).stderr, /base branch not found/, "exit 1 still means not there");
});

test("doc-growth is red with git's line when the base lookup fails", T, (t) => {
  const p = project(t);
  const done = faulty(p, BOOM, `console.log(JSON.stringify(require(${JSON.stringify(path.join(ROOT, "scripts", "checks", "doc-growth.js"))}).docGrowth(process.argv[1], { base: "main" })))`);
  assert.equal(done.status, 0, done.stderr);
  const result = JSON.parse(done.stdout);
  assert.equal(result.ok, false, done.stdout);
  assert.match(result.lines.join("\n"), /git could not answer: fatal: boom é/);
});

/** a Codex job run to `done`, ready to collect; `collect(extra)` runs the CLI, with the faults preloaded when `extra` sets one */
function job(t, { before } = {}) {
  const p = fixture(t, true, "dirty");
  before?.(p);
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${CPU}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  p.job = () => read(path.join(p.store.dir, "codex", "1.json"));
  p.inJob = (...args) => gitIn(p.job().worktree, ...args);
  p.tip = () => p.git("rev-parse", "feature/a-1-value").trim();
  const plain = p.env;
  p.collect = (extra) => {
    p.env = extra ? { ...plain, ...extra, NODE_OPTIONS: `${plain.NODE_OPTIONS} --require "${FAULTS}"` } : plain;
    const done = p.run(["collect", "1", "--yes"], 240000);
    return { status: done.status, text: `${done.stdout}\n${done.stderr}` };
  };
  return p;
}

test("collect stops and names git's error when the base lookup fails, and a second try goes on", { timeout: 600000 }, (t) => {
  const p = job(t);
  const failed = p.collect({ FAKE_GIT_FAIL: JSON.stringify({ ...BOOM, match: ["--no-replace-objects", ...lookup.match] }) });
  assert.equal(failed.status, 1, failed.text);
  assert.match(failed.text, /git could not answer: fatal: boom é/);
  const again = p.collect();
  assert.equal(again.status, 0, again.text);
});

test("collect refuses an agent list it cannot read, before any lane runs", { timeout: 600000 }, (t) => {
  const p = job(t);
  const list = path.join(p.store.dir, "agents-active.json"), mark = path.join(p.dir, "lanes run"), tip = p.tip();
  fs.writeFileSync(list, "{not a list");
  const done = p.collect({ FAKE_LANE_MARK: mark });
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /the agent list cannot be read: .*agents-active\.json/);
  assert.equal(fs.existsSync(mark), false, "no lane ran");
  assert.equal(p.tip(), tip);
});

test("collect refuses an agent list that became unreadable while the lanes ran, and leaves the branch", { timeout: 600000 }, (t) => {
  const p = job(t);
  const tip = p.tip();
  const done = p.collect({ FAKE_LANE_BREAK: path.join(p.store.dir, "agents-active.json") });
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /the agent list cannot be read: .*agents-active\.json/);
  assert.equal(p.tip(), tip);
  assert.equal(p.job().state, "done");
});

test("collect refuses a merged commit the source repository does not hold, whatever the job's clone says", { timeout: 600000 }, (t) => {
  const p = job(t, { before: (one) => { put(one.main, "landed.txt", "x\n"); one.git("add", "-A"); one.git("commit", "-qm", "base moves"); } });
  const { worktree, branch, base } = p.job();
  const tip = p.git("rev-parse", "main").trim(), old = p.git("rev-parse", "main~1").trim();
  // X exists only in the job clone; a graft there makes the base branch's tip claim it as a parent
  const x = p.inJob("commit-tree", `${old}^{tree}`, "-p", old, "-m", "smuggled").trim();
  fs.mkdirSync(path.join(worktree, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(worktree, ".git", "info", "grafts"), `${tip} ${old} ${x}\n`);
  const tree = p.inJob("merge-tree", "--write-tree", base, x).split("\n")[0].trim();
  p.inJob("update-ref", `refs/heads/${branch}`, p.inJob("commit-tree", tree, "-p", base, "-p", x, "-m", "Merge origin/main").trim());
  const file = path.join(p.store.dir, "codex", "1.json");
  fs.writeFileSync(file, JSON.stringify({ ...p.job(), gitPrint: require("../../scripts/codex/tree").gitPrint(worktree) }));
  const done = p.collect();
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /Job HEAD moved since start/);
});
