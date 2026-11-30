// Journey update (docs/specs/trickster.md, Test plan; Flow 7): `trickster update` saves the SHA-verified copy of the
// pinned tag, backs up the state and the config, migrates both, refreshes the git hooks' plugin.json and pinned.js,
// and warns per override whose core file changed. The source is a local fixture repository (helpers/source.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, PIN, ROOT, gitIn, tryGit } = require("../helpers/project");
const { sourceRepo, NEXT, MIGRATION, THROWING, RULE_LINE } = require("../helpers/source");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const run = (pkg, cwd, args, env = {}) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], {
  cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env },
});
const update = (pkg, p, src) => run(pkg, p.wt, ["update", "--source", src.dir]);
const bash = (command, hook_event_name = "PreToolUse") => ({ hook_event_name, tool_name: "Bash", tool_input: { command } });
const fire = (plugin, cwd, name, payload, env = {}) => spawnSync(process.execPath, [path.join(plugin, "hooks", "pinned.js"), name], {
  cwd, input: JSON.stringify(payload), encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd, ...env },
});
const owner = () => /github\.com[/:]([^/]+)\//.exec(read(path.join(ROOT, ".claude-plugin", "plugin.json")).repository)[1];
const OVERRIDE = ".claude/skills/hotfix/SKILL.md";

/** A project on PIN through `update`, with a story, a state file, an override and the git hooks installed */
async function installed(t, { next = MIGRATION, config = {} } = {}) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" }, dashboard: { port: 7788 },
    extensions: [{ kind: "override", replaces: "skill:hotfix", file: OVERRIDE }], ...config }) });
  fs.mkdirSync(path.dirname(path.join(p.wt, OVERRIDE)), { recursive: true });
  fs.writeFileSync(path.join(p.wt, OVERRIDE), "# hotfix, the project's own\n");
  const src = sourceRepo(t, { next });
  const first = update(ROOT, p, src);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  p.state = path.join(p.main, ".trickster");
  fs.writeFileSync(path.join(p.state, "seen-users.json"), JSON.stringify(["someone"]));
  const added = run(ROOT, p.wt, ["story", "add", "Kept story"]);
  assert.equal(added.status, 0, added.stderr);
  const { installGitHooks } = require("../../scripts/lib/git-hooks");
  assert.equal(await installGitHooks(p.wt, { isTTY: true, ask: async () => "yes", out: () => {}, err: () => {} }), true);
  p.configText = fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8");
  return { p, src };
}

const commitIn = (p, name) => {
  fs.writeFileSync(path.join(p.wt, name), name);
  gitIn(p.wt, "add", name);
  return tryGit(p.wt, "commit", "-q", "-m", name);
};

test("update on a new clone: the pinned tag saved, its SHA and commit recorded, the state format marked", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  const stories = path.join(p.main, ".trickster", "stories.json");
  fs.mkdirSync(path.dirname(stories), { recursive: true });
  fs.writeFileSync(stories, JSON.stringify({ version: 2, items: [{ id: 1, title: "Area", level: "story" }, { id: 2, title: "Part", parent: 1 }] }));
  const done = update(ROOT, p, src);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(read(stories).items[0].level, "main", "the REPAIRS step promoted the parent story (#217)");
  const { hashDir } = require("../../hooks/pinned");
  const record = read(path.join(p.main, ".trickster", "pkg", `v${PIN}.json`));
  assert.equal(record.version, PIN);
  assert.equal(record.commit, src.commitOf(`v${PIN}`), "the tag's commit, kept for the moved-tag check");
  assert.equal(record.sha256, hashDir(path.join(p.main, ".trickster", "pkg", `v${PIN}`)));
  assert.equal(read(path.join(p.main, ".trickster", "format.json")).version, PIN);
  assert.equal(fire(ROOT, p.wt, "shell-traps", bash("sleep 5")).status, 2, "the hooks run the saved copy");
});

test("update names the source and the tag's commit before it changes anything", async (t) => {
  const { p, src } = await installed(t, { next: THROWING });
  const commit = src.commitOf(`v${NEXT}`);
  const failed = update(src.dir, p, src); // a failure after the backup still shows what it was about to install
  assert.equal(failed.status, 1);
  const line = failed.stdout.split(/\r?\n/).find((one) => one.includes(commit));
  assert.ok(line && line.includes(src.dir) && line.includes(`v${NEXT}`), failed.stdout);
  const fresh = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const done = update(ROOT, fresh, src);
  assert.equal(done.status, 0, done.stderr);
  const first = done.stdout.split(/\r?\n/).filter(Boolean);
  const named = first.findIndex((one) => one.includes(src.commitOf(`v${PIN}`)) && one.includes(src.dir));
  assert.ok(named >= 0 && named < first.findIndex((one) => /^Saved/.test(one)), done.stdout);
});

test("update holds a lock: a second update while one runs is refused, nothing changed; a dead holder's lock is taken", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  const lock = path.join(p.main, ".git", "trickster", "update.lock");
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); // this test runner: alive
  const busy = update(ROOT, p, src);
  assert.equal(busy.status, 1);
  assert.match(busy.stderr, /another trickster update/i);
  assert.ok(busy.stderr.includes(String(process.pid)), busy.stderr);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg")), false, "nothing changed");
  fs.writeFileSync(lock, JSON.stringify({ pid: 2 ** 22 + 12345, at: new Date().toISOString() })); // no such process
  const taken = update(ROOT, p, src);
  assert.equal(taken.status, 0, taken.stderr);
  assert.equal(fs.existsSync(lock), false, "released after the update");
});

test("journey update: N to N+1 backs up, migrates config and state with a notice, refreshes the git hooks, warns the override", async (t) => {
  const { p, src } = await installed(t);
  const storiesBefore = fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
  const overrideBefore = fs.readFileSync(path.join(p.wt, OVERRIDE));
  const done = update(src.dir, p, src);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = read(path.join(p.wt, "trickster.config.json"));
  assert.equal(config.trickster, DEV_CHANNEL.channel ? "dev" : NEXT, "the pin moved (commit it in a PR); the dev pin stays \"dev\"");
  assert.equal(config.version, require("../../scripts/lib/config").FORMAT + 1, "the fixture's N+1 is one format past this package's");
  assert.deepEqual(config.dashboard, { listenPort: 7788 }, "the renamed key migrated");
  assert.match(done.stdout, /notice: .*dashboard\.port is now dashboard\.listenPort/);
  assert.ok(fs.existsSync(path.join(p.state, "users-seen.json")), "the state migrated");
  assert.equal(fs.existsSync(path.join(p.state, "seen-users.json")), false);
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"), storiesBefore, "stories untouched");
  const backups = fs.readdirSync(path.join(p.state, "backups"));
  assert.equal(backups.length, 1, backups.join(", "));
  const backup = path.join(p.state, "backups", backups[0]);
  assert.equal(fs.readFileSync(path.join(backup, "trickster.config.json"), "utf8"), p.configText);
  assert.ok(fs.existsSync(path.join(backup, "state", "seen-users.json")));
  // new rules active: the saved copy of N+1 serves them
  const copy = path.join(p.state, "pkg", `v${NEXT}`);
  assert.ok(run(copy, p.wt, ["rule", "rule:feature-spec"]).stdout.includes(RULE_LINE));
  // the carry-over: the git hooks' plugin.json and pinned.js come from N+1, so a commit on a feature branch passes
  assert.equal(read(path.join(p.state, "githooks", "plugin.json")).version, NEXT);
  assert.ok(fs.readFileSync(path.join(p.state, "githooks", "pinned.js")).equals(fs.readFileSync(path.join(copy, "hooks", "pinned.js"))));
  const commit = commitIn(p, "after-update.txt");
  assert.equal(commit.status, 0, commit.stderr);
  // the override: warned with both versions, never edited
  assert.match(done.stdout, new RegExp(`override skill:hotfix.+${PIN.replace(/\./g, "\\.")}.+${NEXT.replace(/\./g, "\\.")}`));
  assert.ok(fs.readFileSync(path.join(p.wt, OVERRIDE)).equals(overrideBefore), "the override file unchanged");
  const doctor = run(copy, p.wt, ["doctor"]);
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  // plugin N, package N+1: an exact pin is refused at session start naming all three; the dev pin runs N+1 until /reload-plugins
  const start = fire(ROOT, p.wt, "welcome", { hook_event_name: "SessionStart" });
  assert.ok(DEV_CHANNEL.channel ? !/refused/i.test(start.stdout) : start.stdout.includes(`plugin ${PIN}, package ${NEXT}, pin ${NEXT}`), start.stdout);
  assert.equal(fire(ROOT, p.wt, "shell-traps", bash("git commit -m x")).status, DEV_CHANNEL.channel ? 0 : 2);
});

test("journey update: a migration that throws halfway restores the backup and stays on N", async (t) => {
  const { p, src } = await installed(t, { next: THROWING });
  const done = update(src.dir, p, src);
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /migration 2 broke halfway/);
  assert.match(done.stderr, new RegExp(`still on ${PIN.replace(/\./g, "\\.")}`));
  assert.equal(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"), p.configText, "the config restored");
  assert.deepEqual(["seen-users.json", "users-seen.json"].map((name) => fs.existsSync(path.join(p.state, name))), [true, false], "the state restored");
  assert.equal(fs.existsSync(path.join(p.state, "pkg", `v${NEXT}`)), false, "no half copy of N+1");
  assert.equal(fs.existsSync(path.join(p.state, "pkg", `v${NEXT}.json`)), false);
  assert.equal(fire(ROOT, p.wt, "shell-traps", bash("sleep 5")).status, 2, "N still runs");
  assert.equal(commitIn(p, "still-n.txt").status, 0);
});

test("journey update: reverting the pin, N runs on the backup it left", async (t) => {
  const { p, src } = await installed(t);
  assert.equal(update(src.dir, p, src).status, 0);
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), p.configText); // the pin PR reverted (dev: the config the first update wrote)
  const before = fire(ROOT, p.wt, "shell-traps", bash("git commit -m x")), dev = Boolean(DEV_CHANNEL.channel);
  assert.equal(before.status, dev ? 0 : 2, "N refuses a state migrated past what it reads; the dev pin runs N+1 until /reload-plugins");
  if (!dev) assert.match(before.stderr, /trickster update/);
  const back = update(ROOT, p, src);
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.match(back.stdout, /restored/i);
  assert.deepEqual(["seen-users.json", "users-seen.json"].map((name) => fs.existsSync(path.join(p.state, name))), [true, false], "the state restored");
  assert.equal(read(path.join(p.state, "format.json")).version, PIN);
  // going back (docs/specs/dev-pin.md): dev keeps "dev" and no ref, current.json names N; a release pin is N with ref v<N>
  const { ref } = read(path.join(p.wt, ".claude/settings.json")).extraKnownMarketplaces.trickster.source;
  assert.deepEqual([ref, read(path.join(p.wt, "trickster.config.json")).trickster], dev ? [undefined, "dev"] : [`v${PIN}`, PIN]);
  if (dev) assert.equal(read(path.join(p.state, "pkg", "current.json")).version, PIN);
  assert.match(run(ROOT, p.wt, ["story", "list"]).stdout, /Kept story/);
  assert.equal(fire(ROOT, p.wt, "shell-traps", bash("sleep 5")).status, 2, "N runs its own copy");
  assert.equal(commitIn(p, "back-on-n.txt").status, 0);
});

test("journey update: project marketplace follows the installed version and keeps unrelated settings", async (t) => {
  const { p, src } = await installed(t);
  const file = path.join(p.wt, ".claude/settings.json");
  const settings = { permissions: { allow: ["Read"] }, enabledPlugins: { "other@team": false },
    extraKnownMarketplaces: { team: { source: { source: "github", repo: "team/plugins" } },
      trickster: { autoUpdate: false, source: { source: "url", url: "https://old.invalid/plugins", path: "old/plugins", repo: "wrong/trickster", ref: "v0.0.1" } } } };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings));
  const done = update(src.dir, p, src);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const expected = structuredClone(settings);
  expected.extraKnownMarketplaces.trickster.source = { source: "github", repo: `${owner()}/trickster`, ...(DEV_CHANNEL.channel ? {} : { ref: `v${NEXT}` }) }; // dev: no ref
  expected.enabledPlugins["trickster@trickster"] = true;
  expected.permissions.ask = require("../../scripts/install/plugin-settings").ASK; // Claude Code asks before trickster approve
  expected.permissions.deny = require("../../scripts/install/plugin-settings").DENY; // no agent writes approvals.json
  assert.deepEqual(read(file), expected);
  const once = fs.readFileSync(file, "utf8");
  assert.equal(update(src.dir, p, src).status, 0);
  assert.equal(fs.readFileSync(file, "utf8"), once);
});

test("journey update: a config newer than the package is refused with what to update", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  assert.equal(update(ROOT, p, src).status, 0);
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), JSON.stringify({ version: 99, trickster: PIN, ...DEV_CHANNEL }));
  const again = update(ROOT, p, src);
  assert.equal(again.status, 1);
  for (const words of [/format 99/, /newer/, /update the plugin.+\/trickster:update/]) assert.match(again.stderr, words);
  const start = fire(ROOT, p.wt, "welcome", { hook_event_name: "SessionStart" });
  for (const words of [/refused/i, /format 99/]) assert.match(start.stdout, words);
  assert.equal(fire(ROOT, p.wt, "shell-traps", bash("git commit -m x")).status, 2);
});

test("journey update: the tag moved to another commit after the update is refused, naming both SHAs", async (t) => {
  const { p, src } = await installed(t);
  assert.equal(update(src.dir, p, src).status, 0);
  const recordFile = path.join(p.state, "pkg", `v${NEXT}.json`);
  const record = fs.readFileSync(recordFile, "utf8");
  const saved = src.commitOf(`v${NEXT}`);
  fs.appendFileSync(path.join(src.dir, "README-moved.txt"), "moved");
  src.git("add", "-A");
  src.git("commit", "-q", "-m", "moved");
  src.git("tag", "-f", "-a", `v${NEXT}`, "-m", "moved");
  const moved = src.commitOf(`v${NEXT}`);
  const again = update(src.dir, p, src);
  assert.equal(again.status, 1);
  assert.ok(again.stderr.includes(saved) && again.stderr.includes(moved), again.stderr);
  assert.equal(fs.readFileSync(recordFile, "utf8"), record, "the record unchanged");
});

test("journey update: the owner comes from the installed plugin, never the config", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, project: { owner: "mallory-elsewhere", name: "x" } }) });
  // no network: git may use only file transports here, so the https fetch fails at once, naming its URL
  const done = run(ROOT, p.wt, ["update"], { GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0" });
  assert.equal(done.status, 1);
  assert.ok(done.stderr.includes(`https://github.com/${owner()}/trickster`), done.stderr);
  assert.doesNotMatch(done.stdout + done.stderr, /mallory/);
  const hook = fire(ROOT, p.wt, "shell-traps", bash("git push"));
  assert.ok(hook.stderr.includes(`/trickster:update`) && hook.stderr.includes(`v${PIN}`), hook.stderr);
  assert.doesNotMatch(hook.stderr, /mallory|not built yet/);
});

test("journey update: format 3 turns a format 2 dev config's pin into \"dev\" with its notice; a release config keeps its exact pin", (t) => {
  const p = project(t, { config: minimalConfig({ version: 2, channel: "dev", branches: { base: "main" } }) });
  const done = update(ROOT, p, sourceRepo(t));
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = read(path.join(p.wt, "trickster.config.json")), notice = 'notice: the dev channel pins "dev"; the exact version is local (.trickster/pkg/current.json)';
  assert.deepEqual([config.version, config.trickster, done.stdout.includes(notice)], [require("../../scripts/lib/config").FORMAT, "dev", true], done.stdout);
  assert.deepEqual(require("../../scripts/lib/migrations").MIGRATIONS.find((one) => one.to === 3)?.config({ version: 2, trickster: "0.1.3", channel: "release" }), { version: 2, trickster: "0.1.3", channel: "release" });
});

// #300 work router, Part 1 (docs/specs/work-router-parts.md "Migration: config format 5"; work-router.md Test plan
// Route journeys 8-9): MIGRATIONS `to: 5` drops prGate.lightPath (false: nothing is tiny) and moves a light card's
// path to its story's route; a second update changes nothing.
/** A format 4 project with prGate.lightPath set, story #1 and its saved card with path "light" (the light path's card file) */
function lightProject(t, lightPath) {
  const p = project(t, { config: minimalConfig({ version: 4, channel: "dev", branches: { base: "main" }, prGate: { lightPath } }) });
  p.state = path.join(p.main, ".trickster");
  const added = run(ROOT, p.wt, ["story", "add", "Light fix é", "--kind", "fix"]);
  assert.equal(added.status, 0, added.stderr);
  fs.mkdirSync(path.join(p.state, "cards"), { recursive: true });
  const text = "## Files\n- `docs/guide.md`\n";
  fs.writeFileSync(path.join(p.state, "cards", "1.json"), JSON.stringify({ id: 1, for: "builder", path: "light", text, at: "2026-11-27T10:00:00.000Z" }));
  fs.writeFileSync(path.join(p.state, "format.json"), JSON.stringify({ format: 4, version: PIN }));
  return p;
}
const routeOf = (p) => read(path.join(p.state, "stories.json")).items.find((item) => item.id === 1).route;

test("journey update: format 5 drops prGate.lightPath naming its value, moves a light card to the tiny route; a second update changes nothing", (t) => {
  const p = lightProject(t, { maxLines: 150 });
  const src = sourceRepo(t); // one source for both updates: a second source tags another commit (refused as a moved tag)
  const done = update(ROOT, p, src);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = read(path.join(p.wt, "trickster.config.json"));
  assert.deepEqual([config.version, Object.hasOwn(config.prGate || {}, "lightPath")], [require("../../scripts/lib/config").FORMAT, false]);
  assert.ok(done.stdout.includes('notice: prGate.lightPath {"maxLines":150} replaced by the tiny route: at most 20 changed lines (prGate.router.tinyMaxLines)'), done.stdout);
  assert.deepEqual(routeOf(p), { path: "tiny", by: "auto", why: "light path" });
  assert.equal(Object.hasOwn(read(path.join(p.state, "cards", "1.json")), "path"), false, "the card lost its path");
  assert.match(run(ROOT, p.wt, ["story", "show", "1"]).stdout, /\btiny\b/);
  const files = [path.join(p.wt, "trickster.config.json"), path.join(p.state, "stories.json"), path.join(p.state, "cards", "1.json")];
  const before = files.map((file) => fs.readFileSync(file, "utf8"));
  const again = update(ROOT, p, src);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.deepEqual(files.map((file) => fs.readFileSync(file, "utf8")), before, "the second update changes nothing");
  assert.doesNotMatch(again.stdout, /prGate\.lightPath/);
});

test("journey update: format 5 turns prGate.lightPath false into nothing tiny: a docs card routes normal", (t) => {
  const p = lightProject(t, false);
  const done = update(ROOT, p, sourceRepo(t));
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = read(path.join(p.wt, "trickster.config.json"));
  assert.deepEqual([config.version, config.prGate.lightPath, config.prGate.router], [require("../../scripts/lib/config").FORMAT, undefined, { tinyMaxLines: 0, tinyPaths: [] }]);
  assert.ok(done.stdout.includes("notice: prGate.lightPath false: nothing is tiny (prGate.router.tinyMaxLines 0, tinyPaths [])"), done.stdout);
  assert.equal(run(ROOT, p.wt, ["story", "add", "Docs chore ü", "--kind", "chore"]).status, 0);
  const card = path.join(p.dir, "docs card.md");
  fs.writeFileSync(card, ["Files", "Build", "Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"]
    .map((name) => `## ${name}\n- ${name === "Files" ? "`docs/guide.md`" : "the text"}\n`).join("\n"));
  const saved = run(ROOT, p.wt, ["story", "card", "save", "2", card]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /#2 route normal\b/);
});

// #64: proven by what the hooks did (their answers, the git commands and gh calls they made), never by elapsed time
test("journey update: offline after an update the hooks run from the saved copy, with no network call", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) }), src = sourceRepo(t);
  assert.equal(update(ROOT, p, src).status, 0);
  src.cleanup(); // the source is gone: nothing a hook needs comes from it
  const trace = path.join(p.dir, "git-trace.txt"), gh = path.join(p.dir, "gh.json"); // fake gh: each call appends to gh.json.calls
  const offline = { HTTPS_PROXY: "http://127.0.0.1:9", HTTP_PROXY: "http://127.0.0.1:9", GIT_ALLOW_PROTOCOL: "file", GIT_TRACE: trace,
    TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: gh };
  for (const [name, payload, status, said] of [["shell-traps", bash("sleep 5"), 2, /sleep/], ["no-python", bash("python -c 1"), 2, /python/i],
    ["shell-traps", bash("ls"), 0, /^$/], ["known-errors", { hook_event_name: "PostToolUseFailure", error: "x" }, 0, /^$/]]) {
    const ran = fire(ROOT, p.wt, name, payload, offline);
    assert.deepEqual([ran.status, said.test(ran.stderr), /trickster:update/.test(ran.stderr)], [status, true, false], `${name}: ${ran.stderr}`);
  }
  const remote = fs.readFileSync(trace, "utf8").split(/\r?\n/).filter((line) => /\bgit[ -](ls-remote|fetch|clone|pull|push|remote-https?)\b/.test(line));
  assert.deepEqual([remote, fs.existsSync(`${gh}.calls`)], [[], false], "no git command reached a remote, no gh call");
});
