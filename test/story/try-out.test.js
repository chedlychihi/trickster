// #1228 (docs/specs/try-the-screen.md, Test plan "Journey tried" and "Journey not-tried"): the ux-reviewer's Task lens carries
// what a try in the real app gave. Real fact-guard hook, real CLI, real merge (fake gh, bare remote).
// Choices of these tests: the story's log and the verdict fact are searched for the reason, their keys are the builder's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { templateSet } = require("../helpers/project");
const { lookProject } = require("../helpers/look-ok-chat");
const { reviewing } = require("../helpers/review-hook");
const { openPr, read, put } = require("../helpers/ship");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const T = { timeout: 240000 };
const LENSES = ["Task", "Look", "Real content", "Better fit"];
const NOTHING = "nothing found: added an item, reloaded, a narrow window and 80 % zoom";
const REASON = "the app needs a database this computer does not have";
let agents = 0;

/** story #1 with an open PR that changes web/page.html; p.check(lenses, value, sha) is a ux-reviewer's own `trickster verdict` */
function shop(t, ui = {}) {
  const p = reviewing(lookProject(t, { uxReviewer: true, ...ui }, undefined, { template: tpls, config: { prGate: { profiles: { standard: { review: "none" } } } } }));
  p.check = (over = {}, value = "APPROVED", sha = p.head()) => {
    const id = `ux-${++agents}`;
    const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:ux-reviewer", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
    assert.equal(started.status, 0, started.stderr);
    p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:ux-reviewer", agent_id: id });
    const run = p.command("ux-reviewer", id, [value, "--sha", sha, ...LENSES.flatMap((lens) => ["--lens", `${lens}: ${over[lens] ?? NOTHING}`])]);
    p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:ux-reviewer", agent_id: id, last_assistant_message: `${value}: looked é\nProcesses left: none` });
    return { status: run.status, text: `${run.stdout}\n${run.stderr}` };
  };
  p.ok = (run) => assert.equal(run.status, 0, run.text ?? `${run.stdout}${run.stderr}`);
  p.no = (run, why) => { assert.notEqual(run.status, 0, `${why}: ${run.text}`); assert.equal(p.factsOf("verdict").length, 0, `${why}: nothing recorded`); };
  p.items = () => p.store.read().items;
  p.ideas = (what) => p.items().filter((item) => item.inbox && what.test(JSON.stringify(item)));
  return p;
}

// Part 3
test("tried: Broken cannot be APPROVED, lenses with no screen change are told why, and a fixed screen merges", T, (t) => {
  const p = shop(t, { lookStep: false });
  p.no(p.check({ Task: "fix add button: Broken: a press does nothing" }), "Broken with APPROVED");
  const plain = shop(t, { files: ["screens/**"] }); // the branch changes no screen file there
  const unchanged = plain.check();
  plain.no(unchanged, "no screen change at that commit");
  assert.match(unchanged.text, /screen/i);
  p.ok(p.check({ Task: "fix add button: Broken: a press does nothing" }, "CHANGES"));
  assert.notEqual(p.run("merge", ["1"]).status, 0);
  p.fix();
  p.ok(p.check());
  p.ok(p.run("merge", ["1"]));
});

// Part 3
test("tried: a proposal after the round is kept as one idea, not asked and not twice", T, (t) => {
  const p = shop(t);
  p.ok(p.check({ Look: "small price column: right aligned numbers, because the eye compares them at once" }));
  p.fix();
  const late = { Task: "small add button: beside the total, because one look shows both" };
  p.ok(p.check(late));
  p.ok(p.check(late));
  assert.equal(p.ideas(/beside the total/).length, 1, JSON.stringify(p.items()));
  assert.equal(p.items()[0].steps.filter((step) => /^Design, /.test(step.text)).length, 1, "only the round's own question");
});

// Part 3
test("not tried: only on Task and in plain words; it is logged, raises one idea and is printed at look-shown and the merge", T, (t) => {
  const p = shop(t);
  p.no(p.check({ Look: `not tried: ${REASON}` }), "another lens");
  p.no(p.check({ Task: "not tried: scripts/start.js is missing" }), "a path");
  p.ok(p.check({ Task: `not tried: ${REASON}` }));
  assert.ok(JSON.stringify(p.items()[0].log).includes(REASON), JSON.stringify(p.items()[0].log));
  assert.ok(JSON.stringify(p.factsOf("verdict")[0].data).includes(REASON));
  assert.equal(p.ideas(/way to start this app/i).length, 1);
  p.fix();
  p.ok(p.check({ Task: `not tried: ${REASON}` }));
  assert.equal(p.ideas(/way to start this app/i).length, 1, "none the second time");
  const told = new RegExp(`not tried in the real app: ${REASON}`, "i");
  const shown = p.shown();
  p.ok(shown);
  assert.match(shown.stdout, told);
  p.say("Look OK");
  const merge = p.run("merge", ["1"]);
  p.ok(merge);
  assert.match(merge.stdout, told);
});

// Part 5
test("not tried: look-shown waits for the check and a readable PR head, and writes no fact until then", T, (t) => {
  const p = shop(t);
  const refused = (why, says) => {
    const run = p.shown();
    assert.notEqual(run.status, 0, `${why}: ${run.stdout}`);
    assert.match(run.stderr, says, why);
    assert.deepEqual(p.factsOf("look-asked"), [], why);
  };
  refused("before the check", /design check|ux-reviewer/i);
  p.ok(p.check());
  const [pr] = read(p.file);
  put(p.dir, "github.json", JSON.stringify([{ ...pr, headRefOid: "d".repeat(40) }]));
  refused("a PR head not in this clone", /git fetch/);
  openPr(p);
  assert.ok(fs.existsSync(p.file));
  p.ok(p.shown());
});
