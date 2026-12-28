// #697 (docs/features/install-and-update.md, Test plan): setup on a plain folder, an empty origin and the owner's first push.
// Only local git, a local bare origin (TRICKSTER_TEST_ORIGIN=1) and a fake node gh run here.
// Assumed interface (the spec leaves it open): `setup --detect` prints `repo: { status, base }` and works without git;
// `setup --answers <file>` takes `repo: { init, commit, create: "private"|"public" }` (a missing key is a no).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn, tryGit, minimalConfig } = require("../helpers/project");

const slash = (file) => file.replace(/\\/g, "/");
const put = (root, file, value) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), value); };
const all = (r) => `${r.stdout}${r.stderr}`;

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fresh setup é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const main = path.join(dir, "games"), remote = path.join(dir, "origin.git"), log = path.join(dir, "gh.jsonl");
  fs.mkdirSync(main);
  gitIn(dir, "init", "--bare", "-q", "-b", "main", remote);
  const fake = path.join(dir, "gh.js");
  fs.writeFileSync(fake, `const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const a = process.argv.slice(2);
fs.appendFileSync(process.env.FRESH_LOG, JSON.stringify(a) + '\\n');
const fail = (m) => { process.stderr.write(m); process.exitCode = 1; };
if (a[0] === 'auth') { if (process.env.FRESH_NO_LOGIN) fail('You are not logged in'); }
else if (a[0] === 'repo' && a[1] === 'create') {
  if (process.env.FRESH_NAME_TAKEN) fail('name already exists on this account');
  else { if (a.includes('--source')) execFileSync('git', ['remote', 'add', 'origin', process.env.FRESH_REMOTE]); process.stdout.write(process.env.FRESH_REMOTE + '\\n'); }
} else if (a[0] === 'repo' && a[1] === 'view') process.stdout.write(JSON.stringify({ url: process.env.FRESH_REMOTE, sshUrl: process.env.FRESH_REMOTE }));
else if (a[0] === 'pr' && a[1] === 'list') process.stdout.write('[]');
`);
  const global = path.join(dir, "gitconfig");
  fs.writeFileSync(global, "[user]\nname = Setup test\nemail = test@example.com\n[commit]\ngpgsign = false\n[maintenance]\nauto = false\n");
  // a git init by setup gets the guard's pre-commit, as `trickster doctor --git-hooks` would install it
  const template = path.join(dir, "template");
  put(template, "hooks/pre-commit", `#!/bin/sh\nexec "${slash(process.execPath)}" "${slash(path.join(ROOT, "scripts", "git-guard.js"))}" pre-commit "$@"\n`);
  fs.chmodSync(path.join(template, "hooks", "pre-commit"), 0o755);
  const env = { ...process.env, GIT_CONFIG_GLOBAL: global, GIT_CONFIG_NOSYSTEM: "1", GIT_TEMPLATE_DIR: template, TRICKSTER_GH: fake, TRICKSTER_TEST_ORIGIN: "1",
    FRESH_LOG: log, FRESH_REMOTE: remote, GIT_TERMINAL_PROMPT: "0", GIT_CEILING_DIRECTORIES: dir, TRICKSTER_AGENT: "" };
  const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), ...args], { cwd: main, env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const detect = () => { const r = run("setup", "--detect"); assert.equal(r.status, 0, all(r)); return JSON.parse(r.stdout); };
  const apply = (repo = {}) => { const file = path.join(dir, "answers.json"); fs.writeFileSync(file, JSON.stringify({ ...detect().answers, repo })); return run("setup", "--answers", file); };
  const good = (repo) => { const r = apply(repo); assert.equal(r.status, 0, all(r)); return all(r); };
  const git = (...args) => gitIn(main, ...args).trim();
  const tip = () => gitIn(dir, "--git-dir", remote, "rev-parse", "--verify", "refs/heads/main").trim();
  const calls = () => fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse) : [];
  const status = () => detect().repo.status;
  // a committed project with origin set by hand: what an owner's own clone looks like before setup
  const committed = () => {
    git("init", "-q", "-b", "main"); put(main, "trickster.config.json", minimalConfig()); git("add", "-A");
    git("-c", "user.name=Setup test", "-c", "user.email=test@example.com", "commit", "-q", "-m", "Set up trickster");
    git("remote", "add", "origin", remote);
  };
  return { dir, main, remote, env, run, detect, apply, good, git, tip, calls, status, committed };
}

test("a plain folder gets git, one commit of setup's files, a GitHub repo and, on the owner's first-push, its base", { timeout: 120000 }, (t) => {
  const p = folder(t);
  put(p.main, "notes.txt", "mine\n");
  assert.deepEqual([p.detect().repo.status, p.detect().repo.base], ["no-git", "main"]);
  assert.deepEqual(fs.readdirSync(p.main), ["notes.txt"], "detect writes nothing");
  assert.match(p.run("doctor", "--setup").stdout, /no-git/);
  p.good({ init: true, commit: true, create: "private" });
  assert.equal(p.git("log", "-1", "--format=%s|%an"), "Set up trickster|Setup test");
  const files = p.git("show", "--name-only", "--format=", "HEAD").split(/\r?\n/);
  for (const file of ["trickster.config.json", ".gitignore", ".claude/settings.json", "CLAUDE.md"]) assert.ok(files.includes(file), file);
  assert.ok(!files.includes("notes.txt"), "only the files setup wrote");
  const create = p.calls().find((c) => c[0] === "repo" && c[1] === "create");
  assert.ok(create.includes("games") && create.includes("--private") && !create.includes("--push"), JSON.stringify(create));
  assert.equal(p.status(), "empty-origin");
  assert.match(p.run("doctor", "--setup").stdout, /empty-origin/);
  assert.equal(p.run("first-push").status, 0);
  assert.equal(p.tip(), p.git("rev-parse", "HEAD"));
  assert.deepEqual([p.status(), p.git("branch", "--show-current")], ["has-base", "main"]);
});

test("git without origin: a rerun repeats no init, commit or repo; public is asked for as public", { timeout: 120000 }, (t) => {
  const p = folder(t);
  p.good({ init: true, commit: true });
  const head = p.git("rev-parse", "HEAD");
  p.good({ init: true, commit: true, create: "public" });
  p.good({ init: true, commit: true, create: "public" });
  assert.equal(p.git("rev-parse", "HEAD"), head);
  const creates = p.calls().filter((c) => c[0] === "repo" && c[1] === "create");
  assert.equal(creates.length, 1);
  assert.ok(creates[0].includes("--public"));
});

test("an empty origin takes the base once; a second first-push pushes nothing", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  assert.equal(p.status(), "empty-origin");
  assert.equal(p.run("first-push").status, 0);
  const first = p.tip();
  const again = p.run("first-push");
  assert.notEqual(again.status, 0);
  assert.equal(p.tip(), first);
  assert.equal(p.status(), "has-base");
});

test("an origin that has the base is today's path: setup runs and first-push refuses", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  p.git("push", "-q", "origin", "HEAD:refs/heads/main");
  const before = p.tip();
  assert.equal(p.status(), "has-base");
  assert.equal(p.apply({}).status, 0);
  assert.notEqual(p.run("first-push").status, 0);
  assert.equal(p.tip(), before);
});

test("an origin with other branches only is refused, names them and gets no base", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  p.git("push", "-q", "origin", "HEAD:refs/heads/trunk");
  assert.equal(p.status(), "other-branches");
  const refused = p.run("first-push");
  assert.notEqual(refused.status, 0);
  assert.match(all(refused), /trunk/);
  assert.match(all(p.apply({})), /trunk/);
  assert.notEqual(tryGit(p.dir, "--git-dir", p.remote, "rev-parse", "--verify", "refs/heads/main").status, 0, "no base was created");
});

test("an origin with a tag and no branch counts as empty and keeps its tag", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  p.git("tag", "v1"); p.git("push", "-q", "origin", "v1");
  assert.equal(p.status(), "empty-origin");
  assert.equal(p.run("first-push").status, 0);
  assert.match(gitIn(p.dir, "--git-dir", p.remote, "tag", "-l"), /v1/);
  assert.equal(p.tip(), p.git("rev-parse", "HEAD"));
});

test("an unreadable origin stops with the command to retry, and a non-GitHub origin is named unsupported", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  p.git("remote", "set-url", "origin", path.join(p.dir, "missing.git"));
  assert.equal(p.status(), "unreadable-origin");
  const unread = p.run("first-push");
  assert.notEqual(unread.status, 0);
  assert.match(all(unread), /git ls-remote/);
  p.git("remote", "set-url", "origin", "https://gitlab.example/team/project.git");
  assert.equal(p.status(), "unsupported-origin");
  assert.match(all(p.apply({})), /not on GitHub/);
  assert.notEqual(p.run("first-push").status, 0);
});

test("a local path is no GitHub origin without TRICKSTER_TEST_ORIGIN, and then no push happens", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  p.env.TRICKSTER_TEST_ORIGIN = "";
  assert.equal(p.status(), "unsupported-origin");
  assert.notEqual(p.run("first-push").status, 0);
  assert.notEqual(tryGit(p.dir, "--git-dir", p.remote, "rev-parse", "--verify", "refs/heads/main").status, 0);
});

test("a no to every offer changes nothing and names the command to run by hand", { timeout: 120000 }, (t) => {
  const p = folder(t);
  assert.match(all(p.apply({})), /git init -b main/);
  assert.deepEqual(fs.readdirSync(p.main), []);
  assert.match(all(p.apply({ init: true })), /git commit/);
  assert.notEqual(tryGit(p.main, "rev-parse", "--verify", "HEAD").status, 0, "no commit");
  assert.match(all(p.apply({ init: true, commit: true })), /gh repo create/);
  assert.equal(p.git("remote"), "", "no origin");
  assert.deepEqual(p.calls().filter((c) => c[0] === "repo"), []);
});

test("gh not logged in, or the name taken: the commands are printed and setup goes on", { timeout: 120000 }, (t) => {
  for (const [key, why] of [["FRESH_NO_LOGIN", "not logged in"], ["FRESH_NAME_TAKEN", "name taken"]]) {
    const p = folder(t); p.env[key] = "1";
    const out = p.good({ init: true, commit: true, create: "private" });
    assert.match(out, /gh repo create/, why);
    assert.match(out, /git remote add origin/, why);
    assert.equal(p.git("remote"), "", why);
    assert.ok(fs.existsSync(path.join(p.main, "trickster.config.json")), `${why}: the rest of setup ran`);
  }
});

test("a rejected first push prints the remote's line and the state; the rerun goes on from there", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  const hook = path.join(p.remote, "hooks", "pre-receive");
  fs.writeFileSync(hook, "#!/bin/sh\necho 'test rejection' >&2\nexit 1\n", { mode: 0o755 });
  const failed = p.run("first-push");
  assert.notEqual(failed.status, 0);
  assert.match(all(failed), /test rejection/);
  assert.match(all(failed), /empty-origin/);
  fs.unlinkSync(hook);
  assert.equal(p.run("first-push").status, 0);
  assert.equal(p.status(), "has-base");
});

test("a base created between the check and the push is refused and never overwritten", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  const R = slash(p.remote), other = slash(path.join(p.dir, "other.txt"));
  fs.writeFileSync(path.join(p.main, ".git", "hooks", "pre-push"), `#!/bin/sh
T=$(git --git-dir="${R}" hash-object -w -t tree --stdin </dev/null)
C=$(git --git-dir="${R}" commit-tree "$T" -m other)
git --git-dir="${R}" update-ref refs/heads/main "$C"
echo "$C" > "${other}"
`, { mode: 0o755 });
  const r = p.run("first-push");
  assert.notEqual(r.status, 0, all(r));
  assert.equal(p.tip(), fs.readFileSync(path.join(p.dir, "other.txt"), "utf8").trim(), "the remote's own base stays");
});

test("an agent's first-push is refused and pushes nothing", { timeout: 120000 }, (t) => {
  const p = folder(t); p.committed();
  p.env.TRICKSTER_AGENT = "builder";
  const r = p.run("first-push");
  assert.notEqual(r.status, 0);
  assert.match(all(r), /agent|owner/i);
  assert.notEqual(tryGit(p.dir, "--git-dir", p.remote, "rev-parse", "--verify", "refs/heads/main").status, 0);
  p.env.TRICKSTER_AGENT = "";
  assert.equal(p.status(), "empty-origin");
});

test("a secret in a setup file stops the first commit with the hook's lines", { timeout: 120000 }, (t) => {
  const p = folder(t);
  put(p.main, "CLAUDE.md", `# games\nkey ${"AKIA"}${"QWERTYUIOPASDFGH"}\n`);
  const r = p.apply({ init: true, commit: true });
  assert.notEqual(r.status, 0, all(r));
  assert.match(all(r), /check-secrets/);
  assert.notEqual(tryGit(p.main, "rev-parse", "--verify", "HEAD").status, 0, "no commit");
});

test("git-guard allows one commit on the unborn base and refuses the next", { timeout: 120000 }, (t) => {
  const p = folder(t);
  gitIn(p.main, "init", "-q", "-b", "main"); put(p.main, "trickster.config.json", minimalConfig({ branches: { base: "main", live: "main" } })); gitIn(p.main, "add", "-A");
  const guard = () => spawnSync(process.execPath, [path.join(ROOT, "scripts", "git-guard.js"), "pre-commit"], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const first = guard();
  assert.equal(first.status, 0, all(first));
  gitIn(p.main, "-c", "user.name=Setup test", "-c", "user.email=test@example.com", "commit", "-q", "-m", "first");
  const next = guard();
  assert.equal(next.status, 1);
  assert.match(all(next), /protected/);
});

test("an origin URL with a token is read as GitHub and the token is never printed", { timeout: 120000 }, (t) => {
  const TOKEN = ["ghp", "tokenvaluenotreal"].join("_");
  const p = folder(t); p.committed();
  Object.assign(p.env, { https_proxy: "http://127.0.0.1:9", HTTPS_PROXY: "http://127.0.0.1:9" }); // no network: the read fails fast
  p.git("remote", "set-url", "origin", `https://x-access-token:${TOKEN}@github.com/o/r.git`);
  assert.equal(p.status(), "unreadable-origin", "a GitHub URL with userinfo is not unsupported");
  for (const r of [p.run("doctor", "--setup"), p.run("first-push"), p.apply({})]) assert.doesNotMatch(all(r), new RegExp(TOKEN));
  p.git("remote", "set-url", "origin", `https://x-access-token:${TOKEN}@gitlab.example/o/r.git`);
  assert.equal(p.status(), "unsupported-origin");
  for (const r of [p.run("doctor", "--setup"), p.run("first-push"), p.apply({})]) { assert.doesNotMatch(all(r), new RegExp(TOKEN)); }
  assert.match(all(p.run("first-push")), /not on GitHub/);
});

test("the first commit holds only setup's files: a file staged before stays staged and out of it", { timeout: 120000 }, (t) => {
  const p = folder(t);
  p.good({ init: true });
  put(p.main, "staged.txt", "mine\n"); p.git("add", "staged.txt");
  p.good({ init: true, commit: true });
  assert.ok(!p.git("show", "--name-only", "--format=", "HEAD").split(/\r?\n/).includes("staged.txt"));
  assert.match(p.git("status", "--short"), /^A\s+staged\.txt/m);
});
test("redact drops an ssh:// password and keeps the user, cutting at the last @ before the host (#451)", { timeout: 120000 }, () => {
  assert.deepEqual(["ssh://u:p@w@host/x", "https://u:p@w@host/x", "ssh://git@github.com/o/r"].map(require("../../scripts/install/repo-state").redact), ["ssh://u@host/x", "https://host/x", "ssh://git@github.com/o/r"]);
});
