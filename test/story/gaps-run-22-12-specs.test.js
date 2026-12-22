// #1172 values 10 and 11 (docs/specs/workflow-gaps-run-22-12.md, Test plan): a file declared with a line suffix ships; a
// `Targets: none` line holds no reviewer back for a picture check. Real ship and hooks, fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { parallel } = require("../helpers/parallel-builds");
const { gating } = require("../helpers/review-gate");

/** story #1 (this worktree's branch) declares `declared`, #2 declares A/input.txt; the worktree changes A/input.txt, then ships */
function ship(t, declared) {
  const p = parallel(t);
  p.story({ files: [declared], branch: "feature/x", tree: false });
  p.story({ files: ["A/input.txt"], branch: "feature/a-2-other", tree: false });
  p.commit("A/input.txt", "changed by story 1\n");
  return p.run("ship", [...p.args, "--story", "1"]);
}

test("a file declared as path:102 ships", { timeout: 120000 }, (t) => {
  const run = ship(t, "A/input.txt:102");
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("a file another story declares and this one does not still stops the ship", { timeout: 120000 }, (t) => {
  const run = ship(t, "B/only.txt:102");
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.match(run.stderr, /Undeclared change: A\/input\.txt/);
});

/** Story #1 built on feature/x with a changed page; `targets(picture ref)` is the spec's Targets line */
function screen(t, targets) {
  const p = gating(t);
  const config = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), ui: { files: ["**/*.html"], uxReviewer: true } }, null, 2));
  const picture = path.join(p.wt, "docs", "specs", "pictures", "a-1.png");
  fs.mkdirSync(path.dirname(picture), { recursive: true });
  fs.writeFileSync(picture, "PNG é");
  const sha = gitIn(p.wt, "hash-object", picture).trim().slice(0, 7);
  p.commit("docs/specs/screen.md", `# A screen change é (#1)\n\n${targets(`docs/specs/pictures/a-1.png@${sha}`)}\n`);
  p.commit("web/page.html", "<p>é</p>");
  const png = path.join(p.dir, "after é.png");
  fs.writeFileSync(png, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]));
  assert.equal(p.story(["picture", "1", png, "--label", "After: Board 1440"]).status, 0);
  assert.equal(p.build().status, 0);
  return p;
}

test("Targets: none starts the reviewers with no picture check", { timeout: 120000 }, (t) => {
  const p = screen(t, () => "Targets: none.");
  for (const role of ["card-reviewer", "security-reviewer"]) {
    const run = p.start(role);
    assert.equal(run.status, 0, `${role}: ${run.stderr}`);
  }
});

test("a confirmed target picture still holds the reviewer until the picture check", { timeout: 120000 }, (t) => {
  const p = screen(t, (picture) => `Targets: ${picture} (owner confirmed)`);
  const run = p.start("card-reviewer");
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.match(run.stderr, /picture check/i);
});
