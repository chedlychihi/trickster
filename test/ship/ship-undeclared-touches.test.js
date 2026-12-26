// Story #742 (docs/specs/parallel-builds.md, "Touches semantics", Test plan rows 7 and 16): at ship, a changed file
// outside the story's declared Touches that another in-flight story declares stops the ship (exit 2, before the push) with
// the Contract line; a file nobody declares only prints a note; under planner.overlap=warn the same line is a warning and
// the ship goes on. Each fails today: ship does not look at declared files at all.
const test = require("node:test");
const assert = require("node:assert/strict");
const { parallel } = require("../helpers/parallel-builds");
const { gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const LINE = "Undeclared change: A/input.txt is declared by #2; #1 did not declare it. Add it to Touches or run: trickster story put 1 into 2";

/** story #1 is this worktree's branch and declares B/only.txt; #2 declares A/input.txt; the worktree changes `file` */
function shipping(t, file, extra = {}) {
  const p = parallel(t, extra);
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story({ files: ["A/input.txt"], branch: "feature/a-2-other", tree: false });
  p.commit(file, "changed by story 1\n");
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  return p;
}

test("row 7: a changed file another story declares stops the ship (exit 2) with the one line, nothing pushed", { timeout: 120000 }, (t) => {
  const p = shipping(t, "A/input.txt");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.ok(run.stderr.includes(LINE), run.stderr);
  assert.equal(p.pushed(), false, "stopped before the push");
  assert.equal(p.calls().some((args) => args[0] === "pr" && args[1] === "create"), false);
});

test("row 7: a changed file nobody declares only prints a note and the ship goes on", { timeout: 120000 }, (t) => {
  const p = shipping(t, "B/nobody.txt");
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.match(p.say(run), /B\/nobody\.txt/, "the note names the file");
  assert.doesNotMatch(p.say(run), /Undeclared change:.*declared by/);
});

test("row 16: under planner.overlap=warn the same line is a warning and the ship goes on (key unknown today)", { timeout: 120000 }, (t) => {
  const p = shipping(t, "A/input.txt", { planner: { overlap: "warn" } });
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(p.say(run).includes(LINE), p.say(run));
  assert.equal(p.pushed(), true);
});

test("#888 row 8: a file the other story's spec says its change stays out of does not stop the ship", { timeout: 120000 }, (t) => {
  const mark = require("../../scripts/audit/doc-templates").SPEC_MARKS.at(-1);
  const p = parallel(t);
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story({ branch: "feature/a-2-other", changed: { "docs/specs/other-é.md": `<!-- template: ${mark} -->\n# Spec: other (story #2)\n\n## Touches\n\n- \`A/input.txt\`: the change stays out of this file\n\n## Test plan\n\n- none\n` } });
  p.commit("A/input.txt", "changed by story 1\n");
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(p.say(run), /Undeclared change:.*declared by/);
});
