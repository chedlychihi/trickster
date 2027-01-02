// #1213 (spec question-round, Test plan journeys answered-proposal and round-text): the question round on request.
// The story CLI on a passed-in clock in a throwaway project (spaces, non-ASCII letters); skill `questions` is read as text.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { waitsProject, DAY0, plus, noon } = require("../helpers/checked-waits");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 120000 };
const status = (p, day = DAY0) => JSON.parse(p.okAt(day, "status", "--json"));
const propose = (p, id, ...texts) => { for (const text of texts) p.okAt(DAY0, "log", String(id), "--kind", "proposal", "--exit", "decline", text); };
const decide = (p, id, source) => p.okAt(DAY0, "log", String(id), "--kind", "decision", "--source", source, "settled é");
/** What still waits of story `id`'s proposals: in Needs you and on the dashboard */
const openProposals = (p, id) => {
  const line = status(p).needs.find((one) => one.source === "proposals" && one.story === id);
  const list = openStore(p.main).read();
  const row = require("../../scripts/dashboard/needs").needsList({ list, checks: [], jobs: [], agents: [], prs: {}, drift: [], now: Date.parse(noon(DAY0)) })
    .find((one) => one.kind === "proposal" && one.id === id);
  return { needs: line ? Number(/(\d+) proposals?$/.exec(line.text)[1]) : 0, dashboard: row?.count || 0 };
};
const both = (n) => ({ needs: n, dashboard: n });
/** The count the session start's line is made from */
const atStart = (p) => { const store = openStore(p.main); return require("../../scripts/story/needs-you").needsYou({ stories: store.read().items, config: store.config }).counts.step; };
/** "New questions:" of the return from Away */
const afterAway = (p) => require("../../scripts/story/orchestrate").awayLines(openStore(p.main), `${DAY0}T00:00:00.000Z`, { cwd: p.main }).join("\n");

test("answered proposals are asked no more: Needs you, the dashboard, the session start and New questions drop them", T, (t) => {
  const p = waitsProject(t, 1);
  propose(p, 1, "name é one", "colour é two");
  assert.deepEqual(openProposals(p, 1), both(2));
  decide(p, 1, "answer 2");
  assert.deepEqual(openProposals(p, 1), both(0));
  assert.equal(atStart(p), 0, "session start");
  assert.doesNotMatch(afterAway(p), /name é one|colour é two/);
});

test("an answer closes only the first n open proposals: a later one, the rest and another source stay counted", T, (t) => {
  const p = waitsProject(t, 2);
  propose(p, 1, "read é one", "read é two");
  assert.deepEqual(openProposals(p, 1), both(2), "the reading");
  propose(p, 1, "later é three");
  decide(p, 1, "answer 2");
  assert.deepEqual(openProposals(p, 1), both(1), "logged between the reading and the answer");
  assert.equal(atStart(p), 1);
  assert.match(afterAway(p), /later é three/);
  assert.doesNotMatch(afterAway(p), /read é (one|two)/);
  propose(p, 2, "a é", "b é", "c é", "d é", "e é");
  decide(p, 2, "the user's message");
  assert.deepEqual(openProposals(p, 2), both(5), "another source closes nothing");
  decide(p, 2, "answer 4");
  assert.deepEqual(openProposals(p, 2), both(1));
});

test("a due hold is in waits of the status, also in Away, and reading it writes nothing and takes no lock", T, (t) => {
  const p = waitsProject(t, 2);
  p.okAt(DAY0, "hold", "2", "two weeks of real use", "--ask");
  const lock = path.join(p.state, "coordinator.json"); // held by this living process: a call that takes it is refused
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const bytes = () => [...p.bytes(), fs.readFileSync(lock, "utf8"), fs.existsSync(path.join(p.state, "status.md"))];
  const before = bytes();
  const held = (day) => (status(p, day).waits || []).map((one) => one.id);
  assert.deepEqual(held(plus(DAY0, 7)), [2]);
  assert.deepEqual(held(plus(DAY0, 6)), [], "not due yet");
  p.git("config", "--local", "trickster.mode", "away"); // the throwaway project's own keys
  p.git("config", "--local", "trickster.awayStarted", new Date(Date.now() - 6e4).toISOString());
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 36e5).toISOString());
  assert.notEqual(status(p, plus(DAY0, 7)).since, null, "the fixture is in Away");
  assert.deepEqual(held(plus(DAY0, 7)), [2], "Away");
  assert.deepEqual(bytes(), before);
});

test("skill questions names its phrases, sources, four at a time, the empty answer, each closing command and the typed Look OK", T, () => {
  const file = path.join(ROOT, "skills", "questions", "SKILL.md");
  assert.ok(fs.existsSync(file), "skills/questions/SKILL.md is missing");
  const text = fs.readFileSync(file, "utf8").replace(/\s+/g, " ");
  for (const part of [
    "/questions", "question round", "what do you still need from me",
    "story status --json", "needs", "waits", "No questions left",
    "story show <id> --full", "story log <id>",
    "story answer <id>.<n>", "story set <id> --needs", "story status need done", "story hold <id> --still-true", "story resume <id>",
    "answer <n>", "story tick <id>.<n>", "story step drop", "story reopen", "story look-shown <id>", "Look OK #<id>",
  ]) assert.ok(text.includes(part), `the skill does not name: ${part}`);
  for (const rule of [/\b(4|four) at a time/i, /recommended[^.]*first/i, /never a tap/i, /never a round-cap question or a look: those are always asked/i]) assert.match(text, rule);
  const cap = /^\| Round-cap question \|.*$/m.exec(fs.readFileSync(file, "utf8"))?.[0] ?? "";
  for (const answer of ["more", "accept"]) assert.match(cap, new RegExp(`\`${answer}\\b`), `the round-cap answer ${answer}`);
  assert.doesNotMatch(cap, /`(split|drop)\b/, "the row names two answers"); // #1493
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /^user-invocable: false$/m, "in the / menu");
});
