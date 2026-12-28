// Spec ready (docs/features/reviews-and-building.md, story #857), the journeys ready-fix, ready-feature, ready-refused and ready-warn: a
// story's test-writer, builder, card save and card brief wait for a critiqued, answered, agreed spec (values 1, 6, 7, 8); the Codex
// door is test/codex/spec-ready-codex.test.js. Real CLI and hook in a temp project with spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const { storyProject } = require("../helpers/story-mgmt");
const { readySpec, critic, doors, kinds, written, cardFile, start } = require("../helpers/spec-ready");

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
  return readySpec(p, 1, { at: draft.sha.slice(0, 9), count: lines, findings: Array.from({ length: lines }, (_, at) => `finding ${at + 1} → Spec value 1`), owner });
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
  ["no Owner line", (p) => scene(p, { owner: null }), /#1: the spec is not ready: no "Owner: agreed" line \(run the Q&A round\)/, (p) => scene(p)],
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

test("ready-refused: the check runs before the tests-first gate and its early returns: a risky card with no spec is refused as not ready", { timeout: 180000 }, (t) => {
  const p = withStory(t);
  const risky = cardFile(p, "risky-card", { files: ["scripts/checks/cart.js"], risk: [["First real run", "a fresh temp project"]] });
  const saved = p.run("card", "save", "1", risky);
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /the spec is not ready: no spec found/);
  assert.match(saved.stderr, /the spec is not ready[\s\S]*no tests-written fact/, "one list, the spec first"); // #1273 value 2
});

test("ready-warn: specReady warn prints the same line with warning: in front and goes on at every door", { timeout: 240000 }, (t) => {
  const p = withStory(t, "fix", { work: { profiles: { normal: { specReady: "warn" } } } });
  const saved = p.run("card", "save", "1", p.card);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stderr, /warning: [^\n]*\(#1\): the spec is not ready: no spec found/);
  assert.equal(p.run("card", "brief", "1").status, 0);
  const answer = start(p, "test-writer"); // last: its start puts the story on the full chain, where card save and brief wait for tests-written (as in ready-fix)
  assert.equal(answer.blocked, false, answer.text);
});

const raw = (work) => ({ version: 1, trickster: require("../helpers/project").PIN, work });

test("ready-warn: the light profile defaults to warn and the others to block; refinement is ask, never for night", { timeout: 180000 }, () => {
  const { profiles } = require("../../scripts/lib/config").withDefaults(raw()).work;
  assert.deepEqual(["light", "normal", "turbo", "night"].map((name) => profiles[name].specReady), ["warn", "block", "block", "block"]);
  assert.deepEqual(["light", "normal", "turbo", "night"].map((name) => profiles[name].refinement), ["ask", "ask", "ask", "never"]);
});

test("ready-warn: an unknown specReady or refinement value is refused by the config check, a known one passes", { timeout: 180000 }, () => {
  const { validateConfig } = require("../../scripts/lib/config");
  for (const [key, bad, good] of [["specReady", "sometimes", "block"], ["refinement", "maybe", "always"]]) {
    assert.deepEqual(validateConfig(raw({ profiles: { normal: { [key]: good } } })), [], `${key}: ${good} is valid`);
    assert.ok(validateConfig(raw({ profiles: { normal: { [key]: bad } } })).some((line) => line.startsWith(`work.profiles.normal.${key}: `)), `${key}: ${bad} is refused`);
  }
});
