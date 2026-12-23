// #698 part 1a (docs/specs/status-and-tracks.md values 2, 3, 5-7, 9-12; test plan rows 2-5, 12-14 and the rules in
// status-and-tracks-tests.md): the pure model `statusModel` (status.js) and text `statusText` (status-print.js) on a list built
// by hand (a story has its computed `stage`, as store.read() gives it). The clock is passed in. The CLI rows: test/story/status.test.js.
// Choices of these tests (the spec names no shape): facts { story: "<id>", kind, ts, data }; checks as readChecks gives them; `specs` is
// specSources' Map (id -> entry; its `.note` set when the budget ran out); `config` carries the stage extensions.
const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const { STAGE_IDS } = require("../../scripts/story/stages");

const T = { timeout: 60000 };
const NOW = Date.parse("2026-12-06T12:00:00.000Z");
const DEAD = 4194307; // a pid no process can hold
const iso = (ms) => new Date(ms).toISOString();
const view = (extra = {}) => ({ at: iso(NOW), prs: {}, branches: {}, ...extra });
const item = (id, o = {}) => ({ id, title: `Story ${id}`, level: "story", kind: "feature", stage: "todo", needs: null, agent: null, link: null, steps: [], log: [], addedAt: iso(NOW - 864e5), ...o });
const fact = (id, kind, data = {}, ago = 1) => ({ story: String(id), kind, by: "ship", via: "tool", ts: iso(NOW - ago * 6e4), data });
const merged = (id, hoursAgo) => item(id, { stage: "done", closedBy: { by: "merge", pr: id }, doneAt: iso(NOW - hoursAgo * 36e5) });
const EXT = { extensions: [{ kind: "stage", name: "QA", after: "checks" }] };

const status = () => require("../../scripts/story/status");
const printer = () => require("../../scripts/story/status-print");
/** the model of a list; every story stands above the line (#1191), idea filings aside */
function model(items, { facts = [], batch = true, ...rest } = {}) {
  const list = { items: items.map((one, at) => ({ order: at + 1, ...one })), next: 99, ...(batch ? { line: { order: items.length + 0.5, name: "B", goal: "The goal", at: iso(NOW - 864e5) } } : {}) };
  return status().statusModel({ list, facts, view: view(), plan: {}, checks: [], config: EXT, now: NOW, since: null, specs: new Map(), ...rest });
}
const states = (items, opts) => model(items, { ...opts, withStates: true }).states;
/** one track over the stories: the computed steps are the tracks' stories (#981) */
const tracked = (items) => ({ tracks: [{ id: "a", name: "a", direction: "", stories: items.map((one) => one.id), retiredAt: null }] });
const text = (m, opts = {}) => printer().statusText(m, { max: 100000, now: NOW, ...opts });
const section = (out, heading) => { const at = out.indexOf(heading); return at < 0 ? "" : out.slice(at).split(/\n## /)[0]; };
const rowsOf = (out) => out.split("\n").filter((line) => /#\d+ \(/.test(line));

const ROWS = [ // [id, the story, its facts, extra model options, the printed state's pattern]
  ["merged", item(1, { stage: "done", closedBy: { by: "merge", pr: 5 } }), [], {}, /^merged$/],
  ["ended", item(1, { stage: "done", closedBy: { by: "wont-do" }, resolution: { kind: "wont-do" } }), [], {}, /^ended: wont-do$/],
  ["parked", item(1, { stage: "hold", hold: { reason: "owner away" } }), [], {}, /^parked: owner away$/],
  ["filed", item(1, { stage: "inbox", inbox: true }), [], {}, /^filed$/],
  ["unknown", item(1, { stage: "doing", link: { pr: null, branch: "feature/a" } }), [], { view: { unreadable: true } }, /^state unknown$/],
  ["look", item(1, { stage: "look", link: { pr: 5, branch: "feature/a" } }), [], {}, /^your look$/],
  ["waiting-merge", item(1, { stage: "merge", link: { pr: 5, branch: "feature/a" } }), [fact(1, "approved")], {}, /^waiting merge, PR #5$/],
  ["shipped", item(1, { stage: "merge", link: { pr: 5, branch: "feature/a" } }), [], {}, /^shipped, PR #5 open$/],
  ["check-running", item(1, { stage: "building", link: { pr: null, branch: "feature/a" } }), [], { checks: [{ id: "c1", story: 1, branch: "feature/a", pid: process.pid, at: iso(NOW), lanes: [{ name: "unit", status: "running" }] }] }, /^check running$/],
  ["check-red", item(1, { stage: "checks" }), [fact(1, "red")], {}, /^check red$/],
  ["approved", item(1, { stage: "checks" }), [fact(1, "approved")], {}, /^approved, not shipped$/],
  ["review", item(1, { stage: "checks" }), [fact(1, "built")], {}, /^review$/],
  ["building", item(1, { stage: "building" }), [], {}, /^building$/],
  ["building", item(1, { stage: "building" }), [fact(1, "fixes")], {}, /^fix round$|^building \/ fix round$/],
  ["tests-written", item(1, { stage: "tests" }), [], {}, /^tests written$/],
  ["in-progress", item(1, { stage: "doing" }), [], {}, /^in progress$/],
  ["specced", item(1, { stage: "todo" }), [], { specs: new Map([[1, { branch: "spec/a", files: [] }]]) }, /^specced, not started$/],
  ["no-spec", item(1, { stage: "todo" }), [], {}, /^no spec$/],
  ["not-started", item(1, { stage: "todo", kind: "fix" }), [], {}, /^not started$/],
  ["stage", item(1, { stage: "ext-qa" }), [], {}, /^at QA$/],
];

test("every row of value 5 prints its word", T, () => {
  for (const [id, story, facts, opts, word] of ROWS) {
    const got = states([story], { facts, ...opts })[1];
    assert.equal(got?.id, id, `${id}: got ${JSON.stringify(got)}`);
    assert.match(got.text, word, id);
  }
});

test("a story matching two rows prints the first", T, () => {
  const running = [{ id: "c1", story: 1, branch: "feature/a", pid: process.pid, at: iso(NOW), lanes: [{ name: "unit", status: "running" }] }];
  assert.equal(states([item(1, { stage: "checks", link: { pr: null, branch: "feature/a" } })], { facts: [fact(1, "red")], checks: running })[1]?.id, "check-running");
  assert.equal(states([item(1, { stage: "look" })], { facts: [fact(1, "approved")], checks: running })[1]?.id, "look");
});

test("a check file with a dead pid does not print `check running`, one with a live pid and a pending lane does", T, () => {
  const run = (pid) => [{ id: "c1", story: 1, branch: "feature/a", pid, at: iso(NOW), lanes: [{ name: "unit", status: "running" }] }];
  const one = item(1, { stage: "building", link: { pr: null, branch: "feature/a" } });
  assert.equal(states([one], { checks: run(DEAD) })[1]?.id, "building");
  assert.equal(states([one], { checks: run(process.pid) })[1]?.id, "check-running");
});

test("every stage crossed with every latest fact maps to one of the 19 words, never a silent default", T, () => {
  const ALL = ["merged", "ended", "parked", "filed", "unknown", "look", "waiting-merge", "shipped", "check-running", "check-red", "approved", "review", "building", "tests-written", "in-progress", "specced", "no-spec", "not-started", "stage"];
  const latest = [null, "tests-written", "built", "fixes", "approved", "red", "codex-red", ["verdict", { verdict: "CHANGES" }], ["verdict", { verdict: "APPROVED" }]];
  const flags = { hold: { hold: { reason: "r" } }, inbox: { inbox: true }, hidden: { inbox: true }, done: { closedBy: { by: "merge", pr: 5 } } };
  for (const stage of [...STAGE_IDS, "doing", "hidden", "ext-qa"]) {
    for (const last of latest) {
      const [kind, data] = Array.isArray(last) ? last : [last, {}];
      const got = states([item(1, { stage, link: { pr: 5, branch: "feature/a" }, ...flags[stage] })], { facts: kind ? [fact(1, kind, data)] : [] })[1];
      const where = `${stage} + ${kind}`;
      assert.ok(ALL.includes(got?.id), `${where}: ${JSON.stringify(got)}`);
      if (got.id === "not-started") assert.ok(["todo", "spec"].includes(stage) && !kind, `${where} printed not started`);
      if (stage === "ext-qa") assert.ok(/QA/.test(got.text) && !/not started/.test(got.text), `${where}: ${got.text}`);
    }
  }
});

test("one suffix at most, in the order needs you, waits for, silent", T, () => {
  const silent = { agent: "builder", agentAt: iso(NOW - 5 * 36e5) };
  const after = { after: [{ id: 1, doneAt: null }] };
  const got = states([item(1, { needs: "Answer" }), item(2, after), item(3, silent), item(4, { needs: "Answer", ...after, ...silent })]);
  assert.match(got[1].text, /, needs you$/);
  assert.match(got[2].text, /, waits for #1$/);
  assert.match(got[3].text, /, silent 5 h$/);
  assert.match(got[4].text, /, needs you$/);
  assert.doesNotMatch(got[4].text, /waits for|silent/);
});

test("the same inputs and the same now print the same text, the `silent <n> h` suffix included", T, () => {
  const items = [item(1, { stage: "doing", agent: "builder", agentAt: iso(NOW - 5 * 36e5) })];
  const first = text(model(items));
  assert.match(first, /silent 5 h/);
  assert.equal(text(model(items)), first);
});

test("Needs you: needs, merge line, look, one proposals line a story, in that order, 8 lines and `+<n> more`", T, () => {
  const props = [{ type: "proposal", text: "a", at: iso(NOW) }, { type: "proposal", text: "b", at: iso(NOW) }];
  const items = [item(1, { needs: "Pick a colour" }), item(2, { stage: "merge", link: { pr: 6, branch: "f/2" } }), item(3, { stage: "merge", link: { pr: 7, branch: "f/3" } }), item(4, { stage: "look" }), item(5, { log: props })];
  const out = section(text(model(items, { facts: [fact(2, "approved")] })), "## Needs you");
  const at = ["#1 (", "#2 (Story 2): merge PR #6", "#4 (Story 4): your look", "#5 (Story 5): 2 proposals"].map((part) => out.indexOf(part));
  assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), `order: ${JSON.stringify(at)}`);
  assert.doesNotMatch(out, /#3 \(/); // an open PR not approved: no line
  assert.equal((out.match(/#5 \(/g) || []).length, 1);
  const nine = section(text(model(Array.from({ length: 9 }, (_, i) => item(i + 1, { needs: `Question ${i + 1}` })))), "## Needs you");
  assert.equal(nine.split("\n").filter((line) => /^- #\d+ \(/.test(line)).length, 8);
  assert.match(nine, /^- \+1 more \(trickster story status --json\)$/m);
});

test("Not verified: an old view, an unreadable view, a spec budget that ran out, and the all-read line", T, () => {
  const line = (m) => text(m).split("\n").find((one) => one.startsWith("Not verified:"));
  assert.match(line(model([item(1)], { view: view({ at: iso(NOW - 12 * 6e4) }) })), /PR and branch states are 12 min old/);
  const unreadable = model([item(1, { stage: "doing", link: { pr: null, branch: "feature/a" } })], { view: { unreadable: true }, withStates: true });
  assert.equal(unreadable.states[1].text, "state unknown");
  assert.doesNotMatch(line(unreadable), /nothing/);
  const budget = model([item(1)], { specs: Object.assign(new Map(), { note: "spec budget ran out" }), withStates: true });
  assert.equal(budget.states[1].id, "not-started");
  assert.match(line(budget), /spec presence not read for 1 stories/);
  assert.equal(line(model([item(1)])), "Not verified: nothing; every source was read.");
});

test("a story whose spec read was cut reads not started and counts as unread, never `no spec`", { timeout: 60000 }, () => {
  const specs = Object.assign(new Map([[1, { specs: [] }]]), { note: "spec budget ran out" });
  const cut = model([item(1)], { specs, withStates: true });
  assert.equal(cut.states[1].id, "not-started");
  assert.match(cut.unverified.join("; "), /spec presence not read for 1 stories/);
});

test("spec presence is read for the To do stories above the line, the tracks and a listed main story's parts", { timeout: 60000 }, () => {
  const items = [item(1), item(2), item(3, { level: "main" }), item(4, { parent: 3 }), item(5), item(6, { stage: "doing" })];
  const plan = { tracks: [{ id: "a", stories: [2, 3, 6], retiredAt: null }, { id: "b-r1", stories: [5], retiredAt: iso(NOW) }] };
  assert.deepEqual(status().specStories({ items: items.map((one, at) => ({ ...one, order: at + 1 })), line: { order: 1.5 } }, plan).map((one) => one.id), [1, 2, 3, 4]);
});

test("a track with a dropped story and an id no longer in the list: neither has an open step, the missing one is skipped", T, () => {
  const items = [item(1, { stage: "done", closedBy: { by: "wont-do" }, resolution: { kind: "wont-do" } }), item(2)];
  const m = status().statusModel({ list: { items, next: 9, line: { order: 9, name: "B", goal: "G", at: iso(NOW) } }, facts: [], view: view(), plan: { tracks: [{ id: "a", name: "a", direction: "", stories: [1, 99, 2], retiredAt: null }] }, checks: [], now: NOW, specs: new Map() });
  assert.deepEqual(m.goal.steps.filter((step) => !step.done).map((step) => step.story), [2]);
  assert.ok(!m.goal.steps.some((step) => step.story === 99));
  assert.equal(m.goal.left, 1);
  assert.match(text(m), /## B: 1 steps left/);
});

test("the cuts of value 12: 12 steps (#981), 8 rows, 8 needs; the 24-hour Merged line; the goal clipped to 120", T, () => {
  const open = Array.from({ length: 9 }, (_, i) => item(i + 1, { stage: "doing", needs: `n${i}` }));
  const many = Array.from({ length: 13 }, (_, i) => item(i + 30));
  const out = text(model([...open, ...many, merged(20, 23), merged(21, 25)], { plan: tracked(many) }));
  assert.equal(rowsOf(section(out, "## B:")).length, 12);
  assert.match(section(out, "## B:"), /^\+10 more\b/m); // the 9 running stories stand above the line too, in no track
  assert.equal(rowsOf(section(out, "## In flight")).length, 8);
  assert.match(out, /^Merged:.*#20\b/m);
  assert.doesNotMatch(out.split("\n").find((line) => line.startsWith("Merged:")) || "", /#21\b/);
  const long = status().statusModel({ list: { items: [], next: 1, line: { order: 1, goal: "g".repeat(200), at: iso(NOW) } }, facts: [], view: view(), plan: {}, checks: [], now: NOW });
  assert.ok(long.phase.goal.length <= 120);
  assert.match(text(model([], { batch: false })), /^\*\*No plan set\.\*\*/m);
});

test("max: titles leave the Merged line first; a hard clip ends on a line boundary with the `+<n> lines` line", T, () => {
  const items = [...Array.from({ length: 8 }, (_, i) => item(i + 1, { stage: "doing", needs: "x".repeat(160) })), merged(20, 2), merged(21, 3)];
  const full = text(model(items));
  const trimmed = text(model(items), { max: full.length - 1 });
  assert.ok(trimmed.length <= full.length - 1);
  assert.doesNotMatch(trimmed, /^Merged:.*Story 20/m);
  assert.match(trimmed, /In flight/);
  const clipped = text(model(items), { max: 700 });
  assert.ok(clipped.length <= 700, `${clipped.length} characters`);
  const last = clipped.trimEnd().split("\n").at(-1);
  assert.match(last, /^\+\d+ lines \(trickster story status\)$/);
  for (const line of clipped.split("\n")) assert.ok(full.includes(line) || line === last, `a cut line: ${line}`);
});

test("oneLine drops control, format and line-separator characters, joins whitespace, turns | ` < > [ ] into /, then clips", T, () => {
  const { oneLine } = require("../../scripts/story/text");
  const cc = String.fromCharCode;
  assert.equal(oneLine(`a${cc(27)}b${cc(0x202e)}c${cc(0x200b)}d${cc(0x2028)}e`, 50), "abcde");
  assert.equal(oneLine("a|b`c<d>e[f]g", 50), "a/b/c/d/e/f/g");
  assert.equal(oneLine("  a \n\t b  ", 50), "a b");
  const clipped = oneLine("x".repeat(60), 10);
  assert.ok([...clipped].length <= 10 && clipped.endsWith("…"));
});

test("shortTitle lives in text.js: a 48-character head is clipped to 40", T, () => {
  const { shortTitle } = require("../../scripts/story/text");
  assert.equal(typeof shortTitle, "function");
  assert.ok([...shortTitle(`${"h".repeat(48)}: the rest`)].length <= 40);
});

test("readChecks and isRunning live in scripts/lib/check-runs.js; the dashboard files re-export them", T, () => {
  const lib = require("../../scripts/lib/check-runs");
  assert.equal(require("../../scripts/dashboard/data").readChecks, lib.readChecks);
  assert.equal(require("../../scripts/dashboard/run-rows").isRunning, lib.isRunning);
  const run = (pid) => ({ pid, at: iso(NOW), lanes: [{ name: "unit", status: "running" }] });
  assert.equal(lib.isRunning(run(process.pid), NOW), true);
  assert.equal(lib.isRunning(run(DEAD), NOW), false);
});

test("specSources with budgetMs stops its git calls at the deadline", T, () => {
  const { specSources } = require("../../scripts/story/specs");
  const calls = [];
  const git = (args) => { calls.push(args); const until = Date.now() + 40; while (Date.now() < until) { /* a slow git */ } return { status: 0, stdout: args.includes("for-each-ref") ? "main 1\nfeature/a 2\nfeature/b 3\nfeature/c 4\n" : "", stderr: "" }; };
  const found = specSources({ config: {}, root: os.tmpdir(), dir: os.tmpdir(), clone: () => "a" }, [item(1, { link: { pr: null, branch: "feature/a" } }), item(2, { link: { pr: null, branch: "feature/b" } }), item(3, { link: { pr: null, branch: "feature/c" } })], { git, budgetMs: 30 });
  assert.ok(calls.length <= 2, `${calls.length} git calls after the deadline`);
  assert.ok(found.note, "no note that the budget ran out");
});

// Round 1: the short title drops the type word; two wordings
const TITLES = [[1, "Feature: CI core missing part a: gate", "CI core missing part a"], [2, "Fix: playbooks never exist", "playbooks never exist"], [3, "[Fix] codex sweep can stop the runner", "codex sweep can stop the runner"]];

test("a title's type word (`<word>:` or `[<word>]`) is left out of the short title in the steps table, In flight, Needs you and --json", T, () => {
  const items = TITLES.map(([id, title]) => item(id, { title, stage: "doing", needs: "Answer" }));
  const m = model(items);
  const out = text(m);
  for (const [id, , short] of TITLES) {
    for (const heading of ["## In flight", "## Needs you"]) assert.ok(section(out, heading).includes(`#${id} (${short})`), `${heading} lacks #${id} (${short})`);
    assert.equal(m.noTrack.rows.find((row) => row.id === id)?.title, short);
    const listed = model(items, { plan: tracked(items) });
    assert.ok(listed.goal.steps.find((step) => step.story === id)?.text.includes(`(${short})`));
    assert.ok(section(text(listed), "## B:").includes(`#${id} (${short})`));
  }
  assert.doesNotMatch(out, /\((Feature|Fix)\)|\/Fix\//);
});

test("a title with no type prefix is unchanged; the words are feature, fix, chore, docs, other, in any case", T, () => {
  const cases = [["Plain title here", "Plain title here"], ["FIX: upper case", "upper case"], ["[chore] bracket word", "bracket word"], ["Docs: the guide", "the guide"], ["other: misc", "misc"], ["Release: not a type word", "Release"]];
  const m = model(cases.map(([title], i) => item(i + 1, { title, stage: "doing" })));
  cases.forEach(([, short], i) => assert.equal(m.noTrack.rows.find((row) => row.id === i + 1)?.title, short));
});

test("the steps table's done line reads `<n> done`", T, () => {
  const items = [merged(1, 2), merged(2, 3), item(3)];
  const out = text(model(items, { plan: tracked(items) }));
  assert.match(section(out, "## B:"), /\b2 done\b/);
  assert.doesNotMatch(out, /Done: 2/);
});

test("Needs you reads `1 proposal` for one and `2 proposals` for two", T, () => {
  const props = (n) => Array.from({ length: n }, () => ({ type: "proposal", text: "p", at: iso(NOW) }));
  const out = (n) => section(text(model([item(1, { log: props(n) })])), "## Needs you");
  assert.match(out(1), /: 1 proposal$/m);
  assert.match(out(2), /: 2 proposals$/m);
});
