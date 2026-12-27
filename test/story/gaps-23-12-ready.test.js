// Workflow gaps run 23-12 (#1189), Spec values 5 and 6: a risky story waits for a read of its spec as its builder
// (`critiqued` fact with `pass=builder`), and every spec of a story must pass. Real CLI and hook in a temp project.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { readySpec, specText, critic, start, written, kinds, VALUES, hash8 } = require("../helpers/spec-ready");
const { commitSpec } = require("../helpers/probe-spec");
const { scene, land } = require("../helpers/stale-specs");
const Cards = require("../../scripts/story/cards");
const { openStore } = require("../../scripts/story/store");

const parts = (...items) => ["| Part | One concern | Build items |", "|---|---|---|", ...items.map((n, at) => `| ${"ABC"[at]} | Change ${at} | ${n} |`)].join("\n");
const BIG = { Parts: parts(2, 2) };
const values = (n) => [VALUES, ...Array.from({ length: n - 2 }, (_, at) => `${at + 3}. Value ${at + 3}.`)].join("\n");
const FINDING = ["a gap → Spec value 1"];

/** story #1 with a spec that has a critic's fact and an agreed Owner line; `sheet`: its other sections (the Parts table) */
function agreed(t, { sheet = BIG, config } = {}) {
  const p = storyProject(t, config);
  p.ok("add", "Cart é", "--kind", "fix");
  p.ok("log", "1", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é"); // #1406: a critic starts after the first round
  const draft = readySpec(p, 1, { critique: false, parts: sheet });
  assert.equal(critic(p, draft, { findings: 1 }).status, 0);
  p.spec = (more = {}) => readySpec(p, 1, { at: draft.sha.slice(0, 9), findings: FINDING, parts: sheet, ...more });
  p.made = p.spec();
  return p;
}
/** the reader's stop: `fact: critiqued … pass=builder` for the spec as committed now */
function builderRead(p, { findings = 0, made = p.made } = {}) {
  const done = critic(p, made, { line: `fact: critiqued branch=${made.branch} commit=${made.sha} spec=${made.file} findings=${findings} pass=builder` });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(kinds(p, "critiqued").at(-1).data.commit, made.sha, "the read is recorded");
}
const writer = (p) => start(p, "test-writer", 1);
/** puts story #1 on the risky route */
function risky(p) {
  const changed = openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, route: { path: "risky", by: "owner", why: "test" } })) } }));
  assert.equal(changed.error, undefined);
  return p;
}
const free = (p, why) => { const answer = writer(p); assert.equal(answer.blocked, false, `${why}: ${answer.text}`); return answer; };
const held = (p, pattern, why) => { const answer = writer(p); assert.equal(answer.blocked, true, why); assert.match(answer.text, pattern, why); return answer; };

// no card was accepted yet, so no route is stored: the spec itself says it is risky
for (const [what, extra] of [["a risky path in Touches", { Touches: "- `hooks/guard.js`" }], ["a Threat model line", { Status: "Threat model: a sloppy agent." }]]) {
  test(`ready: with no stored route, a spec with ${what} waits for the builder's read and asks the critic on changed values`, { timeout: 240000 }, (t) => {
    const p = agreed(t, { sheet: { ...BIG, ...extra } });
    held(p, /Pass: builder/, "unrouted and risky");
    p.spec({ values: values(3), hash: hash8(VALUES) });
    const asked = p.run("spec-ready", "1");
    assert.match(asked.stdout + asked.stderr, /ask the critic to read the change first/);
    const next = spawnSync(process.execPath, [CLI, "next"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.match(next.stdout, /not read as its builder/, next.stderr);
  });
}

test("ready: a risky story is refused with the command of the builder's read, and starts after it", { timeout: 240000 }, (t) => {
  const p = risky(agreed(t));
  const answer = held(p, /spec-reviewer/, "no builder's read");
  assert.match(answer.text, /pass[=:]\s*builder/i);
  const store = openStore(p.main);
  assert.match(String(Cards.gateRefusal(store, store.read().items[0], { for: "codex" })), /spec-reviewer/, "a Codex job waits too");
  builderRead(p, { findings: 4 });
  assert.equal(kinds(p, "critiqued").at(-1).data.pass, "builder");
  free(p, "read as its builder: its 4 findings ask for no lines of the critic's section");
});

test("ready: a normal story of more than 3 build items starts with no builder's read; on the risky route it waits", { timeout: 240000 }, (t) => {
  const p = agreed(t);
  free(p, "4 build items on the normal route");
  held(risky(p), /spec-reviewer/, "risky");
});

test("ready: a builder's read is too old once 3 values were added or changed since its commit, not at 2", { timeout: 240000 }, (t) => {
  const p = risky(agreed(t));
  builderRead(p);
  p.spec({ values: values(4) });
  free(p, "2 values added");
  p.spec({ values: values(5) });
  held(p, /spec-reviewer/, "3 values added");
});

test("ready: work with a tests-written fact goes on with no builder's read", { timeout: 240000 }, (t) => {
  const p = risky(agreed(t));
  assert.equal(written(p).status, 0);
  const answer = start(p, "builder", 1);
  assert.equal(answer.blocked, false, answer.text);
});

for (const [knob, blocked] of [["always", true], ["ask", true], ["never", false]]) {
  test(`ready: refinement ${knob} ${blocked ? "refuses" : "warns and starts"} with no builder's read`, { timeout: 240000 }, (t) => {
    const p = risky(agreed(t, { config: { work: { default: "normal", profiles: { normal: { refinement: knob } } } } }));
    const answer = writer(p);
    assert.equal(answer.blocked, blocked, answer.text);
    assert.match(answer.text, /spec-reviewer/);
  });
}

test("ready: a builder's read never stands in for the critic", { timeout: 240000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é", "--kind", "fix");
  p.ok("log", "1", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é"); // #1406: a critic starts after the first round
  const draft = readySpec(p, 1, { critique: false, parts: BIG });
  builderRead(p, { made: draft });
  held(p, /no critique/, "only a builder's read");
});

/** a second spec of story 1 on the same branch, with no critique; `head`: a line under its title */
const second = (p, head) => {
  const text = specText(1, { critique: false });
  commitSpec(p, 1, { branch: p.made.branch, file: "ready-1-b.md", ready: false, text: head ? text.replace(/^(# .*)$/m, `$1\n\n${head}`) : text });
};

test("ready: a second spec of the story that was never read stops the start and is named", { timeout: 240000 }, (t) => {
  const p = agreed(t, { sheet: {} });
  free(p, "one spec");
  second(p);
  held(p, /ready-1-b\.md/, "the second spec");
});

for (const word of ["Belongs to", "Replaced by"]) {
  test(`ready: a side spec with a "${word}" line does not stop the start`, { timeout: 240000 }, (t) => {
    const p = agreed(t, { sheet: {} });
    second(p, `${word} docs/specs/ready-1.md`);
    free(p, word);
  });
}

test("ready: a story whose only spec is a side spec is not ready, even when that spec is agreed", { timeout: 240000 }, (t) => {
  const p = agreed(t, { sheet: {} });
  p.spec({ text: specText(1, { at: p.made.at, findings: FINDING }).replace(/^(# .*)$/m, "$1\n\nReplaced by docs/specs/gone.md") });
  held(p, /not ready/, "no spec of its own");
});

test("ready: Light refuses a stale spec and keeps its other knobs", { timeout: 240000 }, (t) => {
  const p = scene(t, { config: { work: { default: "light" } } });
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  const answer = start(p, "test-writer", 1, "feature/x");
  assert.equal(answer.blocked, true, answer.text);
  assert.match(answer.text, /the spec is stale/);
  const { light } = require("../../scripts/lib/config").withDefaults({ configFormat: 1 }).work.profiles;
  assert.deepEqual([light.specReady, light.specCases, light.refinement], ["warn", "warn", "ask"]);
});
