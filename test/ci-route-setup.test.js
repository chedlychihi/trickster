// The generated GitHub workflow (docs/specs/ci-route.md, value 8; Build parts 9c-b item 1): `trickster setup` on
// prGate.ci "github" writes it, `trickster update` rewrites its pin. The trickster repository is faked (ci-flow.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PIN, ROOT } = require("./helpers/project");
const { NAMES } = require("./helpers/ci-clock");
const { OWNER } = require("../hooks/pinned");
const { FLOW, trickster, publicEnv, cli, setup, configured, withLimits } = require("./helpers/ci-flow");

const slow = { timeout: 240000 };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/** setup on a github-route project: the workflow it wrote, comments dropped, and the saved pin's commit */
function generated(t, extra = {}) {
  const p = configured(t, undefined, extra);
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  assert.ok(fs.existsSync(p.flow), `setup wrote no ${FLOW}:\n${done.text}`);
  return { ...p, yml: fs.readFileSync(p.flow, "utf8").replace(/\r\n/g, "\n").replace(/(^|\s)#.*$/gm, "$1") };
}

test("setup writes the trickster-ci workflow: one check job on both systems, PR, manual and nightly runs, Node 22", slow, (t) => {
  const { yml } = generated(t);
  assert.match(yml, /^name: trickster-ci\s*$/m);
  assert.match(yml, /^jobs:\n\s+check:\s*$/m);
  assert.match(yml, /os: \$\{\{ fromJSON\(github\.event_name == 'pull_request' && '\["ubuntu-latest"\]' \|\| '\["ubuntu-latest","windows-latest"\]'\) \}\}/, "#865: Windows off pull requests");
  assert.match(yml, /runs-on:\s*\$\{\{\s*matrix\.os\s*\}\}/);
  for (const trigger of ["pull_request", "push", "workflow_dispatch", "schedule"]) assert.match(yml, new RegExp(`^\\s+${trigger}:`, "m"), trigger);
  assert.match(yml, /timeout-minutes:\s*\$\{\{ matrix\.os == 'windows-latest' && 60 \|\| 30 \}\}/);
  assert.match(yml, /group:\s*trickster-ci-\$\{\{ github\.event_name == 'pull_request' && github\.ref \|\| github\.run_id \}\}\s*\n\s*cancel-in-progress:\s*true/);
  assert.match(yml, /node-version:\s*["']?22["']?/);
});

test("setup writes a workflow with a read-only token, no secrets, no base-token trigger and actions pinned as this repo's trickster-ci.yml", slow, (t) => {
  const { yml } = generated(t);
  assert.match(yml, /^permissions:\n\s+contents: read\s*\n(?=\S|\n)/m);
  assert.equal(yml.match(/permissions:/g).length, 1, "no job widens it");
  assert.doesNotMatch(yml, /secrets\.|pull_request_target|: write\b/);
  const pins = fs.readFileSync(path.join(ROOT, ".github", "workflows", "trickster-ci.yml"), "utf8").match(/actions\/[\w-]+@[0-9a-f]{40}/g);
  const used = [...yml.matchAll(/uses:\s*(\S+)/g)].map((found) => found[1]);
  assert.ok(used.length >= 3, "two checkouts and setup-node");
  for (const one of used) assert.ok(pins.includes(one), one);
});

test("setup writes two checkouts: trickster at the saved pin's commit in pin/, asserted after the PR in project/", slow, (t) => {
  const { yml, commit } = generated(t);
  const steps = yml.split(/\n\s*- (?=uses:|name:|run:)/);
  const pin = steps.findIndex((step) => /path:\s*pin\b/.test(step));
  const project = steps.findIndex((step) => /path:\s*project\b/.test(step));
  const asserted = steps.findIndex((step) => step.includes("rev-parse HEAD") && step.includes(commit));
  assert.ok(pin >= 0 && pin < project && project < asserted, `pin ${pin}, project ${project}, assert ${asserted}`);
  assert.match(steps[pin], new RegExp(`repository:\\s*["']?${OWNER}/trickster["']?\\s`));
  assert.match(steps[pin], new RegExp(`ref:\\s*["']?${commit}\\b`));
  assert.doesNotMatch(steps[project], /\bref:|repository:/);
  assert.match(steps[project], /fetch-depth:\s*0\b/);
  for (const at of [pin, project]) assert.match(steps[at], /persist-credentials:\s*false/);
  assert.match(steps[asserted], /working-directory:\s*pin\b|git -C ["']?pin\b|cd ["']?pin\b/);
});

test("setup writes a workflow that checks with the pinned copy only: per PR the selected lanes, nightly every lane", slow, (t) => {
  const { yml } = generated(t);
  assert.doesNotMatch(yml, /export GITHUB_WORKSPACE/, "the runner's workspace is never rewritten");
  assert.match(yml, /run: node \.\.\/pin\/bin\/trickster\.js check --no-post/);
  assert.match(yml, /run: node \.\.\/pin\/bin\/trickster\.js check --all --no-post/);
  assert.match(yml, /node \.\.\/pin\/bin\/trickster\.js check --no-post/);
  assert.match(yml, /node \.\.\/pin\/bin\/trickster\.js check --all --no-post/);
  assert.match(yml, /working-directory:\s*project\b/);
  assert.match(yml, /github\.event_name\s*[!=]=\s*'schedule'/, "the full run is the scheduled one");
  assert.doesNotMatch(yml, /\bnpx\b|\.trickster\/pkg/);
  for (const [, run] of yml.matchAll(/\brun:[ \t]*([|>]-?\n(?:[ \t]{8,}.*\n)+|.*)/g)) assert.doesNotMatch(run, /\$\{\{/, run);
});

test("setup writes a workflow that runs approve --all in project/ right before each check step", slow, (t) => {
  const { yml } = generated(t);
  const steps = yml.split(/\n\s*- (?=uses:|name:|run:)/);
  const checks = steps.map((step, at) => (/\brun:[ \t]*node \.\.\/pin\/bin\/trickster\.js check\b/.test(step) ? at : -1)).filter((at) => at >= 0);
  assert.equal(checks.length, 2, "the PR check step and the nightly one");
  for (const at of checks) {
    assert.match(steps[at - 1], /\brun:[ \t]*node \.\.\/pin\/bin\/trickster\.js approve --all\s*$/m, `step ${at - 1} approves`);
    assert.match(steps[at - 1], /working-directory:\s*project\b/);
  }
  assert.doesNotMatch(yml, /GITHUB_WORKSPACE/, "no marker is exported or read");
});

test("setup writes the saved commit even when the tag has moved since", slow, (t) => {
  const p = configured(t);
  const source = trickster();
  source.git("commit", "-q", "--allow-empty", "-m", "moved");
  source.git("tag", "-f", "-a", `v${PIN}`, "-m", "moved");
  t.after(() => source.git("tag", "-f", "-a", `v${PIN}`, "-m", `v${PIN}`, p.commit));
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  assert.ok(fs.existsSync(p.flow), `setup wrote no ${FLOW}:\n${done.text}`);
  const yml = fs.readFileSync(p.flow, "utf8");
  assert.ok(yml.includes(p.commit));
  assert.ok(!yml.includes(source.commitOf(`v${PIN}`)));
});

test("setup adds the ubuntu check only when no generated name is listed, keeping the others; on local it writes no workflow (#673 A2)", slow, (t) => {
  const local = configured(t, { ci: "local", requiredChecks: ["lint"] });
  assert.equal(setup(local).status, 0);
  assert.equal(fs.existsSync(path.join(local.main, ".github")), false);
  assert.deepEqual(read(local.config).prGate.requiredChecks, ["lint"]);
  for (const [requiredChecks, kept] of [[["lint"], [NAMES[0], "lint"]], [[NAMES[1], "lint"], [NAMES[1], "lint"]], [NAMES, NAMES]]) {
    const p = configured(t, { ci: "github", requiredChecks });
    const done = setup(p);
    assert.equal(done.status, 0, done.text);
    assert.deepEqual([...read(p.config).prGate.requiredChecks].sort(), [...kept].sort());
  }
});

test("setup never overwrites an existing trickster-ci workflow: it names it and stops", slow, (t) => {
  const p = configured(t);
  fs.mkdirSync(path.dirname(p.flow), { recursive: true });
  fs.writeFileSync(p.flow, "name: mine\n");
  const done = setup(p);
  assert.notEqual(done.status, 0, done.text);
  assert.ok(done.text.includes(FLOW), done.text);
  assert.equal(fs.readFileSync(p.flow, "utf8"), "name: mine\n");
});

/** A folder outside every project, removed after the test */
function outside(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster outside é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}

test("setup refuses a linked .github or workflows folder and writes nothing through it", slow, async (t) => {
  for (const part of [".github", ".github/workflows"]) await t.test(part, (t) => {
    const p = configured(t);
    const target = outside(t);
    fs.mkdirSync(path.dirname(path.join(p.main, part)), { recursive: true });
    fs.symlinkSync(target, path.join(p.main, part), "junction");
    const done = setup(p);
    assert.notEqual(done.status, 0, done.text);
    assert.match(done.text, /link|junction/i);
    assert.deepEqual(fs.readdirSync(target), []);
  });
});

test("setup refuses a pin whose source is not publicly readable and writes no workflow", slow, (t) => {
  const p = configured(t);
  const done = setup(p, publicEnv(path.join(p.dir, "no such repository")));
  assert.notEqual(done.status, 0, done.text);
  assert.match(done.text, /public|read/i);
  assert.equal(fs.existsSync(p.flow), false);
});

/** A dev-channel project whose workflow setup wrote, then aged: it names another commit, as after a pin move */
function aged(t) {
  const p = configured(t, undefined, { trickster: "dev", channel: "dev" });
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  assert.ok(fs.existsSync(p.flow), `setup wrote no ${FLOW}:\n${done.text}`);
  p.fresh = fs.readFileSync(p.flow, "utf8");
  assert.ok(p.fresh.includes(p.commit), "the dev channel writes the saved dev version's commit");
  p.stale = p.fresh.split(p.commit).join("a".repeat(40));
  fs.writeFileSync(p.flow, p.stale);
  return p;
}

test("update rewrites the workflow's pin to the commit of the version it saved", slow, (t) => {
  const p = aged(t);
  const done = cli(p.main, ["update"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(fs.readFileSync(p.flow, "utf8"), p.fresh);
});

test("update refuses to rewrite the workflow through a linked .github", slow, (t) => {
  const p = aged(t);
  const target = path.join(outside(t), "github");
  fs.renameSync(path.join(p.main, ".github"), target);
  fs.symlinkSync(target, path.join(p.main, ".github"), "junction");
  const done = cli(p.main, ["update"]);
  assert.notEqual(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout + done.stderr, /link|junction/i);
  assert.equal(fs.readFileSync(path.join(target, "workflows", "trickster-ci.yml"), "utf8"), p.stale);
});

test("Pin move: setup without a saved pin refuses without writing project files", slow, (t) => {
  const p = configured(t);
  fs.unlinkSync(path.join(p.main, ".trickster/pkg", `v${PIN}.json`));
  const before = fs.readFileSync(p.config);
  const done = setup(p);
  assert.notEqual(done.status, 0, done.text);
  assert.match(done.text, /saved pin|saved.*commit/i);
  assert.deepEqual(fs.readFileSync(p.config), before);
  for (const file of [p.flow, path.join(p.main, ".claude"), path.join(p.main, "CLAUDE.md")]) assert.equal(fs.existsSync(file), false);
});

test("Pin move: setup on an identical workflow leaves its bytes and timestamp alone", slow, (t) => {
  const p = generated(t), before = fs.readFileSync(p.flow);
  fs.utimesSync(p.flow, 1000000000, 1000000000);
  const stamp = fs.statSync(p.flow).mtimeMs;
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  assert.deepEqual(fs.readFileSync(p.flow), before);
  assert.equal(fs.statSync(p.flow).mtimeMs, stamp);
});

test("Pin move: update names and leaves an absent or hand-edited workflow", slow, async (t) => {
  for (const edited of [null, "name: mine\n", "# edited\n"]) await t.test(String(edited), (t) => {
    const p = generated(t, { trickster: "dev", channel: "dev" });
    if (edited === null) fs.unlinkSync(p.flow);
    else fs.writeFileSync(p.flow, edited === "# edited\n" ? fs.readFileSync(p.flow, "utf8") + edited : edited);
    const before = fs.existsSync(p.flow) ? fs.readFileSync(p.flow) : null;
    const done = cli(p.main, ["update"]);
    assert.equal(done.status, 0, done.stdout + done.stderr);
    assert.ok((done.stdout + done.stderr).includes(FLOW));
    assert.deepEqual(fs.existsSync(p.flow) ? fs.readFileSync(p.flow) : null, before);
  });
});

function checkoutCRLF(p) {
  p.git("config", "core.autocrlf", "true");
  p.git("-c", "core.autocrlf=true", "add", "--", FLOW);
  p.git("commit", "-qm", "generated workflow");
  fs.unlinkSync(p.flow);
  p.git("-c", "core.autocrlf=true", "checkout", "--", FLOW);
  const bytes = fs.readFileSync(p.flow);
  assert.match(bytes.toString(), /\r\n/);
  return bytes;
}

test("setup treats a committed workflow checked out with autocrlf=true as identical", slow, (t) => {
  const p = generated(t), before = checkoutCRLF(p);
  fs.utimesSync(p.flow, 1000000000, 1000000000);
  const stamp = fs.statSync(p.flow).mtimeMs;
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  assert.deepEqual(fs.readFileSync(p.flow), before);
  assert.equal(fs.statSync(p.flow).mtimeMs, stamp);
});

test("update rewrites the pin of a committed workflow checked out with autocrlf=true", slow, (t) => {
  const p = aged(t);
  checkoutCRLF(p);
  const done = cli(p.main, ["update"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(fs.readFileSync(p.flow, "utf8").replace(/\r\n/g, "\n"), p.fresh);
});

test("restoring a rewritten CRLF workflow preserves its original checkout bytes", slow, (t) => {
  const p = aged(t), before = checkoutCRLF(p);
  const workflow = require("../scripts/install/ci-file").update(p.main, read(p.config), () => {});
  workflow.save(p.commit);
  assert.equal(fs.readFileSync(p.flow, "utf8"), p.fresh);
  workflow.restore();
  assert.deepEqual(fs.readFileSync(p.flow), before);
});
test("update keeps a configured prGate.ciJobMinutes when it rewrites the pin (#751)", slow, (t) => {
  const p = aged(t), c = read(p.config), at = (s) => withLimits(s, 45, 45);
  fs.writeFileSync(p.flow, at(p.stale));
  require("../scripts/install/ci-file").update(p.main, { ...c, prGate: { ...c.prGate, ciJobMinutes: 45 } }, () => {}).save(p.commit);
  assert.equal(fs.readFileSync(p.flow, "utf8"), at(p.fresh));
});
