// Lane approvals from chat (docs/specs/ship-merge.md, Test plan "Approvals"): `trickster ship` and `trickster check` list
// the unapproved lanes (a lane the branch adds or changes, a screenshot lane, a custom local-check, one the base merged
// in) before running a lane or pushing, each with the one line that approves it; ship stops with exit 5. Fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, minimalConfig, gitIn, saveCopy, copyTree } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { put, log } = require("../helpers/ship");

const REPLY = /^Approved in this clone: lane (\S+) runs .*; saved in /;
const real = (file) => fs.realpathSync.native(file);
const pushed = (p) => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
/** a branch config: the fixture's, with changes */
const branchConfig = (p, change) => p.commit("trickster.config.json", minimalConfig({ ...p.config, ...change }));
/** the `node "<cli>" approve <lane>` line of an output: the CLI path it names */
const approveLine = (text, lane) => new RegExp(`node "([^"]+)" approve ${lane}\\b`).exec(text)?.[1];
const refused = (p, run, lanes) => {
  for (const lane of lanes) assert.ok(approveLine(run.stderr, lane), `${lane}: the approve line is in\n${run.stderr}`);
  assert.match(run.stderr, /Unapproved lanes/); assert.equal(p.ran().length, 0, "no lane ran");
};

test("a branch adding a lane, an extension lane and a custom local-check: ship exits 5 before any push or gh call; check lists the same; approved, it ships", (t) => {
  const p = gating(t);
  const [lane, extra] = [p.lane("C", "C", ["C/**"]), p.lane("E", "E", ["E/**"])];
  const check = p.lane("local-check", ".", []).command;
  branchConfig(p, { lanes: [...p.config.lanes, lane], extensions: [{ kind: "lane", ...extra }], prGate: { localCheck: check } });
  p.commit("C/input.txt", "x"); p.commit("E/input.txt", "x");
  const stopped = p.run("ship", p.args);
  assert.equal(stopped.status, 5, p.say(stopped));
  refused(p, stopped, ["C", "E", "local-check"]);
  for (const command of [lane.command, extra.command, check]) assert.ok(stopped.stderr.includes(command), `the list names ${command}`);
  assert.deepEqual(p.calls(), [], "no gh call"); assert.equal(pushed(p), false, "nothing pushed");
  assert.deepEqual([log(p).at(-1).status, log(p).at(-1).reason], ["red", "unapproved"]);
  for (const args of [[], ["--all"]]) {
    const listed = p.run("check", args);
    assert.equal(listed.status, 1, p.say(listed)); refused(p, listed, ["C", "E", "local-check"]);
  }
  for (const name of ["C", "E", "local-check"]) assert.equal(p.run("approve", [name]).status, 0, name);
  const shipped = p.run("ship", p.args);
  assert.equal(shipped.status, 0, p.say(shipped));
  assert.ok(pushed(p), "pushed"); assert.ok(["C", "E", "local-check"].every((name) => p.ran().includes(name)), `ran: ${p.ran()}`);
});

test("a branch adding a screenshot lane: ship exits 5 listing it; `approve screenshot` approves that command", (t) => {
  const p = gating(t);
  const command = p.lane("screenshot", ".", []).command;
  branchConfig(p, { ui: { screenshotLane: { command, url: "http://127.0.0.1:9/", pages: ["/"] } } });
  p.commit("A/input.txt", "x");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 5, p.say(run)); refused(p, run, ["screenshot"]);
  assert.ok(run.stderr.includes(command)); assert.deepEqual(p.calls(), []);
  assert.match(p.run("approve", ["screenshot"]).stdout, REPLY);
});

test("a branch changing ui.browser lists the screenshot lane again, naming the browser, until it is approved", (t) => {
  const p = gating(t);
  const command = p.lane("screenshot", ".", []).command;
  const lane = { command, url: "http://127.0.0.1:9/", pages: ["/"] };
  branchConfig(p, { ui: { screenshotLane: lane } });
  assert.equal(p.run("approve", ["screenshot"]).status, 0, "the server command is approved");
  const browser = path.join(p.dir, "other browser", "chrome.exe");
  branchConfig(p, { ui: { screenshotLane: lane, browser } });
  p.commit("A/input.txt", "x");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 5, p.say(run)); refused(p, run, ["screenshot"]);
  assert.ok(run.stderr.includes(browser), `the list names the browser ${browser}`);
  const checked = p.run("check", []);
  assert.equal(checked.status, 1, p.say(checked)); refused(p, checked, ["screenshot"]);
  const approved = p.run("approve", ["screenshot"]);
  assert.match(approved.stdout, REPLY); assert.ok(approved.stdout.includes(browser), approved.stdout);
  assert.equal(p.run("ship", p.args).status, 0, "approved, it ships");
});

test("the base merged in by syncBase adds an unapproved lane: exit 5 after the sync, nothing pushed", (t) => {
  const p = gating(t);
  p.commit("D/input.txt", "x"); // before the sync no lane covers it: the fallback lane B, approved
  p.onBase("trickster.config.json", minimalConfig({ ...p.config, lanes: [...p.config.lanes, p.lane("D", "D", ["D/**"])] }));
  const run = p.run("ship", p.args);
  assert.equal(run.status, 5, p.say(run)); refused(p, run, ["D"]);
  assert.equal(gitIn(p.wt, "merge-base", "--is-ancestor", "origin/main", "HEAD") === "", true, "the base was merged in first");
  assert.deepEqual(p.calls(), []); assert.equal(pushed(p), false);
});

test("a dirty tree or a bad body still exits 2 before the list", (t) => {
  const p = gating(t);
  put(p.wt, ".github/pull_request_template.md", "## Changes\nDescribe here\n\n## Tests\nDescribe tests\n");
  branchConfig(p, { lanes: [...p.config.lanes, p.lane("C", "C", ["C/**"])] }); p.commit("C/input.txt", "x");
  put(p.wt, "scratch.txt", "x");
  assert.equal(p.run("ship", p.args).status, 2, "dirty");
  fs.unlinkSync(path.join(p.wt, "scratch.txt"));
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n");
  assert.equal(p.run("ship", p.args).status, 2, "body lacks the template's ## Tests");
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n\n## Tests\nRan the lanes.\n");
  assert.equal(p.run("ship", p.args).status, 5, "only now the list");
});

test("a changed command, or a new env.pass name, against the merge-base config lists the lane again, selected or not", (t) => {
  const p = gating(t);
  const docs = { ...p.config.lanes[0], command: `${p.config.lanes[0].command} --changed` }; // docs: no docs file changes
  branchConfig(p, { lanes: [docs, ...p.config.lanes.slice(1)] }); p.commit("A/input.txt", "x");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 5, p.say(run)); refused(p, run, ["docs"]);
  assert.ok(run.stderr.includes(docs.command)); assert.doesNotMatch(run.stderr, /approve B\b/);
  const q = gating(t);
  branchConfig(q, { env: { pass: ["TOKEN_X"] } }); q.commit("A/input.txt", "x");
  const named = q.run("ship", q.args);
  assert.equal(named.status, 5, q.say(named)); refused(q, named, ["A"]);
  assert.match(named.stderr, /A: .*with env\.pass TOKEN_X/);
});

test("check --all lists every unapproved lane the same way and runs none", (t) => {
  const p = gating(t); p.noApprovals();
  const run = p.run("check", ["--all"]);
  assert.equal(run.status, 1, p.say(run)); refused(p, run, ["docs", "A", "B"]);
});

/** a checkout of this package in a folder with spaces and non-ASCII letters, that is not a pinned copy */
function otherCheckout(p) {
  const root = path.join(p.dir, "ünï checkout");
  for (const part of ["bin", "scripts", "hooks", "package.json"]) copyTree(path.join(ROOT, part), path.join(root, part));
  return path.join(root, "bin", "trickster.js");
}
const viaCli = (p, cli, args) => spawnSync(process.execPath, [cli, ...args], { cwd: p.wt, env: p.env, encoding: "utf8", windowsHide: true, timeout: 120000 });

test("the approve line: a pinned copy run in a worktree names the main checkout's copy; another checkout names its own; the line runs", (t) => {
  const p = gating(t);
  branchConfig(p, { lanes: [...p.config.lanes, p.lane("C", "C", ["C/**"])] }); p.commit("C/input.txt", "x");
  saveCopy(p.main); saveCopy(p.wt); // a pinned copy in the main checkout's state, and one a worktree must never name
  const pinned = viaCli(p, path.join(p.wt, ".trickster", "pkg", `v${PIN}`, "bin", "trickster.js"), ["check"]);
  assert.equal(pinned.status, 1, p.say(pinned));
  const named = approveLine(pinned.stderr, "C");
  assert.ok(named && !named.includes("\\"), `forward slashes: ${named}`);
  assert.equal(real(named), real(path.join(p.main, ".trickster", "pkg", `v${PIN}`, "bin", "trickster.js")));
  const other = otherCheckout(p);
  const run = viaCli(p, other, ["check"]);
  const own = approveLine(run.stderr, "C");
  assert.ok(own && !own.includes("\\"), `forward slashes: ${own}`);
  assert.equal(real(own), real(other));
  const saved = viaCli(p, own, ["approve", "C"]); // the printed line, run
  assert.equal(saved.status, 0, p.say(saved)); assert.match(saved.stdout, REPLY);
});
