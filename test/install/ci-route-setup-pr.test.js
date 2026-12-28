// Journey ci (#1326, docs/specs/first-hour.md, build item 11): the setup pull request checks itself. Beside
// ci-route-setup.test.js, which is at the line limit. The trickster repository is faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, gitIn } = require("../helpers/project");
const { publicEnv, cli } = require("../helpers/ci-flow");
const { tagRepo } = require("../helpers/dev-pin");
const { limitsOf } = require("../../scripts/install/ci-workflow");

const slow = { timeout: 240000 };

/** A folder outside every project, removed after the test */
function outside(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster outside é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}

/** The fetch step's script, run as the workflow runs it: in a folder holding `project`, the checkout of the PR */
function fetchStep(t) {
  const yml = require("../../scripts/install/ci-workflow").generate(undefined, limitsOf());
  const step = yml.split(/^      - name: /m).find((one) => one.startsWith("Fetch the trickster version"));
  const script = /<<'JS'\n([\s\S]*?)\n\s*JS\s*\n/.exec(step)[1];
  const env = [...(/^        env:\n((?:          .*\n)+)/m.exec(step)?.[1] ?? "").matchAll(/^          ([\w-]+): (.*)$/gm)];
  const releases = publicEnv(tagRepo(t, ["v1.0.0", "v1.1.0"]));

  const upstream = outside(t);
  const git = (...args) => gitIn(upstream, ...args).trim();
  git("init", "-q", "-b", "main"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t"); git("config", "commit.gpgsign", "false");
  const commit = (branch, from, files) => {
    git("switch", "-q", "-C", branch, from);
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(upstream, file), text);
    git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", branch);
    return git("rev-parse", "HEAD");
  };
  fs.writeFileSync(path.join(upstream, "readme.txt"), "x");
  git("add", "-A"); git("commit", "-q", "-m", "first");
  const bare = git("rev-parse", "HEAD");
  const pinned = (version) => ({ "trickster.config.json": JSON.stringify({ pin: version }) });
  const shas = { bare, configured: commit("configured", bare, pinned("1.0.0")), side: commit("side", bare, { "side.txt": "x" }), head: commit("setup", bare, pinned("1.1.0")) };

  /** { status, out } of the step for a pull request on `base`, with `branch` as the repository's default branch */
  const run = (base, branch) => {
    git("symbolic-ref", "HEAD", `refs/heads/${branch}`);
    const work = outside(t), checkout = path.join(work, "project");
    // as actions/checkout with fetch-depth 0 leaves it: every branch under origin/, a detached head, no origin/HEAD
    fs.mkdirSync(checkout);
    gitIn(checkout, "init", "-q");
    gitIn(checkout, "remote", "add", "origin", upstream);
    gitIn(checkout, "fetch", "-q", "origin", "+refs/heads/*:refs/remotes/origin/*");
    gitIn(checkout, "checkout", "-q", "--detach", shas.head);
    const event = path.join(work, "event.json");
    fs.writeFileSync(event, JSON.stringify({ repository: { default_branch: branch }, pull_request: { base: { sha: base }, head: { sha: shas.head } } }));
    const values = { "github.event.pull_request.base.sha": base, "github.event.pull_request.head.sha": shas.head, "github.sha": shas.head,
      "github.event.repository.default_branch": branch, "github.event_name": "pull_request", "github.token": "" };
    const own = Object.fromEntries(env.map(([, name, value]) => [name, value.replace(/\$\{\{\s*(.*?)\s*\}\}/g, (all, key) => {
      assert.ok(Object.hasOwn(values, key), `the fetch step uses ${all}: give this test its value`);
      return values[key];
    })]));
    const done = spawnSync(process.execPath, ["-"], { cwd: work, input: script, encoding: "utf8", windowsHide: true, timeout: 120000,
      env: { ...process.env, ...releases, GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: event, ...own } });
    return { status: done.status, out: `${done.stdout}\n${done.stderr}` };
  };
  return { shas, run };
}

test("the fetch step reads the base's config, and the PR's own only when neither the base commit nor the default branch has one", slow, (t) => {
  const { shas, run } = fetchStep(t);
  const based = run(shas.configured, "main");
  assert.equal(based.status, 0, based.out);
  assert.match(based.out, /trickster v1\.0\.0 commit/, "the base's config picks, not the PR's");
  assert.notEqual(run("f".repeat(40), "main").status, 0, "an unknown base fails");
  const side = run(shas.side, "configured");
  assert.notEqual(side.status, 0, `a side branch without a config while the default has one: ${side.out}`);
  const first = run(shas.bare, "main");
  assert.equal(first.status, 0, first.out);
  assert.match(first.out, /trickster v1\.1\.0 commit/, "the setup PR's own config");
});

test("check --plan on a base without a config plans every lane of the PR's own", slow, (t) => {
  const p = project(t, { config: null });
  bareRemote(p);
  const lanes = ["unit", "docs"].map((name) => ({ name, command: `node ${name}.js`, files: [`${name}/**`] }));
  p.git("switch", "-q", "-c", "setup"); // a runner has one checkout: the PR's
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), minimalConfig({ branches: { base: "main", live: "main" }, lanes }));
  p.git("add", "-A"); p.git("commit", "-qm", "Set up trickster");
  const done = cli(p.main, ["check", "--plan"], { GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR: "", TRICKSTER_CI_SYSTEMS: "", TRICKSTER_PR_DRAFT: "", TRICKSTER_SERIAL: "" });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const planned = JSON.parse(/^lanes=(.*)$/m.exec(done.stdout)[1]).join(" ");
  for (const { name } of lanes) assert.ok(planned.includes(name), `${name} is planned: ${planned}`);
});

test("every workflow text a release wrote before stays recognised", slow, () => {
  // sha256 of the five older templates and of the parallel text of 0.1.4-dev.472, at the built-in limits
  const released = ["5e33a49cef74b986e0f668272f6b2c32e339b85dc778fdb1aa8933a9c5ca4bea", "2dd5c378a9fe6b6f397ba6d37b35248981967fe9743983ab75595162042fb64a",
    "f7337419c13a3fa920703df0df6a4f66818d66e981a37a221c52cb1191f99f14", "10dacc74b6ca932ea2a6ea76032ae6350c56cfefe406d2b925e36689e191cd1b",
    "2c2d2b26fee9183be6f1a50ad99e30f97f7a38f86fb3819e8f5bb63dbd81c010", "e5ac7aeb3868bd77ed9ef30cdbf8a80fd2a20a991912efab59aef008fc090771"];
  const { generate, historical } = require("../../scripts/install/ci-workflow");
  const sha = (text) => require("node:crypto").createHash("sha256").update(text).digest("hex");
  const minutes = { linux: 30, windows: 60 };
  assert.deepEqual(historical(minutes).map(sha), released, "the older texts, today's last");
  assert.ok(!released.includes(sha(generate(undefined, minutes))), "generate() writes the new steps");
});
