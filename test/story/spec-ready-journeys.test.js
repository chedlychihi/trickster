// Spec ready (docs/features/reviews-and-building.md, story #857), the journeys ready-fix, ready-feature, ready-refused and ready-warn: a
// story's test-writer, builder, card save and card brief wait for a critiqued, answered, agreed spec (values 1, 6, 7, 8); the Codex
// door is test/codex/spec-ready-codex.test.js. Real CLI and hook in a temp project with spaces and non-ASCII letters.
// Also #1492 (docs/specs/planning-gets-simpler.md), journey open-findings.
const test = require("node:test");
const assert = require("node:assert/strict");
const { storyProject } = require("../helpers/story-mgmt");
const { readySpec, specText, critic, doors, kinds, written, cardFile, start } = require("../helpers/spec-ready");
const { seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

/** A project with story #1 of `kind` and a complete card file; the five-door answers read p.run and the hook */
function withStory(t, kind = "fix", config = {}) {
  const p = storyProject(t, config);
  p.ok("add", "Cart é", "--kind", kind);
  p.ok("log", "1", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é"); // #1406: a critic starts after the first round
  p.card = cardFile(p);
  return p;
}

/** The spec of story 1 as the main conversation leaves it: draft, the critic's fact (`fact` findings), then `lines` finding lines and the Owner line */
function scene(p, { fact = 2, lines = 2, owner = "agreed" } = {}) {
  const draft = readySpec(p, 1, { critique: false });
  if (fact !== null) assert.equal(critic(p, draft, { findings: fact }).status, 0);
  return readySpec(p, 1, { at: draft.sha.slice(0, 9), count: fact ?? lines, findings: Array.from({ length: lines }, (_, at) => `finding ${at + 1} → Spec value 1`), owner });
}
const said = (p) => { const done = p.run("spec-ready", "1"); return `${done.stdout}${done.stderr}`; };
const shown = (line) => new RegExp(line.source.replace("#1", "Cart é \\(#1\\)"), line.flags);

test("ready-fix: a Fix with a critiqued, answered, agreed spec passes the test-writer, the card save, the brief and the builder", { timeout: 240000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 1 }).status, 0);
  assert.equal(kinds(p, "critiqued").length, 1, "the critic's stop records its fact");
  assert.deepEqual([kinds(p, "critiqued")[0].data.branch, kinds(p, "critiqued")[0].data.commit, kinds(p, "critiqued")[0].data.spec, kinds(p, "critiqued")[0].data.findings], [draft.branch, draft.sha, draft.file, 1]);
  readySpec(p, 1, { at: draft.sha.slice(0, 9), findings: ["a gap → Spec value 1"] });
  assert.doesNotMatch(said(p), /not ready/, "trickster story spec-ready names no missing step");
  const door = doors(p, p.card);
  assert.equal(door["test-writer start"]().blocked, false);
  assert.equal(written(p).status, 0);
  for (const name of ["card save", "card brief", "builder start"]) { const answer = door[name](); assert.equal(answer.blocked, false, `${name}: ${answer.text}`); }
});

test("ready-feature: a Feature on the risky route with a critiqued and agreed spec passes the same four doors", { timeout: 240000 }, (t) => {
  const p = withStory(t, "feature");
  p.card = cardFile(p, "risky-card", { files: ["scripts/checks/cart.js"], risk: [["First real run", "a fresh temp project"]] });
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 1 }).status, 0);
  readySpec(p, 1, { at: draft.sha.slice(0, 9), findings: ["a gap → Spec value 1"] });
  assert.equal(kinds(p, "critiqued").length, 1);
  const door = doors(p, p.card);
  assert.equal(door["test-writer start"]().blocked, false);
  assert.equal(written(p).status, 0);
  for (const name of ["card save", "card brief", "builder start"]) { const answer = door[name](); assert.equal(answer.blocked, false, `${name}: ${answer.text}`); }
  assert.match(p.run("show", "1").stdout, /risky/);
});

// the first missing step of value 7, its line, and what makes the spec ready again
const STEPS = [
  ["no spec found", () => {}, /#1: the spec is not ready: no spec found \(commit docs\/specs\/[\w.-]+\.md on \S+\)/, (p) => scene(p)],
  ["no critique", (p) => readySpec(p, 1, { critique: false }), /#1: the spec is not ready: no critique \(start trickster:spec-reviewer on docs\/specs\/ready-1\.md\)/, (p) => scene(p)],
  ["findings with no line", (p) => scene(p, { fact: 2, lines: 1 }), /#1: the spec is not ready: 1 of 2 findings have no line in "## Critique"/, (p) => scene(p)],
  ["no Owner line", (p) => scene(p, { owner: null }), /#1: the spec is not ready: no "Owner: agreed" line \(the user's yes: trickster story spec-ready 1 --agreed\)/, (p) => scene(p)],
];
for (const [name, setup, line, repair] of STEPS) {
  test(`ready-refused: ${name} is refused at the test-writer, the card save, the brief and the builder, naming the step; the repair passes`, { timeout: 300000 }, (t) => {
    const p = withStory(t);
    setup(p);
    const door = doors(p, p.card);
    for (const [at, ask] of Object.entries(door)) { const answer = ask(); assert.equal(answer.blocked, true, `${at}: not refused`); assert.match(answer.text, at.startsWith("card ") ? shown(line) : line, at); }
    assert.equal(p.run("card", "show", "1").status, 1, "nothing was saved by the refused card save");
    assert.match(said(p), shown(line), "trickster story spec-ready names the title first");
    repair(p);
    assert.doesNotMatch(said(p), /not ready/);
    assert.equal(door["test-writer start"]().blocked, false, "ready again: the test-writer starts");
  });
}

test("ready-refused: a risky card with no spec is refused as not ready", { timeout: 180000 }, (t) => {
  const p = withStory(t);
  const risky = cardFile(p, "risky-card", { files: ["scripts/checks/cart.js"], risk: [["First real run", "a fresh temp project"]] });
  const saved = p.run("card", "save", "1", risky);
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /the spec is not ready: no spec found/);
});

const raw = (work) => ({ version: 1, trickster: require("../helpers/project").PIN, work });

const lines = (count) => Array.from({ length: count }, (_, at) => `finding ${at + 1} → Spec value 1`);
/** The two commands a yes goes through: both say `line`, and --agreed writes nothing */
function notSettled(p, line, what) {
  assert.match(said(p), line, what);
  const tree = require("node:path").join(p.dir, "agreed é");
  p.git("worktree", "add", "-q", tree, "feature/1-ready"); // the yes is written in the branch's worktree
  const agreed = p.run("spec-ready", "1", "--agreed");
  p.git("worktree", "remove", "--force", tree);
  assert.notEqual(agreed.status, 0, `${what}: ${agreed.stdout}`);
  assert.match(`${agreed.stdout}${agreed.stderr}`, line, what);
  assert.equal(kinds(p, "spec-agreed").length, 0, what);
}
const waitsForYes = /no "Owner: agreed" line/;

test("#1492 open-findings: three findings with two lines are not agreed and do not wait for the yes; the third line does", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 3 }).status, 0);
  const at = draft.sha.slice(0, 9);
  readySpec(p, 1, { at, count: 3, findings: lines(2), owner: null });
  notSettled(p, /1 of 3 findings have no line/, "two of three");
  readySpec(p, 1, { at, count: 3, findings: lines(3), owner: null });
  assert.match(said(p), waitsForYes);
});

test("#1492 open-findings: a second read's three findings are settled only by three lines under its own head", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 8 }).status, 0);
  const first = { at: draft.sha.slice(0, 9), count: 8, findings: lines(8), owner: null };
  const fixed = readySpec(p, 1, first);
  assert.match(said(p), waitsForYes, "the first read is settled");
  assert.equal(critic(p, fixed, { findings: 3 }).status, 0);
  notSettled(p, /3 of 3 findings have no line/, "the new read's head is not written yet");
  const second = (under) => {
    const added = [`Critic: spec-reviewer 13-12 at ${fixed.sha.slice(0, 9)}, 3 findings`, ...under].join("\n");
    readySpec(p, 1, { text: specText(1, first).replace(/- finding 8 [^\n]*\n/, (last) => `${last}${added}\n`) });
  };
  second(["- a → Spec value 1", "- b → Spec value 2", "c → a note without the dash, no line"]);
  notSettled(p, /1 of 3 findings have no line/, "two lines under the new head");
  second(["- a → Spec value 1", "- b → Spec value 2", "- c → declined: no"]);
  assert.match(said(p), waitsForYes);
});

test("#1492 open-findings: a round kept as a note starts no spec-writer, by day or at night", { timeout: 240000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é", "--kind", "feature");
  p.ok("log", "1", "--kind", "note", "round 1: their answers é");
  for (const when of ["by day", "at night"]) {
    if (when === "at night") seedState(trustDir(p.main), { nightRun: entry("12:00") });
    const started = start(p, "spec-writer");
    assert.ok(started.blocked && started.text.includes("no first round"), `${when}: ${started.status}: ${started.text}`);
  }
});
