// #1256 Part C, journey before-build (Spec value 10): spec, critic, yes, job card, builder: one call each time, none twice.
// The builder's call asks `can-start` ("Refuse early", #1208, not on main yet): that step also needs it.
// Helpers: test/helpers/next-step.js, test/helpers/spec-ready.js (the spec on the story's branch).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world } = require("../helpers/next-step");
const { commitSpec } = require("../helpers/probe-spec");
const { specText } = require("../helpers/spec-ready");
const { smallCard } = require("../helpers/card");
const { readySpec } = require("../helpers/spec-ready");
const { storyProject } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 240000 };

/** story #2 "A feature" on feature/f; p.spec(parts) commits its spec there */
function journey(t) {
  const p = world(t);
  p.add("A feature", "--kind", "feature", "--branch", "feature/f");
  p.spec = (rest) => commitSpec(p, 2, { branch: "feature/f", file: "f.md", text: specText(2, { at: p.read || p.git("rev-parse", "main").trim().slice(0, 9), ...rest }), ready: false });
  p.featureCalls = () => p.next().split("\n").filter((line) => /"A feature" \(#2\)/.test(line));
  p.only = (pattern) => { const lines = p.featureCalls(); assert.equal(lines.length, 1, lines.join("\n") || "no call for #2"); assert.match(lines[0], pattern); };
  p.said = (kind, data) => {
    const commit = p.git("rev-parse", "feature/f").trim();
    if (kind === "critiqued") p.read = commit.slice(0, 9); // #1492: the next head names the commit of the recorded read
    return p.fact(2, kind, { branch: "feature/f", commit, spec: "docs/specs/f.md", ...data });
  };
  p.draftRead = () => { p.spec({ critique: false }); p.said("critiqued", { findings: 1 }); };
  p.nightRun = () => {
    const on = p.run("switch", ["nightRun", "23:59"], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
    assert.equal(on.status, 0, p.say(on));
  };
  return p;
}

test("spec committed, critic, the findings' lines, the yes, the job card, the builder", T, (t) => {
  const p = journey(t);
  p.spec({ critique: false });
  p.only(/spec-reviewer/);
  p.said("critiqued", { findings: 1 });
  p.spec({ findings: [], count: 1, owner: null });
  p.only(/main conversation/);
  p.spec({ findings: ["a finding → Spec value 1"], owner: null });
  p.only(/owner|your yes/i);
  p.spec({});
  p.said("spec-agreed", { values: "00000000" });
  p.only(/story card save 2/);
  const card = path.join(p.dir, "card-2.md");
  fs.writeFileSync(card, smallCard({ files: ["A/input.txt"] }));
  p.story("card", "save", "2", card);
  p.only(/trickster:builder/);
  assert.equal(p.agent("builder", { id: 2 }).start().status, 0);
  assert.equal(p.featureCalls().length, 0, "the call ends when the builder starts");
});

test("a night run takes the yes by --unattended", T, (t) => {
  const p = journey(t);
  p.nightRun();
  p.story("log", "2", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é");
  p.draftRead();
  p.spec({ owner: null });
  p.only(/story spec-ready 2 --unattended/);
});


test("a night run without a first round says the questions wait, not --unattended", { timeout: 120000 }, (t) => {
  const p = journey(t);
  p.nightRun();
  p.draftRead();
  p.spec({ owner: null });
  p.only(/needs your answer: questions wait for you/);
});

// #1406, the two pass lists of firstRound (docs/features/reviews-and-building.md, "The check")
const entryOf = (more) => ({ at: new Date().toISOString(), by: "claude", type: "decision", kind: "decision", source: "their words é", text: "what é", ...more });
const record = (p, id, kind, data) => assert.equal(openStore(p.main).record({ story: String(id), kind, by: "claude", data: { branch: "feature/x", commit: "abc1234", ...data } }).error, undefined);
const forced = (p, id, kind, by) => p.ok("fact", String(id), kind, "--force", "test setup: no tool wrote it", "--by", by, "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", ...(kind === "tests-written" ? { failing: 1 } : {}) }));
// [what, passes the day list, passes the night list, set-up, kind]
const ROWS = [
  ["nothing", false, false, () => {}],
  ["a marked decision", true, true, (p, id, log) => log(entryOf({ firstRound: true }))],
  ["an unmarked decision", false, false, (p, id, log) => log(entryOf({}))],
  ["a draft with no critic", false, false, (p, id) => readySpec(p, id, { critique: false })],
  ["the owner's yes, values changed since", true, true, (p, id) => readySpec(p, id, { hash: "deadbeef" })],
  ["an unattended yes", true, false, (p, id) => readySpec(p, id, { owner: "unattended" })],
  ["a Critique section only", true, false, (p, id) => readySpec(p, id, { owner: null })],
  ["a critiqued fact", true, false, (p, id) => record(p, id, "critiqued", { spec: "docs/specs/x.md", findings: 0 })],
  ["a spec-agreed fact", true, false, (p, id) => record(p, id, "spec-agreed", { spec: "docs/specs/x.md", values: "00000000" })],
  ["a tests-written fact", true, true, (p, id) => forced(p, id, "tests-written", "test-writer")],
  ["a built fact", true, true, (p, id) => forced(p, id, "built", "builder")],
  ["a kind with no tests", true, false, () => {}, "docs"],
];

test("firstRound: the day list and the night list pass what the spec's table says, else return the one refusal line", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  ROWS.forEach(([what, , , , kind = "feature"]) => p.ok("add", `${what} é`, "--kind", kind));
  const file = path.join(p.state, "stories.json");
  const log = (id) => (added) => {
    const list = JSON.parse(fs.readFileSync(file, "utf8"));
    list.items.find((one) => one.id === id).log = [added];
    fs.writeFileSync(file, JSON.stringify(list));
  };
  ROWS.forEach(([, , , setUp], at) => setUp(p, at + 1, log(at + 1)));
  const { firstRound } = require("../../scripts/story/spec-ready");
  const store = openStore(p.main);
  // #1492: the words before "then:" are free, without a number of questions
  const line = (id) => new RegExp(`^#${id}: no first round: ask \\D*?, then: trickster story log ${id} --kind decision --first-round --source "<their words; a repair: docs/specs/<x>\\.md value <n>: <text>>" "<what>"$`);
  const said = (got, want, id, what) => (want ? assert.equal(got, null, what) : assert.match(got || "", line(id), what));
  ROWS.forEach(([what, day, night], at) => {
    const item = store.read().items.find((one) => one.id === at + 1);
    said(firstRound(store, item, { night: false }), day, at + 1, `day: ${what}`);
    said(firstRound(store, item, { night: true }), night, at + 1, `night: ${what}`);
  });
});

test("an active red-main repair needs no first round, at night too; an ended one does", T, (t) => {
  const p = storyProject(t);
  const { firstRound } = require("../../scripts/story/spec-ready");
  const repair = { id: 1, kind: "fix", stage: "todo", repair: { sha: "red", run: 10, test: "test/a.test.js", redSince: "2026-01-01T00:00:00.000Z" } };
  const store = openStore(p.main);
  assert.equal(firstRound(store, repair, { night: true }), null);
  assert.match(firstRound(store, { ...repair, resolution: "dropped" }, { night: true }), /no first round/);
});
