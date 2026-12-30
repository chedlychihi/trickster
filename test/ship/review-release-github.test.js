// #715 (docs/features/reviews-and-building.md, Test plan rows 22-30): the GitHub route (the base's prGate.ci "github"). An APPROVED
// counts only when the story's open PR has its required runs green at the verdict's sha; gh is a fake (test/helpers/slow-gh.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { put } = require("../helpers/ship");
const { NAMES, LINK, run, both } = require("../helpers/ci-clock");

const T = { timeout: 240000 };
const github = (t, { runs, ...more } = {}) => {
  const p = gating(t);
  assert.equal(p.build().status, 0);
  p.baseGate();
  gitIn(p.wt, "push", "-q", "origin", "feature/x"); // #1172 value 25: a reviewer starts on a pushed head
  p.env.TRICKSTER_GH = path.join(ROOT, "test", "helpers", "slow-gh.js");
  p.openPr({ runs, ...more });
  p.green(); // a green sits there while the reviewer starts, so this works before the feature too; the route's evidence is the PR's
  assert.equal(p.start("card-reviewer").status, 0);
  p.red();
  return p;
};
const held = (p, why) => assert.equal(p.lines(new RegExp(`card-reviewer: APPROVED at ${p.sha9()} held: .*${why}.*; it counts when the check is green at that sha`)).length, 1, JSON.stringify(p.item().log));
const none = (p) => { assert.equal(p.approvals().length, 0); assert.equal(p.findings().length, 0); assert.equal(p.factsOf("verdict").length, 1, "verdict fact kept"); };

test("#715 row 22: APPROVED with the required runs green at the PR head approves at the stop; checks.json is never read", T, (t) => {
  const p = github(t);
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(p.checks(), "{ not json é");
  assert.equal(p.approve().status, 0);
  assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["hook", p.head()]]);
  assert.equal(p.lines(/held:/).length, 0);
});

const RUNS = {
  "a pending run": [[run(NAMES[0], "pending"), run(NAMES[1])], NAMES[0]],
  "a missing run": [[run(NAMES[1])], NAMES[0]],
  "a red run": [[run(NAMES[0], "fail"), run(NAMES[1])], NAMES[0]],
  "a cancelled run": [[run(NAMES[0]), run(NAMES[1], "cancel")], NAMES[1]],
  "another check red": [[...both(), { name: "lint", bucket: "fail", workflow: "other", event: "push", link: "" }], "lint"],
};
for (const [name, [runs, why]] of Object.entries(RUNS)) {
  test(`#715 row 23: ${name}: held, the reason names ${why.replace(/[()]/g, "")}`, T, (t) => {
    const p = github(t, { runs });
    assert.equal(p.approve().status, 0);
    none(p);
    held(p, why.replace(/[()]/g, "\\$&"));
  });
}

for (const [name, env, link] of [["the PR head differs from the verdict's sha", { SLOW_GH_MOVE_FROM: "2" }, true], ["the head moves between the two reads", { SLOW_GH_MOVE_FROM: "3" }, true], ["no PR yet", {}, false]]) {
  test(`#715 row 24: ${name}: held`, T, (t) => {
    const p = github(t, { link });
    Object.assign(p.env, env);
    assert.equal(p.approve().status, 0);
    none(p);
    held(p, "");
  });
}

test("#715 row 25: `gh pr checks` fails: the verdict is kept, held \"PR checks not read\", no approved", T, (t) => {
  const p = github(t);
  put(p.dir, "github.json.checks", "oops, not json");
  assert.equal(p.approve().status, 0);
  none(p);
  held(p, "PR checks not read");
});

test("#715 row 26: a gh that hangs is cut at TRICKSTER_REVIEW_READ_MS: held, and a story command beside it works", T, async (t) => {
  const p = github(t);
  Object.assign(p.env, { SLOW_GH_ON: "checks", TRICKSTER_REVIEW_READ_MS: "300" });
  const stop = p.stopLater("card-reviewer", `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${p.head()}`);
  let over = false;
  stop.done.then(() => { over = true; });
  const asked = () => fs.existsSync(`${p.file}.calls`) && /"checks"/.test(fs.readFileSync(`${p.file}.calls`, "utf8"));
  for (const end = Date.now() + 20000; !asked() && !over && Date.now() < end;) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(asked(), "the hook asked gh for the PR's checks");
  assert.equal(p.story(["add", "Beside é", "--kind", "chore"]).status, 0, "a story command works while gh hangs");
  const done = await stop.done;
  assert.equal(done.status, 0, done.out);
  none(p);
  held(p, "");
  assert.equal(fs.existsSync(`${p.file}.ended`), false, "the hung gh was cut, not waited for");
});

test("#715 row 27: a green local checks.json entry at the sha does not release on this route", T, (t) => {
  const p = github(t, { runs: [run(NAMES[0], "pending"), run(NAMES[1])] });
  p.green();
  assert.equal(p.approve().status, 0);
  none(p);
  held(p, NAMES[0].replace(/[()]/g, "\\$&"));
});

for (const [name, change] of [["ci local", { ci: "local" }], ["one required name dropped", { requiredChecks: [NAMES[1]] }]]) {
  test(`#715 row 28: the branch's config (${name}) never decides: the base's does`, T, (t) => {
    const p = github(t, { runs: [run(NAMES[0], "pending"), run(NAMES[1])] });
    for (const dir of [p.main, p.wt]) {
      const file = path.join(dir, "trickster.config.json");
      const config = JSON.parse(fs.readFileSync(file, "utf8"));
      fs.writeFileSync(file, JSON.stringify({ ...config, prGate: { ...config.prGate, ...change } }));
    }
    assert.equal(p.approve().status, 0);
    none(p);
    held(p, NAMES[0].replace(/[()]/g, "\\$&"));
  });
}

for (const [name, other] of [["another workflow", { workflow: "other" }], ["another repository's run", { link: LINK.replace("acme/shop", "evil/shop") }], ["a push run", { event: "push" }]]) {
  test(`#715 row 29: a green required name that is ${name} is no trickster-ci pull_request run of the repository: held`, T, (t) => {
    const p = github(t, { runs: [run(NAMES[0], "pass", other), run(NAMES[1])] });
    assert.equal(p.approve().status, 0);
    none(p);
    held(p, "not a trickster-ci pull_request run");
  });
}

for (const state of ["MERGED", "CLOSED"]) {
  test(`#715 row 30: the story's PR is ${state}: a held APPROVED is released by no green run; the same run on an open PR releases it`, T, (t) => {
    const p = github(t, { runs: [run(NAMES[0], "pending"), run(NAMES[1])] });
    assert.equal(p.approve().status, 0);
    none(p);
    const move = (to, runs) => { const prs = JSON.parse(fs.readFileSync(p.file, "utf8")); prs[0].state = to; put(p.dir, "github.json", JSON.stringify(prs)); put(p.dir, "github.json.checks", JSON.stringify({ 1: runs })); };
    move(state, both());
    assert.equal(p.light().status, 0);
    assert.equal(p.approvals().length, 0, `PR ${state}`);
    move("OPEN", both());
    assert.equal(p.light().status, 0);
    assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["check", p.head()]], "control: open PR with green runs");
  });
}

// #1490 part E
test("#1490 an approval held because the story had no PR fact is settled when ship writes it", T, (t) => {
  const p = github(t, { link: false });
  p.env.FAKE_GH_FOLLOW = "1";
  assert.equal(p.approve().status, 0);
  none(p);
  const shipped = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(shipped.status, 0, shipped.stdout + shipped.stderr);
  assert.deepEqual(p.approvals().map((one) => one.data.sha), [p.head()]);
});
