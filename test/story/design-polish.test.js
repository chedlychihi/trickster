// #1181 (docs/features/screen-work.md, journey polish-round): the ux-reviewer's verdict on a built screen
// speaks on every lens with `--lens "<lens>: <text>"`. Real fact-guard hook, real CLI, a temp project.
// Choices of these tests (the spec fixes the outcome, not the wording): a proposal's open question is a story step of type
// "question" whose text starts "Design, <lens>: "; a refusal names --lens or the lens.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, templateSet } = require("../helpers/project");
const { designScreen } = require("../helpers/design-screen");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const T = { timeout: 240000 };
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const LENSES = ["Task", "Look", "Real content", "Better fit"];
const NOTHING = "nothing found: the cart with 40 long rows and an empty cart";
const PROPOSAL = "small price column: right aligned numbers, because the eye compares them at once";
const all = (over = {}) => Object.fromEntries(LENSES.map((lens) => [lens, over[lens] ?? NOTHING]));
let agents = 0;

const screen = (t, options) => designScreen(t, { template: tpls, ...options });

/** a ux-reviewer's own `trickster verdict <value> --sha <head> [--lens …]`: started, logged by the fact-guard hook, run → the CLI's run */
function verdict(p, lenses, value = "APPROVED") {
  const agentId = `ux-${++agents}`;
  assert.equal(p.start("ux-reviewer").status, 0, "the ux-reviewer starts");
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:ux-reviewer", agent_id: agentId }).status, 0);
  const args = [value, "--sha", p.head(), ...Object.entries(lenses).flatMap(([lens, text]) => ["--lens", `${lens}: ${text}`])];
  const logged = spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: agentId, agent_type: "trickster:ux-reviewer",
    tool_input: { command: `trickster verdict ${args.map((one) => (/^[\w./-]+$/.test(one) ? one : `"${one}"`)).join(" ")}` } }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  assert.equal(logged.status, 0, logged.stderr);
  const done = p.run("verdict", args, { cwd: p.main, env: p.env });
  p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:ux-reviewer", agent_id: agentId, last_assistant_message: "APPROVED: looked é\nProcesses left: none" });
  return { status: done.status, text: `${done.stdout}\n${done.stderr}` };
}
const asked = (p) => (p.item().steps || []).filter((step) => step.type === "question" && /^Design, /.test(step.text));
const recorded = (p) => assert.equal(p.verdicts().length, 1, JSON.stringify(p.item().log));
function refused(p, run, why) {
  assert.notEqual(run.status, 0, `${why}: ${run.text}`);
  assert.doesNotMatch(run.text, /unknown or empty flag/, why);
  assert.match(run.text, /lens/i, why);
  assert.equal(p.verdicts().length, 0, `${why}: no fact`);
  assert.deepEqual(asked(p), [], `${why}: no question`);
}

test("a verdict with a missing or malformed lens, a fix without its concept or more than 3 proposals is refused with the form and records nothing", T, (t) => {
  const p = screen(t);
  const three = all(); delete three["Better fit"];
  refused(p, verdict(p, three), "three lenses");
  refused(p, verdict(p, { ...all(), Colour: NOTHING }), "an unknown lens");
  refused(p, verdict(p, all({ Look: "nothing found" })), "a bare nothing found");
  refused(p, verdict(p, all({ Look: "looks fine" })), "no form");
  refused(p, verdict(p, all({ Look: "small row: set overflow: hidden, because it stays in line" })), "a CSS property");
  refused(p, verdict(p, all({ Look: "small row: as in page.html, because it stays in line" })), "a file ending");
  refused(p, verdict(p, Object.fromEntries(LENSES.map((lens) => [lens, PROPOSAL]))), "4 proposals");
  refused(p, verdict(p, all({ Look: "fix price column: Reflow: cut off" })), "a fix in an APPROVED");
  refused(p, verdict(p, all({ Look: "fix price column: cut off" }), "CHANGES"), "a fix without its concept");
  const good = verdict(p, all({ Look: "fix price column: Reflow: cut off" }), "CHANGES");
  assert.equal(good.status, 0, good.text);
  recorded(p);
});

test("each proposal becomes one open question naming its lens, also when the verdict is repeated", T, (t) => {
  const p = screen(t);
  const two = all({ Look: PROPOSAL, "Better fit": "big cart: a summary beside the list, because the total stays in view" });
  const done = verdict(p, two);
  assert.equal(done.status, 0, done.text);
  recorded(p);
  assert.deepEqual(asked(p).map((step) => [step.text.split(":")[0], Boolean(step.done)]), [["Design, Look", false], ["Design, Better fit", false]]);
  verdict(p, two);
  assert.equal(asked(p).length, 2, "once");
});

test("four times nothing found is recorded and asks nothing", T, (t) => {
  const p = screen(t);
  const done = verdict(p, all());
  assert.equal(done.status, 0, done.text);
  recorded(p);
  assert.deepEqual(asked(p), []);
});

// #1228 Part 3: a late proposal is kept as an idea (try-out.test.js), no longer refused
test("once the round is used up a new proposal asks no second question, a check with nothing found is recorded", T, (t) => {
  const p = screen(t);
  assert.equal(verdict(p, all({ Look: PROPOSAL })).status, 0);
  p.ship("<p>fixed é</p>");
  const again = verdict(p, all({ Task: "small add button: beside the total, because one look shows both" }));
  assert.equal(again.status, 0, again.text);
  assert.equal(asked(p).length, 1);
  const check = verdict(p, all());
  assert.equal(check.status, 0, check.text);
});

// #1228 Part 5: rounds limits proposals only
test("lenses are asked only on a built screen; at rounds 0 the check still holds and no proposal is asked", T, (t) => {
  const draft = screen(t, { built: false });
  assert.equal(verdict(draft, {}).status, 0, "a draft read needs no lens");
  draft.ship();
  const bare = verdict(draft, {});
  assert.notEqual(bare.status, 0, `a built screen needs every lens: ${bare.text}`);

  const off = screen(t, { work: { profiles: { normal: { uxFindings: { proposals: 3, rounds: 0 } } } } });
  assert.equal(off.start("card-reviewer").status, 2, "rounds 0 still holds the reviewers");
  const checked = verdict(off, all());
  assert.equal(checked.status, 0, checked.text);
  assert.equal(off.start("card-reviewer").status, 0, "checked");
  assert.deepEqual(asked(off), []);
});
