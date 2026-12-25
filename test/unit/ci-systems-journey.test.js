// Linux and Windows per check (docs/specs/ci-systems.md, #957), Test plan "Journey": `trickster profile --ci`, ship's label
// and merge's wait, with a fake gh run by node that holds the repository variable (test/helpers/fake-gh-vars.js).
// Interfaces fixed here: the variable is TRICKSTER_CI_SYSTEMS, read and written through `gh variable` or `gh api .../actions/variables`;
// ship makes a draft ready with `gh pr ready <n>`; the label is set with `gh pr edit <n> --add-label trickster-full-check`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { profileProject } = require("../helpers/profile");
const { gating } = require("../helpers/merge-gate");
const { hosted, GITHUB } = require("../helpers/ci-hosted");
const { NAMES: [LINUX, WINDOWS], run: check, both } = require("../helpers/ci-clock");

const T = 240000;
const FAKE = path.join(ROOT, "test", "helpers", "fake-gh-vars.js");
const said = (done) => `${done.stdout}\n${done.stderr}`;
const writes = (calls) => calls.filter((a) => (a[0] === "variable" && ["set", "delete"].includes(a[1])) || (a[0] === "api" && /actions\/variables/.test(a[1]) && /POST|PATCH|PUT|DELETE|-f|-F|--field/.test(a.join(" "))));

/** a project on the GitHub route with a fake GitHub; `variable`: the value the variable holds first */
function systems(t, variable, prGate = {}) {
  const p = profileProject(t, { prGate: { ci: "github", requiredChecks: [LINUX, WINDOWS], ...prGate } });
  gitIn(p.main, "remote", "add", "origin", "https://github.com/acme/shop.git");
  p.gh = path.join(p.dir, "github.json");
  fs.writeFileSync(p.gh, "[]");
  p.env = { TRICKSTER_GH: FAKE, FAKE_GH_FILE: p.gh };
  if (variable !== undefined) fs.writeFileSync(`${p.gh}.vars`, JSON.stringify({ TRICKSTER_CI_SYSTEMS: variable }));
  p.stored = () => { try { return JSON.parse(fs.readFileSync(`${p.gh}.vars`, "utf8")).TRICKSTER_CI_SYSTEMS; } catch { return undefined; } };
  p.ci = (args, extra = {}) => p.run(["--ci", ...args], { ...p.env, ...extra });
  p.show = (extra = {}) => p.run([], { ...p.env, ...extra });
  p.calls = () => (fs.existsSync(`${p.gh}.calls`) ? fs.readFileSync(`${p.gh}.calls`, "utf8").trim().split("\n").map(JSON.parse) : []);
  return p;
}

test("--ci pr=linux,windows: GitHub holds only that, the table shows it and what merges wait for, profile shows it again", { timeout: T }, (t) => {
  const p = systems(t);
  const done = p.ci(["pr=linux,windows"]);
  assert.equal(done.status, 0, said(done));
  assert.deepEqual(JSON.parse(p.stored()), { pr: ["linux", "windows"] });
  for (const out of [done.stdout, p.show().stdout]) {
    assert.match(out, /^.*\bpr\b.*linux.*windows.*GitHub/im);
    assert.match(out, /^.*\bbuild\b.*linux.*default/im);
    assert.match(out, /^.*merge.*(waits|wait for)/im);
  }
});

test("--ci with several checks, then --ci default: only the changed ones are kept, default takes them away", { timeout: T }, (t) => {
  const p = systems(t);
  assert.equal(p.ci(["build=windows", "merge=linux"]).status, 0);
  assert.deepEqual(JSON.parse(p.stored()), { build: ["windows"], merge: ["linux"] });
  const done = p.ci(["default"]);
  assert.equal(done.status, 0, said(done));
  assert.ok(!p.stored() || p.stored() === "{}", `left: ${p.stored()}`);
  assert.match(done.stdout, /^.*\bbuild\b.*linux.*default/im);
});

test("--ci default with nothing changed says so and writes nothing", { timeout: T }, (t) => {
  const p = systems(t);
  const done = p.ci(["default"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /nothing|no change|already/i);
  assert.deepEqual(writes(p.calls()), []);
});

test("--ci refuses no system at all, an unknown system and an unknown check; nothing is written", { timeout: T }, (t) => {
  const p = systems(t, JSON.stringify({ main: ["linux"] }));
  for (const arg of ["pr=", "pr=macos", "weekly=linux", "pr=none"]) {
    const done = p.ci([arg]);
    assert.equal(done.status, 1, `${arg}: ${said(done)}`);
    assert.match(done.stderr, new RegExp(arg.split("=")[0]));
  }
  assert.equal(p.stored(), JSON.stringify({ main: ["linux"] }));
  assert.deepEqual(writes(p.calls()), []);
});

test("--ci: GitHub refuses (no right) or cannot be reached: exit 1 with the reason, nothing changed", { timeout: T }, (t) => {
  const p = systems(t, JSON.stringify({ main: ["linux"] }));
  const denied = p.ci(["pr=windows"], { FAKE_GH_VAR_DENIED: "1" });
  assert.equal(denied.status, 1, said(denied));
  assert.match(denied.stderr, /403|right|permission|not accessible/i);
  const down = p.ci(["pr=windows"], { FAKE_GH_DOWN: "1" });
  assert.equal(down.status, 1, said(down));
  assert.match(down.stderr, /connect|reach|GitHub/i);
  assert.equal(p.stored(), JSON.stringify({ main: ["linux"] }));
});

test("profile: GitHub not read says so with the config's lines; a broken value says the config counts; a teammate sees the same", { timeout: T }, (t) => {
  const p = systems(t, JSON.stringify({ pr: ["windows"] }));
  assert.match(p.show({ FAKE_GH_DOWN: "1" }).stdout, /GitHub's own setting not read/);
  assert.equal(p.show().stdout, p.run([], p.env, p.main).stdout, "another worktree of the clone, the same table");
  fs.writeFileSync(`${p.gh}.vars`, JSON.stringify({ TRICKSTER_CI_SYSTEMS: "{nope" }));
  const broken = p.show();
  assert.equal(broken.status, 0, said(broken));
  assert.match(broken.stdout, /broken|invalid/i);
  assert.match(broken.stdout, /^.*\bpr\b.*linux.*(config|default)/im);
});

test("a subagent and Away can print but not switch; nor can a subagent write the variable with gh", { timeout: T }, (t) => {
  const p = systems(t, JSON.stringify({ main: ["linux"] }));
  assert.equal(p.show({ TRICKSTER_AGENT: "a1" }).status, 0);
  const agent = p.ci(["pr=windows"], { TRICKSTER_AGENT: "a1" });
  assert.equal(agent.status, 1, said(agent));
  assert.match(agent.stderr, /owner/i);
  gitIn(p.main, "config", "--local", "trickster.mode", "away");
  const away = p.ci(["pr=windows"]);
  assert.equal(away.status, 1, said(away));
  assert.match(away.stderr, /away/i);
  assert.equal(p.stored(), JSON.stringify({ main: ["linux"] }));
  const { refusal } = require("../../scripts/hooks/fact-guard");
  for (const text of ["gh variable set TRICKSTER_CI_SYSTEMS --body '{}'", "gh variable delete TRICKSTER_CI_SYSTEMS", "gh api repos/a/b/actions/variables/TRICKSTER_CI_SYSTEMS -X PATCH -f value={}", "trickster profile --ci pr=windows",
    "trickster profile --ci=pr=windows", "gh -R a/b variable set X --body y", "gh variable remove TRICKSTER_CI_SYSTEMS",
    "gh api repos/a/b/actions/variables -f name=X -f value=y", "gh api orgs/a/actions/variables --input body.json",
    "gh api --method=POST repos/a/b/actions/variables", "gh api -XDELETE repos/a/b/actions/variables/X",
    "echo x | gh api repos/a/b/actions/variables/X --input -"]) {
    assert.ok(refusal(text), text);
  }
  assert.ok(!refusal("trickster profile"), "printing passes");
  assert.ok(!refusal("gh variable get TRICKSTER_CI_SYSTEMS"), "reading passes");
  assert.ok(!refusal("gh api repos/a/b/actions/variables/TRICKSTER_CI_SYSTEMS"), "reading through the api passes");
});

test("an older workflow file on main: --ci says it runs what it did before and changes nothing", { timeout: T }, (t) => {
  const p = systems(t);
  const flow = require("../../scripts/install/ci-workflow");
  const old = flow.historical(flow.limitsOf()).find((one) => /TRICKSTER_SERIAL/.test(one) && !/TRICKSTER_CI_SYSTEMS/.test(one));
  assert.ok(old, "the older text is kept");
  fs.mkdirSync(path.join(p.main, ".github", "workflows"), { recursive: true });
  fs.writeFileSync(path.join(p.main, flow.FLOW), old);
  gitIn(p.main, "add", "-A"); gitIn(p.main, "commit", "-qm", "the older workflow");
  const done = p.ci(["pr=linux,windows"]);
  assert.match(said(done), /the workflow on main is older: it runs what it did before; take the new file in with `trickster setup`/);
  assert.equal(p.stored(), undefined);
});

// --- ship: the label --------------------------------------------------------------------------------------------------
/** ship of a draft PR #1 of feature/x; `variable`: the variable's value; `labels`: labels the PR has already */
function shipDraft(t, variable, labels = []) {
  const p = gating(t, { prGate: { ...GITHUB, ciSystems: undefined } });
  p.env = { ...p.env, TRICKSTER_GH: FAKE };
  fs.writeFileSync(`${p.file}.vars`, JSON.stringify({ TRICKSTER_CI_SYSTEMS: variable }));
  p.commit("A/input.txt", "two");
  fs.writeFileSync(p.file, JSON.stringify([{ number: 1, state: "OPEN", isDraft: true, labels, title: "A change", body: "x", headRefName: "feature/x", headRefOid: "a".repeat(40), baseRefName: "main", url: "https://example.test/pr/1" }]));
  const done = p.run("ship", p.args);
  return { done, calls: p.calls(), p };
}
const full = (args) => args.some((one) => /trickster-full-check/.test(String(one)));

test("ship: a draft whose pr has more than build gets the label while still a draft, and ship says a full run starts", { timeout: T }, (t) => {
  const { done, calls } = shipDraft(t, JSON.stringify({ pr: ["linux", "windows"], build: ["linux"] }));
  assert.equal(done.status, 0, said(done));
  const ready = calls.findIndex((a) => a[0] === "pr" && a[1] === "ready");
  const label = calls.findIndex((a) => a.includes("--add-label") && full(a));
  assert.ok(label >= 0 && ready === -1, `ready ${ready}, label ${label}`);
  assert.match(said(done), /draft until its check is green/);
  assert.match(said(done), /full (check|run)/i);
});

test("ship: the label is there already: taken off and set again", { timeout: T }, (t) => {
  const { done, calls } = shipDraft(t, JSON.stringify({ pr: ["linux", "windows"], build: ["linux"] }), ["trickster-full-check"]);
  assert.equal(done.status, 0, said(done));
  const off = calls.findIndex((a) => a.includes("--remove-label") && full(a)), on = calls.findIndex((a) => a.includes("--add-label") && full(a));
  assert.ok(off >= 0 && on > off, `off ${off}, on ${on}`);
});

test("ship: a draft whose pr has nothing more than build: no label, no run", { timeout: T }, (t) => {
  const { done, calls } = shipDraft(t, JSON.stringify({ pr: ["linux"], build: ["linux", "windows"] }));
  assert.equal(done.status, 0, said(done));
  assert.ok(!calls.some(full), "no call names the label");
});

// --- merge: what it waits for ------------------------------------------------------------------------------------------
/** a PR on the GitHub route with checks `list`; `variable`: the variable (undefined: none) */
function merging(t, variable, list, options = {}) {
  const p = hosted(t, { checks: list, ...options });
  p.env.TRICKSTER_GH = FAKE;
  if (variable !== undefined) fs.writeFileSync(`${p.file}.vars`, JSON.stringify({ TRICKSTER_CI_SYSTEMS: variable }));
  return p;
}
const mergedPr = (p) => p.merged();

test("merge with Linux off and Windows on waits for Windows only, and says Linux is off for this check", { timeout: T }, (t) => {
  const p = merging(t, JSON.stringify({ pr: ["windows"] }), [check(LINUX, "skipping"), check(WINDOWS)]);
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  assert.ok(mergedPr(p));
  assert.match(p.say(done), /^.*(ubuntu|linux).*off for this check/im);
  assert.doesNotMatch(p.say(done), /(ubuntu|linux).*(red|missing|pending)/i);
});

test("merge after the setting changed: a skipped needed system is not green, one full run starts and merge waits for it", { timeout: T }, (t) => {
  const p = merging(t, JSON.stringify({ pr: ["windows"] }), [check(LINUX), check(WINDOWS, "skipping")], { on: (n, tools) => { if (n === 1) tools.green(); } });
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  assert.ok(p.calls().some((a) => a.includes("--add-label") && full(a)), "the full run was asked for");
  assert.ok(mergedPr(p));
});

test("merge when the label is on the PR already: taken off and set again, so a new run starts", { timeout: T }, (t) => {
  const p = merging(t, JSON.stringify({ pr: ["windows"] }), [check(LINUX), check(WINDOWS, "skipping")], { on: (n, tools) => { if (n === 1) tools.green(); } });
  const prs = JSON.parse(fs.readFileSync(p.file, "utf8"));
  fs.writeFileSync(p.file, JSON.stringify(prs.map((pr) => ({ ...pr, labels: [{ name: "trickster-full-check" }] }))));
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  const calls = p.calls();
  const off = calls.findIndex((a) => a.includes("--remove-label") && full(a)), on = calls.findIndex((a) => a.includes("--add-label") && full(a));
  assert.ok(off >= 0 && on > off, `off ${off}, on ${on}`);
});

test("merge stops with the reason when the full run cannot be asked for or never shows within 2 minutes", { timeout: T }, (t) => {
  const list = [check(LINUX), check(WINDOWS, "skipping")], variable = JSON.stringify({ pr: ["windows"] });
  const refused = merging(t, variable, list);
  const one = refused.merge({ FAKE_GH_LABEL_DENIED: "1" });
  assert.equal(one.status, 1, refused.say(one));
  assert.match(refused.say(one), /label|403|full/i);
  const silent = merging(t, variable, list);
  const two = silent.merge();
  assert.equal(two.status, 1, silent.say(two));
  assert.match(silent.say(two), /no new run|did not (start|show)|2 minutes/i);
  assert.ok(!mergedPr(refused) && !mergedPr(silent));
  assert.ok(silent.waits() <= 12, `${silent.waits()} waits of 15 s: no endless wait`);
});

test("merge stops when the variable is broken or not readable, and merges nothing; a missing one lets the config count", { timeout: T }, (t) => {
  for (const [variable, extra] of [["{nope", {}], [JSON.stringify({ pr: ["windows"] }), { FAKE_GH_VAR_UNREADABLE: "1" }]]) {
    const p = merging(t, variable, both());
    const done = p.merge(extra);
    assert.equal(done.status, 1, p.say(done));
    assert.match(p.say(done), /TRICKSTER_CI_SYSTEMS|variable/);
    assert.ok(!mergedPr(p));
  }
  const none = merging(t, undefined, both());
  assert.equal(none.merge().status, 0);
});

test("merge under strict adds only the systems pr runs: Windows off in pr is not waited for", { timeout: T }, (t) => {
  const p = merging(t, undefined, [check(LINUX), check(WINDOWS, "skipping")], { prGate: { ...GITHUB, ciSystems: undefined, requiredChecks: [LINUX], profiles: { default: "strict", strict: { review: "none" } } } });
  // #1307: about the CI systems, so the strict profile asks no review here
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  assert.match(p.say(done), /^.*windows.*off for this check/im);
  assert.ok(mergedPr(p));
});
