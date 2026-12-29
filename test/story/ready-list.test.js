// #1318 (spec night-start, "The list"): `story orchestrate --ready`, one row per open story above the line with its
// first matching reason, the counts last. Real CLI in throwaway projects; the fake gh stands in.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { seedState, entry, ghEnv } = require("../helpers/switch");
const { readySpec } = require("../helpers/spec-ready");
const { CARD } = require("../helpers/codex");
const { saveCard } = require("../../scripts/story/cards");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 120000 };
/** The owner's first-round answers as the log holds them (#1406) */
const mark = (source = "their words é") => ({ at: new Date().toISOString(), by: "claude", type: "decision", kind: "decision", source, text: "what é", firstRound: true });

/** A project with no night run */
function day(t, config = {}) {
  const env = {};
  const p = storyProject(t, config, env);
  Object.assign(env, ghEnv(p.dir));
  return p;
}
/** A project with the night run on, so the list is read as unattended work reads it */
function night(t, config = {}) {
  const p = day(t, config);
  seedState(trustDir(p.main), { nightRun: entry("12:00") });
  p.marks = true; // add() records each story's first round, else a night run only says its questions wait
  return p;
}
const add = (p, kind, ...titles) => titles.forEach((title) => {
  p.ok("add", title, "--kind", kind);
  if (p.marks) patch(p, JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items.at(-1).id, { log: [mark()] });
});
/** Fields no command types (route, agent, link, log), written as the list holds them */
function patch(p, id, fields) {
  const file = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...list, items: list.items.map((item) => (item.id === id ? { ...item, ...fields } : item)) }));
}
const spec = (p, id, options = {}) => readySpec(p, id, { parts: { Touches: `- \`src/s${id}.js\`` }, ...options });
const listed = (p) => p.ok("orchestrate", "--ready").trimEnd().split("\n");
/** The row of story `id`: the line whose first story number is it */
const full = (lines, id) => lines.find((line) => /#(\d+)/.exec(line)?.[1] === String(id)) || "";
/** Without a night run's hour (ready-list-night.test.js) and the quoted words (the journey first-round-night) */
const row = (lines, id) => full(lines, id).replace(/, (done about \d\d:\d\d|spare)\b/, "").replace(/[\s;,.·()—–-]*your words: ".*$/, "");
const reads = (lines, id, pattern) => assert.match(row(lines, id), pattern, `#${id} in:\n${lines.join("\n")}`);

test("--ready lists the stories above the line in line order, the counts last, none below the line", T, (t) => {
  const p = night(t);
  add(p, "docs", "One é", "Two é", "Three é", "Below é");
  p.ok("line", "after", "3");
  p.ok("move", "3", "first");
  const lines = listed(p);
  const ids = lines.map((line) => /#(\d+)/.exec(line)?.[1]).filter(Boolean);
  assert.deepEqual(ids, ["3", "1", "2"], lines.join("\n"));
  assert.match(lines.at(-1), /\b3\b/, "the counts");
  assert.doesNotMatch(lines.at(-1), /#\d/, "the counts are no row");
});

test("--ready reads left out before a missing spec: on hold, too big; risky is not left out by day", T, (t) => {
  const p = day(t);
  add(p, "feature", "Held é", "Risky é", "Big é");
  p.ok("line", "after", "3");
  p.ok("set", "1", "--needs", "a key from the owner é"); // and no spec: the hold still comes first
  p.ok("hold", "1", "the owner said wait é", "--ask");
  patch(p, 2, { route: { path: "risky" } });
  patch(p, 3, { route: { path: "normal", tooBig: true } });
  const lines = listed(p);
  reads(lines, 1, /left out: on hold/);
  reads(lines, 2, /needs your answer: questions wait for you$/); // by day a risky story is not left out
  reads(lines, 3, /left out: too big/);
});

test("--ready reads running or goes on, never left out, for a risky or too big story already in work", T, (t) => {
  const p = night(t);
  add(p, "feature", "Risky with an agent é", "Risky without é", "Big with an agent é");
  p.ok("line", "after", "3");
  patch(p, 1, { route: { path: "risky" }, agent: "builder" });
  patch(p, 2, { route: { path: "risky" }, link: { pr: 7, branch: "feature/2-x" } });
  patch(p, 3, { route: { path: "normal", tooBig: true }, agent: "builder" });
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ prs: { 7: { state: "OPEN", branch: "feature/2-x" } }, branches: {} }));
  const lines = listed(p);
  reads(lines, 1, /\brunning$/);
  reads(lines, 2, /goes on: \S/);
  reads(lines, 3, /\brunning$/);
});

test("--ready reads on hold before running, and an open question before running and risky route", T, (t) => {
  const p = night(t);
  add(p, "feature", "Held in work é", "Asked in work é", "Asked risky é");
  p.ok("line", "after", "3");
  p.ok("hold", "1", "the owner said wait é", "--ask");
  p.ok("set", "2", "--needs", "a key é");
  p.ok("set", "3", "--needs", "a token é");
  patch(p, 1, { agent: "builder" });
  patch(p, 2, { agent: "builder", route: { path: "risky" } });
  patch(p, 3, { route: { path: "risky" } });
  const lines = listed(p);
  reads(lines, 1, /left out: on hold/);
  reads(lines, 2, /needs your answer: a key é/);
  reads(lines, 3, /needs your answer: a token é/);
});

test("--ready reads needs your answer for a needs line, an open proposal, no owner yes and changed values", T, (t) => {
  const p = night(t);
  add(p, "feature", "Needs é", "Proposal é", "No yes é", "Changed é");
  p.ok("line", "after", "4");
  p.ok("set", "1", "--needs", "a key from the owner é");
  spec(p, 2);
  patch(p, 2, { log: [{ type: "proposal", kind: "later", text: "Drop the old view é?", at: new Date().toISOString() }] });
  spec(p, 3, { owner: null });
  spec(p, 4, { hash: "deadbeef" });
  const lines = listed(p);
  reads(lines, 1, /needs your answer: .*a key from the owner é/);
  reads(lines, 2, /needs your answer: /);
  reads(lines, 3, /needs your answer: .*docs\/specs\/ready-3\.md/);
  reads(lines, 4, /needs your answer: .*docs\/specs\/ready-4\.md/);
});

test("--ready reads running or goes on for a started story, before its missing spec", T, (t) => {
  const p = night(t);
  add(p, "feature", "With an agent é", "Without é");
  p.ok("line", "after", "2");
  patch(p, 1, { agent: "builder" });
  patch(p, 2, { link: { pr: 7, branch: "feature/2-x" } });
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ prs: { 7: { state: "OPEN", branch: "feature/2-x" } }, branches: {} }));
  const lines = listed(p);
  reads(lines, 1, /\brunning\b/);
  reads(lines, 2, /goes on: \S/);
});

test("--ready never reads ready for a story the spec check or the builder's read refuses", T, (t) => {
  const p = night(t);
  add(p, "feature", "No spec é", "No critic é", "Findings é", "Unread é");
  p.ok("line", "after", "4");
  spec(p, 2, { critique: false });
  spec(p, 3, { findings: [], count: 2 }); // any other line of assess
  spec(p, 4, { parts: { Touches: "- `src/s4.js`", Parts: "| Part | One concern | Build items |\n|---|---|---|\n| A | The change | 4 |" } }); // #1490: a risky story needs no second read
  patch(p, 4, { route: { path: "risky", by: "owner", why: "test" } });
  const lines = listed(p);
  reads(lines, 1, /trickster writes its spec first/);
  reads(lines, 2, /trickster writes its spec first/);
  reads(lines, 3, /trickster finishes its spec first: \S/);
  assert.throws(() => reads(lines, 4, /spec first/), "#1490: the risky story 4 waits for no second read");
});

test("--ready reads ready, ready with no spec needed for kind Other, and ready after another story", T, (t) => {
  const p = night(t);
  add(p, "feature", "Agreed é");
  add(p, "other", "Other é");
  add(p, "docs", "Running é", "Same file é", "Waits é");
  p.ok("line", "after", "5");
  spec(p, 1);
  for (const id of [3, 4]) saveCard(p.state, id, CARD.replace("`value.js`", "`docs/shared.md`"));
  patch(p, 3, { agent: "builder" });
  p.ok("set", "5", "--after", "1");
  const lines = listed(p);
  reads(lines, 1, /\bready$/);
  reads(lines, 2, /ready, no spec needed/);
  reads(lines, 4, /ready, starts after #3\b/);
  reads(lines, 5, /ready, starts after #1\b/);
});

test("--ready reads ready, waits for a place when all places are taken", T, (t) => {
  const p = night(t, { stories: { caps: { inFlight: 1 } } });
  add(p, "docs", "Running é", "Waiting é");
  p.ok("line", "after", "2");
  patch(p, 1, { agent: "builder" });
  reads(listed(p), 2, /ready, waits for a place/);
});

test("--ready without a line still reads starts after and waits for a place", T, (t) => {
  const p = night(t, { stories: { caps: { inFlight: 1 } } });
  add(p, "docs", "Running é", "Waits é", "Same file é", "No place é");
  for (const id of [1, 3]) saveCard(p.state, id, CARD.replace("`value.js`", "`docs/shared.md`"));
  patch(p, 1, { agent: "builder" });
  p.ok("set", "2", "--after", "1");
  const lines = listed(p);
  reads(lines, 2, /ready, starts after #1\b/);
  reads(lines, 3, /ready, starts after #1\b/);
  reads(lines, 4, /ready, waits for a place/);
});

test("--ready names both reasons of an unstarted too big story with an open question, a risky one only asks", T, (t) => {
  const p = day(t);
  add(p, "feature", "Asked risky é", "Proposed big é");
  p.ok("line", "after", "2");
  p.ok("set", "1", "--needs", "a token é");
  patch(p, 1, { route: { path: "risky" } });
  patch(p, 2, { route: { path: "normal", tooBig: true }, log: [{ type: "proposal", kind: "later", text: "Drop the old view é?", at: new Date().toISOString() }] });
  const lines = listed(p);
  reads(lines, 1, /needs your answer: a token é$/); // risky: no reason to leave it out by day
  reads(lines, 2, /needs your answer: Drop the old view é\?.*left out: too big/);
});

test("--ready checks shared files and places of a story whose agreed spec is not marked on the list", T, (t) => {
  const p = night(t, { stories: { caps: { inFlight: 1 } } });
  add(p, "docs", "Running é");
  add(p, "feature", "Same file é", "No place é");
  p.ok("line", "after", "3");
  saveCard(p.state, 1, CARD.replace("`value.js`", "`src/s2.js`"));
  patch(p, 1, { agent: "builder" });
  spec(p, 2);
  spec(p, 3);
  const lines = listed(p);
  reads(lines, 2, /ready, starts after #1\b/);
  reads(lines, 3, /ready, waits for a place/);
});

// #1289 part B: in a night run a risky story is read by its spec, not left out
test("--ready in a night run reads a risky story's spec: needs your answer, spec first", T, (t) => {
  const p = night(t);
  add(p, "feature", "No Owner line é", "Recommended é", "No spec é");
  p.ok("line", "after", "3");
  spec(p, 1, { owner: null });
  spec(p, 2, { owner: "unattended" });
  for (const id of [1, 2, 3]) patch(p, id, { route: { path: "risky" } });
  const lines = listed(p);
  reads(lines, 1, /needs your answer: .*docs\/specs\/ready-1\.md/);
  reads(lines, 2, /needs your answer: risky: its spec needs your yes/);
  reads(lines, 3, /trickster writes its spec first/);
});

// #1406, journey first-round-night
test("first-round-night: without a first round a night run only says the questions wait; with it the row goes on and quotes the words", { timeout: 120000 }, (t) => {
  const p = night(t);
  p.marks = false;
  add(p, "docs", "Chore é");
  add(p, "feature", "Critiqued é");
  p.ok("line", "after", "2");
  spec(p, 2, { owner: null });
  const waits = /needs your answer: questions wait for you/;
  for (const id of [1, 2]) reads(listed(p), id, waits);
  const long = `build the totals é ${"and the badge ".repeat(8)}END`;
  patch(p, 1, { log: [mark(long)] });
  patch(p, 2, { log: [mark()] });
  const lines = listed(p);
  reads(lines, 1, /ready, no spec needed/);
  assert.ok(full(lines, 1).includes(`your words: "${long.slice(0, 70)}`), lines.join("\n"));
  assert.doesNotMatch(full(lines, 1), /END/, "clipped");
  reads(lines, 2, /needs your answer: .*docs\/specs\/ready-2\.md/);
  assert.match(full(lines, 2), /your words: "their words é"$/);
});

test("first-round by day: a story with no spec or no critic waits for its questions", { timeout: 120000 }, (t) => {
  const p = day(t);
  add(p, "feature", "No spec é", "No critic é", "Critiqued é");
  p.ok("line", "after", "3");
  spec(p, 2, { critique: false });
  spec(p, 3, { owner: null });
  const lines = listed(p);
  for (const id of [1, 2]) reads(lines, id, /needs your answer: questions wait for you/);
  reads(lines, 3, /needs your answer: .*docs\/specs\/ready-3\.md/);
});
