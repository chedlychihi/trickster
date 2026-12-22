// #874 (docs/specs/workflow-map.md, Test plan "Journey workflow-map", rows 1-5): `trickster next` over temp projects (spaces,
// non-ASCII letters); gh is a stub that leaves a marker, so a test fails when `next` starts it. Rules: test/unit/workflow-map.test.js.
//
// THE INTERFACE THESE TESTS ASSUME (the builder is bound to it; everything else is the builder's choice)
//  scripts/story/workflow-map.js  exports { ENTRIES }: plain data, an array of entries
//    { id, kind, name, line, ... }  kind: step | mode | profile | route | proof; `line` is one plain-words line, `name` a short verb or noun
//    step (id = a state word of scripts/story/status-state.js): actor ("the builder or Codex"), skill or agent (optional),
//      command (optional, "<id>" is replaced by the story's number), yours (the owner's part now, or null: nothing),
//      after (the id of the step that follows), settings (config keys, most important first; "<profile>" stands for the clone's
//      work profile), usedBy (optional: the fact kind that proves this clone used the part), byRoute (optional:
//      { tiny|normal|risky: { after?, yours? } } overrides of the route), typed (never needed by the tests)
//    a part that is not workflow: { id, kind: "skill" | "agent", name, line, part: false, reason }
//    mode ids: the lower-case names of MODES (scripts/lib/config.js); profile ids: work profiles (config-work NAMES);
//    route ids: "local", "github" (config-ci SCHEMA.ci) and "train"; proof ids: scripts/ship/proof MODES
//  scripts/story/next.js  exports main(args, cwd) (the command) and linesFor(story, { entries = ENTRIES }) -> string[]
//    where story = { id, title, state: { id, text } }: the lines of the text below, for a state that may have no entry
//  bin/trickster.js: `trickster next [<ref>] [--json]`, a help line; <ref> is `7`, `#7` or a clone's `a-7`
//  The text with a ref, at most 6 lines, each only when it applies, in this order (the first line has the title cleaned by oneLine;
//  no other line holds the title):
//    #<ref> (<title>): <state text>               the status state text of the story
//    next: <after.name>, by <after.actor>          `after` = the step after the story's state (a route's byRoute.after wins)
//    run: <after.command with the number>          only when after.command exists
//    Yours: <step.yours> | Yours: nothing          the story's own step
//    Settings: <key> is <value> (<where>); ...     at most 2: the first two of step.settings not at their default, each key with the value read
//    not yet used here: <after.line>               only while no fact of kind after.usedBy exists in this clone
//  An unknown state: lines[0] as above, then `no workflow entry for state "<id>": trickster story show <ref>` and nothing else.
//  Without a ref: `#<ref> (<title>) <the next: line>` for each story in flight (in-flight state words of status-state.js).
//  --json: { version: 1, stories: [{ id, state, line, lines }] }  line = the `next:` line, lines = the text lines; without a ref every
//  story in flight, with a ref that one story (also when it is not in flight).
//  `trickster story status`: right after each story's row in a table, one line "  <the next: line>"; the story panel's "Next:" =
//  the `next:` line with its first letter capitalised (a Done story keeps its Done line).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story } = require("../helpers/simplify");
const { openStore } = require("../../scripts/story/store");
const { refOf } = require("../../scripts/story/clone");
const W = require("../helpers/workflow-map");
const h = require("../helpers/new-api-story");

const HOSTILE = ["A", String.fromCharCode(27), "[1m", String.fromCharCode(0x202e), "B<img src=x onerror=1>C", String.fromCharCode(0x2028), "D"].join("");
const BAD = new RegExp(`[${String.fromCharCode(27, 0x202e, 0x2028)}<>]`);

/** A project with a fresh view and a gh stub that leaves `gh-started` when anything runs it */
function project(t, items, config = {}, extra = {}) {
  const p = simplify(t, config);
  p.gh = path.join(p.dir, "gh-started");
  const stub = path.join(p.dir, "gh stub.js");
  fs.writeFileSync(stub, `require("node:fs").writeFileSync(${JSON.stringify(p.gh)}, process.argv.slice(2).join(" ")); process.exit(1);\n`);
  p.env.TRICKSTER_GH = stub;
  p.seed(items, { batch: { name: "N é", goal: "g", ids: items.map((one) => one.id), at: new Date().toISOString() }, ...extra }); // a goal lists every story's state, in flight or not
  p.view({});
  // one typed step a story: its row carries the story's state with no track (#981)
  const steps = items.map((one, at) => ({ n: at + 1, text: `Step of #${one.id}`, story: one.id, pr: null, state: "", done: false }));
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks: [], needs: [], goal: { batch: "N é", steps } }));
  t.after(() => assert.equal(fs.existsSync(p.gh), false, "trickster next started gh"));
  return p;
}
/** the status state of a story: { id, state: { id, text } }, from the goal's steps (every story of the batch) */
function rowOf(p, id) {
  const model = JSON.parse(p.ok("status", "--json"));
  const step = model.goal.steps.find((one) => String(one.story) === String(id));
  assert.ok(step, `status has no row for #${id}`);
  return { id: step.story, title: `Story ${id} é`, state: step.state };
}
/** the story's lines and the entry of its state, after the fixture's state is checked */
function read(p, id, expectedState) {
  const row = rowOf(p, id);
  assert.equal(row.state.id, expectedState, `fixture: #${id} is in state ${row.state.id}, not ${expectedState}`);
  const [one] = W.stories(p, `#${id}`);
  return { one, row, step: W.stepOf(expectedState) };
}
const afterOf = (step, route) => W.stepOf(step.byRoute?.[route]?.after ?? step.after) || W.entries().find((one) => one.id === (step.byRoute?.[route]?.after ?? step.after));
const FACTS = { "tests-written": ["tests-written"], building: ["fixes"], review: ["built"], "check-red": ["red"], approved: ["approved"] };
const DATA = { "tests-written": { branch: "feature/a", commit: "abc1234", failing: 2 } };
/** a fact as its writer records it (tests-written needs the test-writer and its three keys) */
const fact = (p, id, kind) => p.record(id, kind, DATA[kind] || {}, kind === "tests-written" ? "test-writer" : "ship");
/** the story at an extension stage: the view names it (an extension stage comes from no fact) */
const atStage = (p, id, stage) => fs.writeFileSync(p.viewFile, JSON.stringify({ at: new Date().toISOString(), prs: {}, branches: {}, stages: { [id]: stage } }));

test("1. a story's facts, state by state: the next step, who and the command are the map's, Yours only where the owner acts, at most 6 lines", { timeout: 180000 }, (t) => {
  const states = ["not-started", ...Object.keys(FACTS)];
  const p = project(t, states.map((_, at) => story(at + 1))); // #973: a chore with no commits gets the short path line
  states.forEach((state, at) => { for (const kind of FACTS[state] || []) fact(p, at + 1, kind); });
  states.forEach((state, at) => {
    const { one, row, step } = read(p, at + 1, state);
    const after = afterOf(step);
    assert.ok(one.lines.length <= 6, `${state}: ${one.lines.length} lines`);
    assert.equal(one.lines[0], `#${row.id} (${row.title}): ${row.state.text}`, state);
    assert.equal(one.line, `next: ${after.name}, by ${after.actor}`, state);
    assert.ok(one.lines.includes(one.line), `${state}: the text has the next line`);
    const run = one.lines.find((line) => line.startsWith("run: "));
    assert.equal(run, after.command ? `run: ${after.command.replace("<id>", at + 1)}` : undefined, `${state}: the command`);
    assert.ok(one.lines.includes(step.yours ? `Yours: ${step.yours}` : "Yours: nothing"), `${state}: Yours`);
    assert.equal(W.nextOk(p, `#${at + 1}`), `${one.lines.join("\n")}\n`, `${state}: the text is the json lines`);
  });
  assert.equal(W.stories(p, "#2")[0].line.replace(/ \(.*/, ""), "next: build, by the builder or Codex", "the spec's own example (tests written)");
  assert.match(W.stories(p, "#1")[0].lines.find((line) => line.startsWith("Yours:")), /^Yours: nothing$/, "an agent's step asks nothing of the owner");
});

test("1b. the tiny route skips the test-writer; a risky card asks the owner at approval; the screen look asks the owner for a picture look", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { kind: "chore", route: { path: "tiny" } }), story(2, { kind: "chore", route: { path: "normal" } }),
    story(3, { kind: "chore", route: { path: "risky" } }), story(4, { kind: "chore", route: { path: "normal" } }), story(5, { link: { pr: 105, branch: "feature/s5" } })]);
  p.view({ prs: { 105: { state: "OPEN", branch: "feature/s5" } } });
  p.record(3, "approved"); p.record(4, "approved"); p.record(5, "pr", { pr: 105 }); p.record(5, "look-asked");
  assert.equal(read(p, 1, "not-started").one.line, `next: ${W.stepOf("building").name}, by ${W.stepOf("building").actor}`, "tiny: build at once");
  assert.notEqual(read(p, 2, "not-started").one.line, read(p, 1, "not-started").one.line, "normal: the tests first");
  assert.notEqual(read(p, 3, "approved").one.lines.find((line) => line.startsWith("Yours:")), "Yours: nothing", "risky: the owner acts");
  assert.equal(read(p, 4, "approved").one.lines.find((line) => line.startsWith("Yours:")), "Yours: nothing", "normal: nothing");
  assert.match(read(p, 5, "look").one.lines.find((line) => line.startsWith("Yours:")), /look|picture|screen/i, "the screen route: the owner looks");
});

test("2. a held story, an open question, a second fix round and a ref with the clone's letter each get their line", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { hold: { reason: "owner away" } }), story(2, { needs: "Which colour?" }), story(3), story(4)]);
  p.record(3, "fixes"); p.record(4, "fixes"); p.record(4, "fixes");
  const held = read(p, 1, "parked").one;
  assert.match(held.lines[0], /parked: owner away/);
  assert.notEqual(held.lines.find((line) => line.startsWith("Yours:")), "Yours: nothing", "a hold waits for the owner");
  const asked = W.stories(p, "#2")[0];
  assert.match(asked.lines.find((line) => line.startsWith("Yours:")), /answer|question/i, "an open question is the owner's");
  assert.doesNotMatch(asked.lines.join("\n"), /Which colour/, "the question's words are not copied");
  assert.doesNotMatch(read(p, 3, "building").one.lines.join("\n"), /round 2/);
  assert.match(read(p, 4, "building").one.lines.join("\n"), /fix round 2/i, "the second round says so");
  const ref = refOf(2, openStore(p.main).clone());
  assert.equal(W.nextOk(p, ref), W.nextOk(p, `#${ref}`), "the clone's letter, with or without #");
  assert.equal(W.nextOk(p, ref), W.nextOk(p, "#2"));
});

test("3. two PRs ready with the train off: the settings are named with the value read, never more than two", { timeout: 180000 }, (t) => {
  const items = [1, 2].map((id) => story(id, { link: { pr: 100 + id, branch: `feature/s${id}` } }));
  const p = project(t, items, { work: { awayMerge: "none" }, merge: { behindOk: "clean", trainMax: 3 } });
  p.view({ prs: { 101: { state: "OPEN", branch: "feature/s1" }, 102: { state: "OPEN", branch: "feature/s2" } }, branches: {} });
  p.record(1, "approved"); p.record(2, "approved");
  const { one, step } = read(p, 1, "waiting-merge");
  for (const key of ["work.awayMerge", "merge.behindOk"]) assert.ok(step.settings.includes(key), `the map lists ${key} for a PR that waits to merge`);
  const set = { "work.awayMerge": "none", "merge.behindOk": "clean", "merge.trainMax": "3" };
  const shown = step.settings.filter((key) => set[key]).slice(0, 2);
  const line = one.lines.find((entry) => entry.startsWith("Settings:"));
  assert.ok(line, "a Settings line");
  for (const key of shown) assert.match(line, new RegExp(`${key.replace(/\./g, "\\.")}\\D*${set[key]}`), `${key} with its value`);
  const named = step.settings.filter((key) => line.includes(key));
  assert.ok(named.length <= 2, `more than two settings: ${named}`);
  assert.deepEqual(named, shown, "the first two that are not at their default");
});

test("3b. another clone's profile shows that clone's value and the key it comes from", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)], { work: { profiles: { light: { builders: 3 } } } });
  p.record(1, "fixes");
  const step = W.stepOf("building");
  assert.ok(step.settings.includes("work.profiles.<profile>.builders"), "the map lists the profile's builders for a story being built");
  const settings = (id) => read(p, id, "building").one.lines.filter((line) => line.startsWith("Settings:")).join("");
  assert.doesNotMatch(settings(1), /work\.profiles\.light\.builders/, "a clone on the default profile has nothing off its default");
  p.git("config", "--local", "trickster.work", "light");
  assert.match(settings(1), /work\.profiles\.light\.builders\D*3/, "a clone on light: its key and value");
});

test("4. a part this clone never used says so; after its first fact the line is gone", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { kind: "chore" }), story(2, { kind: "chore" })]);
  const part = W.stepOf("tests-written");
  assert.equal(part.usedBy, "tests-written", "the part's own fact proves its use");
  const unused = (id) => W.stories(p, `#${id}`)[0].lines.filter((line) => line.startsWith("not yet used here"));
  assert.deepEqual(unused(1), [`not yet used here: ${part.line}`]);
  fact(p, 2, "tests-written");
  assert.deepEqual(unused(1), [], "one fact anywhere in this clone, and the line is gone for good");
  assert.ok(W.stories(p, "#1")[0].lines.length <= 6);
});

test("5. an extension stage with its own line, one without, an overridden rule and a state without an entry", { timeout: 180000 }, (t) => {
  const stage = (line) => ({ kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off", ...(line && { line }) });
  const own = project(t, [story(1)], { extensions: [{ kind: "fact", name: "signed-off" }, stage("the client signs it off")] });
  atStage(own, 1, "ext-sign-off");
  assert.match(read(own, 1, "stage").one.lines.join("\n"), /the client signs it off/);
  const bare = project(t, [story(1)], { extensions: [{ kind: "fact", name: "signed-off" }, stage()] });
  atStage(bare, 1, "ext-sign-off");
  assert.match(read(bare, 1, "stage").one.lines.join("\n"), /Sign-off/, "no line: its name");
  const over = project(t, [story(1)], { extensions: [{ kind: "override", replaces: "rule:workflow", file: "docs/our-workflow.md" }] });
  fs.mkdirSync(path.join(over.main, "docs"), { recursive: true });
  fs.writeFileSync(path.join(over.main, "docs", "our-workflow.md"), "# Our flow\nZEBRA-CONTRACT\n");
  assert.match(W.nextOk(over, "#1"), /^#1 /, "an overridden rule workflow: next still answers");
  assert.ok(fs.existsSync(path.join(path.dirname(W.MAP_FILE), "next.js")), "scripts/story/next.js is missing");
  const lines = require("../../scripts/story/next").linesFor({ id: 7, title: "T", state: { id: "no-such-state", text: "odd" } }, { entries: [] });
  assert.deepEqual(lines, ["#7 (T): odd", 'no workflow entry for state "no-such-state": trickster story show 7']);
});

test("6. status, the command and the story panel say the same next step; no line but the first holds a title; hostile titles are clean", { timeout: 180000 }, async (t) => {
  const where = h.storySample(t);
  const dashboard = await h.serve(t, where.main);
  const one = W.stories(where, `#${h.PANEL}`)[0];
  const out = require("node:child_process").spawnSync(process.execPath, [W.CLI, "story", "status", "--no-file"], { cwd: where.main, encoding: "utf8", windowsHide: true, timeout: 90000 }).stdout;
  const rows = out.split("\n"), at = rows.findIndex((line) => line.includes("Panel story (#"));
  assert.ok(at >= 0, "the story is in the status text");
  assert.equal(rows[at + 1].trim(), one.line, "status: the line right after the story's row");
  assert.ok(!one.line.includes("Panel story") && !one.lines.slice(1).join("\n").includes("Panel story"), "the title is in the first line only");
  const p = project(t, [story(1, { title: HOSTILE })]);
  const text = W.nextOk(p, "#1") + W.nextOk(p) + W.nextOk(p, "--json");
  assert.doesNotMatch(text.replace(/<img[^>]*>/g, ""), BAD, "no control, bidi or separator character");
  assert.doesNotMatch(W.nextOk(p, "#1"), /[<>]/, "no markup of a title");
});

test("7. `next` writes nothing and starts nothing", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2, { hold: { reason: "r" } })]);
  p.record(1, "built");
  const files = [p.listFile, path.join(p.state, "facts.jsonl")];
  const before = files.map((file) => fs.readFileSync(file, "utf8"));
  W.nextOk(p, "#1"); W.nextOk(p); W.nextOk(p, "#2", "--json");
  assert.deepEqual(files.map((file) => fs.readFileSync(file, "utf8")), before);
});

// #874 fix round (the owner's list 1-5)
test("8. the merge step names `trickster merge <pr>` with the story's PR, none without one; waiting-merge asks the owner's yes unless the autoMerge switch is on", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { link: { pr: 101, branch: "feature/s1" } }), story(2)]);
  p.view({ prs: { 101: { state: "OPEN", branch: "feature/s1" } } });
  p.record(1, "approved");
  const lines = (id) => W.stories(p, `#${id}`)[0].lines;
  assert.ok(lines(1).includes("run: trickster merge 101"), lines(1).join("\n"));
  assert.ok(lines(1).includes("Yours: say yes to the merge"), "autoMerge is not true here");
  require("../helpers/switch").autoMergeOn(p);
  assert.ok(lines(1).includes("Yours: nothing"), "autoMerge true: nothing");
  assert.equal(lines(2).some((line) => /^run: trickster merge/.test(line)), false);
});

test("9. a setting that keeps a named part off says so: `merging while Away: off here, work.awayMerge is none`, at most 2 settings", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { link: { pr: 101, branch: "feature/s1" } }), story(2)], { work: { awayMerge: "none" }, merge: { behindOk: "clean" }, codex: { enabled: false } });
  p.view({ prs: { 101: { state: "OPEN", branch: "feature/s1" } } });
  p.record(1, "approved"); p.record(2, "fixes"); // story 2 is being built: the Codex part is that step's
  assert.match(W.stories(p, "#1")[0].lines.find((line) => line.startsWith("Settings:")), /merging while Away: off here, work\.awayMerge is none; merge\.behindOk is clean/);
  assert.match(W.stories(p, "#2")[0].lines.find((line) => line.startsWith("Settings:")), /Codex: off here, codex\.enabled is false/);
});

test("11. a red check sends a session to the same builder fixing the red lines, then the check; never to Codex", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)]);
  p.record(1, "red");
  const { one } = read(p, 1, "check-red");
  assert.match(one.line, /fix the red lines, by the same builder/);
  assert.ok(one.lines.includes("run: trickster check --no-post --story 1"), one.lines.join("\n"));
});

test("10. the review step names no command the CLI refuses; a state text keeps one `next:`", { timeout: 180000 }, (t) => {
  assert.equal(W.stepOf("review").command, undefined, "story card review takes a card file and a diff stat, not a story number");
  const p = project(t, [story(1, { steps: [{ id: 1, type: "task", text: "Next: do the thing", done: false, at: "2026-11-20T10:00:00.000Z", addedAt: "2026-11-20T10:00:00.000Z", serves: 1 }] })]);
  p.record(1, "fixes");
  assert.doesNotMatch(W.stories(p, "#1")[0].lines[0], /next: Next:/i);
});
