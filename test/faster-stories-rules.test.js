// #420 Part 1 text (docs/specs/faster-stories.md, "Test plan": Part 1 text), changed by #438 (docs/specs/workflow-simplify.md
// Fix 3, workflow-simplify-part2.md Fix 5 and 6): the builder runs `trickster check --light --story <id>` itself and reports
// `check: GREEN <sha9>` (the orchestrator's qa-runner hop is gone), a red goes back as a fix round, the card-reviewer no
// longer runs the lanes itself, both reviewer files stop (BLOCKED) when the branch head differs from the brief's `Head:`,
// a finding that is not must-fix is an Inbox idea (14 days, `story idea --from`), and the normal route is the small one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const text = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\s+/g, " ");

test("notice.md: no qa-runner hop before the reviewers; a red goes back to the builder as a fix round", () => {
  const notice = text("skills", "orchestrate", "notice.md");
  assert.doesNotMatch(notice, /Before any reviewer, `trickster:qa-runner`/, "the hop is removed");
  assert.match(notice, /check: GREEN/, "the builder's own green is what the reviewers wait for");
  assert.match(notice, /(RED|red).{0,200}fix round/, "a red is a fix round");
});

test("builder.md: the builder runs `trickster check --light --story <id>` itself, never a bare check or npm test, and reports check: GREEN <sha9>", () => {
  const builder = text("agents", "builder.md");
  assert.match(builder, /trickster check --light --story <id>/);
  assert.match(builder, /check: GREEN <sha9>/);
  assert.match(builder, /never (?:a bare )?`?trickster check`?(?: or)? `?npm test`?|never run a bare `trickster check` or `npm test`/i);
  assert.doesNotMatch(builder, /Never run `trickster check` or `npm test`: name a long check/);
});

test("the review gate's refusal text says to run trickster check --light in the worktree, then the reviewers (no qa-runner)", () => {
  for (const file of ["review-gate.js", "agent-gates.js"]) {
    const source = text("scripts", "hooks", file);
    assert.doesNotMatch(source, /start trickster:qa-runner on it first/, file);
  }
  assert.match(text("scripts", "hooks", "review-gate.js"), /run `trickster check --light` in the worktree, then the reviewers/);
});

test("card-reviewer.md and notice.md send a finding that is not must-fix to the Inbox: 14 days, story idea --from", () => {
  for (const file of [["agents", "card-reviewer.md"], ["skills", "orchestrate", "notice.md"]]) {
    const body = text(...file);
    assert.match(body, /story idea .{0,40}--from/, file.join("/"));
    assert.match(body, /14 days/, file.join("/"));
    assert.doesNotMatch(body, /`Later:` lines? (?:into|as|become) steps?|adds each `Later:` line .{0,40}step/i, file.join("/"));
  }
  assert.match(text("agents", "card-reviewer.md"), /CHANGES.{0,200}must-fix/s, "a CHANGES verdict needs a must-fix finding");
});

test("notice.md: the normal route is one builder and one card-reviewer; the risky route keeps the full chain", () => {
  const notice = text("skills", "orchestrate", "notice.md");
  assert.match(notice, /normal.{0,200}one `?(?:trickster:)?builder`?.{0,200}one `?(?:trickster:)?card-reviewer`?/is);
  assert.match(notice, /risky.{0,400}test-writer.{0,200}security-reviewer/is);
});

test("rules/feature-spec.md and the builder file say the builder writes the failing tests first on the normal route", () => {
  assert.match(text("rules", "feature-spec.md"), /builder.{0,200}(?:failing )?tests?.{0,120}first|Tests first.{0,200}builder/is);
  assert.match(text("agents", "builder.md"), /Tests first:.{0,300}(?:normal|small) route|(?:normal|small) route.{0,300}Tests first:/is);
});

test("card-reviewer.md no longer tells the reviewer to run the changed files' lanes", () => {
  assert.doesNotMatch(text("agents", "card-reviewer.md"), /Run the changed files' lanes/);
});

test("both reviewer files name the Head: line and stop BLOCKED when the branch head differs", () => {
  for (const name of ["card-reviewer", "security-reviewer"]) {
    const file = text("agents", `${name}.md`);
    assert.match(file, /Head:/, name);
    assert.match(file, /Head:.{0,250}BLOCKED|BLOCKED.{0,250}Head:/, `${name}: BLOCKED when the head differs`);
  }
});

// #715 (docs/specs/reviews-beside-check.md, Text row): the reviewers run beside the check; a red and a CHANGES are one fix round
test("#715 notice.md: reviewers start beside the check (no 'before any reviewer' check), one fix round for a red and a CHANGES, ship before the reviewers on the GitHub route", () => {
  const notice = text("skills", "orchestrate", "notice.md");
  assert.doesNotMatch(notice, /Before any reviewer, the builder runs/i);
  assert.doesNotMatch(notice, /the hook refuses them otherwise/i);
  assert.match(notice, /reviewers?.{0,120}beside the (?:check|run)|beside the (?:check|run).{0,120}reviewers?/is);
  assert.match(notice, /(?:red|failing).{0,200}CHANGES.{0,300}(?:one|same) (?:fix )?(?:round|brief)|CHANGES.{0,200}(?:red|failing).{0,300}(?:one|same) (?:fix )?(?:round|brief)/is);
  assert.match(notice, /GitHub.{0,300}ship.{0,200}(?:then|before) the reviewers|ship.{0,200}then the reviewers/is);
});
