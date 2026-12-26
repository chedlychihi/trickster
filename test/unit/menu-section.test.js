// #1197 rules of the section (docs/specs/menu-section.md, Test plan "Rules"; Contract): the menu-section program (part B) and the
// switch hook's one new whole-message pattern (part C). The order of the rows stands in test/unit/agents-band-rules.test.js; the
// widths and words in hooks/band/section-*.test.tsx.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const SCRIPT = path.join(ROOT, "scripts", "hooks", "menu-section.js");
const cli = (cwd, args, input) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, input, encoding: "utf8", windowsHide: true, timeout: 60000 });

/** The one JSON line the program answers to `request` in the project */
function ask(main, request) {
  assert.ok(fs.existsSync(SCRIPT), "scripts/hooks/menu-section.js is missing: part B is not built");
  const ran = cli(main, ["hook", "menu-section"], JSON.stringify(request));
  assert.equal(ran.status, 0, ran.stderr);
  const lines = ran.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 1, ran.stdout);
  return { out: JSON.parse(lines[0]), text: ran.stdout };
}

test("menu-section answers the state of the clone in the contract's shape and never the dashboard key", T, (t) => {
  const p = project(t);
  gitIn(p.main, "remote", "add", "origin", "https://github.com/owner/name.git");
  const added = cli(p.main, ["story", "add", "One section above the message box"]);
  assert.equal(added.status, 0, added.stderr);
  const { stateDir } = require("../../scripts/lib/main-checkout");
  const { loadConfig } = require("../../scripts/lib/config");
  const key = require("../../scripts/dashboard/key").ensureKey(stateDir(p.main, { config: loadConfig(p.main) }));

  const { out, text } = ask(p.main, { do: "state" });
  assert.deepEqual(Object.keys(out).sort(), ["autoMerge", "dir", "night", "nightSince", "nightTable", "prs", "questions", "repo", "titles"]);
  assert.equal(out.nightTable, true, "the copy says it prints the Night table");
  assert.deepEqual([out.night, out.nightSince, out.autoMerge, out.repo], [null, null, false, "owner/name"]);
  assert.equal(fs.realpathSync.native(out.dir), fs.realpathSync.native(ROOT));
  assert.deepEqual(out.titles, { 1: "One section above the message box" });
  assert.ok(!text.includes(key), "the answer holds the dashboard key");
});

// #1258 (docs/specs/section-by-kind.md, Spec value 5 and Contract): how many are open, and which story a pull request is
const merged = (fields) => (list) => ({ status: 200, list: { ...list, ...fields(list) } });
const set = (store, id, fields) => assert.equal(store.change(merged((list) => ({ items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }))).status, 200);
const storyProjectOf = (t, count) => {
  const p = project(t);
  for (let n = 1; n <= count; n += 1) { const added = cli(p.main, ["story", "add", `Story ${n} é`]); assert.equal(added.status, 0, added.stderr); }
  return { ...p, store: require("../../scripts/story/store").openStore(p.main) };
};

test("questions counts needs, looks, a story's proposals once, plan notes, due holds, and owner merges", T, (t) => {
  const p = storyProjectOf(t, 6);
  const { legacyMove } = require("../helpers/stage-moves");
  const { appendFact, stamp, readFacts } = require("../../scripts/story/facts");
  const { refOf } = require("../../scripts/story/clone");
  const fact = (id, kind, data) => appendFact(p.store.factsFile, stamp({ story: refOf(id, p.store.clone()), kind, by: "hook", via: "hook", data }));
  set(p.store, 1, { needs: "Which colour?" });
  set(p.store, 2, { log: ["Split it", "Drop it"].map((text) => ({ at: new Date().toISOString(), by: "claude", type: "proposal", kind: "later", exit: "accept", text })) });
  legacyMove(p.store, 3, "look", { branch: "feature/a-3-look", pr: 13 });
  legacyMove(p.store, 4, "merge", { branch: "feature/a-4-merge", pr: 14 });
  fact(4, "verdict", { role: "reviewer", verdict: "APPROVED", sha: "a".repeat(40) });
  fact(4, "approved", { sha: "a".repeat(40), pr: 14 });
  require("../helpers/switch").shipsGreen(p.store.dir, [4]);
  set(p.store, 5, { hold: { reason: "waits for an answer", at: "2026-01-01", ask: "2026-01-08", days: 7 } });
  fact(6, "red", { sha: "b".repeat(40) });
  assert.equal(p.store.change(merged(() => ({ needs: [{ n: 1, text: "Pick a name", story: null, by: "claude", at: new Date().toISOString() }] }))).status, 200);
  const { needsLines } = require("../../scripts/story/needs-you");
  const facts = readFacts(p.store.factsFile).facts.map((one) => ({ ...one, story: String(one.story).replace(/^.*-/, "") }));
  assert.deepEqual(needsLines(p.store.read(), facts).map((line) => line.source).sort(), ["look", "merge", "needs", "proposals"], "the fixture's lines");
  assert.equal(ask(p.main, { do: "state" }).out.questions, 6, "needs, proposals, look, merge, note, hold");
  const { seedState, entry } = require("../helpers/switch");
  const { trustDir } = require("../../scripts/lib/main-checkout");
  seedState(trustDir(p.main), { autoMerge: entry("on") });
  const on = ask(p.main, { do: "state" }).out;
  assert.deepEqual([on.autoMerge, on.questions], [true, 5]);
  set(p.store, 4, { route: { path: "risky", by: "owner" } });
  assert.equal(ask(p.main, { do: "state" }).out.questions, 6, "risky merging is off");
  const { nightEntry, ownerRefusals } = require("../helpers/switch");
  seedState(trustDir(p.main), { autoMerge: entry("on"), nightRun: nightEntry() });
  assert.equal(ask(p.main, { do: "state" }).out.questions, 5, "a night allows the risky merge");
  gitIn(p.main, "branch", "feature/a-4-merge");
  ownerRefusals(p.store.dir, [{ id: 4, pr: 14, head: gitIn(p.main, "rev-parse", "feature/a-4-merge").trim() }]);
  assert.equal(ask(p.main, { do: "state" }).out.questions, 6, "the owner's refusal still waits during a night");
});

test("questions is 0 on an empty list and null on one that cannot be read, and the rest of the answer stays", T, (t) => {
  const p = storyProjectOf(t, 0);
  assert.equal(ask(p.main, { do: "state" }).out.questions, 0);
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "stories.json"), "{ not json");
  const { out } = ask(p.main, { do: "state" });
  assert.deepEqual([out.questions, out.autoMerge], [null, false]);
});

test("prs names the story of each pull request and leaves out one that two stories have", T, (t) => {
  const p = storyProjectOf(t, 3);
  for (const [id, pr] of [[1, 634], [2, 7], [3, 7]]) set(p.store, id, { link: { pr, branch: `feature/a-${id}-x` } });
  assert.deepEqual(ask(p.main, { do: "state" }).out.prs, { 634: "1" });
});

test("menu-section refuses any other request", T, (t) => {
  const p = project(t);
  const { out } = ask(p.main, { do: "end-session" });
  assert.equal(out.ok, false);
  assert.ok(out.reason);
});

test("the switch words end a night with the session only as that whole message", T, () => {
  const { wordsOf } = require("../../scripts/hooks/switch-chat");
  assert.deepEqual(wordsOf("end the session and the night run"), ["nightRun", "off"]);
  for (const text of ["end the session", "end the session and the night run now", "please end the session and the night run",
    "end the session and the night run until 12:00", "end the session and the night run, cap 80", "end the session and the night run\nauto merge on"]) {
    assert.equal(wordsOf(text), null, text);
  }
});

// #1206 (docs/specs/section-small-buttons.md): the chip that is a button's only card
async function chipsModule() {
  const found = await import(require("node:url").pathToFileURL(path.join(ROOT, "hooks", "band", "chips.mjs")).href);
  assert.equal(typeof found.chip, "function", "hooks/band/chips.mjs exports no chip: the small chips are not built");
  assert.equal(typeof found.chipWidth, "function", "hooks/band/chips.mjs exports no chipWidth: the small chips are not built");
  return found;
}
const chipOf = (more) => ({ icon: "Recap", words: "Recap", tone: "quiet", height: 26, lit: false, ...more });

test("a chip is as wide as its known words and writes that width as textLength", T, async () => {
  const { chip, chipWidth } = await chipsModule();
  for (const [words, px] of [["Dashboard", 59], ["Recap", 33], ["End session", 63]]) {
    assert.ok(Math.abs(chipWidth(words) - px) <= 1, `${words}: ${chipWidth(words)}, not ${px}`);
    const found = /textLength="([\d.]+)"/.exec(chip(chipOf({ words })).svg);
    assert.ok(found, `${words}: no textLength`);
    assert.ok(Math.abs(Number(found[1]) - chipWidth(words)) < 0.06, `${words}: textLength ${found[1]}, width ${chipWidth(words)}`);
  }
});

test("a chip escapes its words", T, async () => {
  const { chip } = await chipsModule();
  const { svg } = chip(chipOf({ words: 'a <b "c"' }));
  assert.ok(svg.includes("&lt;b") && svg.includes("&quot;c&quot;"), svg);
  assert.ok(!svg.includes("<b") && !svg.includes('"c"'), svg);
});

test("each tone of a chip has the colours of a dark and a light app", T, async () => {
  const { chip } = await chipsModule();
  for (const [name, more, colours] of [
    ["quiet", {}, ["#2f3034", "#e9e9ec", "#9ea3ac", "#62666e", "#f2f2f2", "#1f2023"]],
    ["night", { tone: "night" }, ["#2c2a45", "#ece7fd", "#b3a6ff", "#6d5aa2"]],
    ["lit", { lit: true }, ["#45464d", "#d3d4d9", "#9ea3ac", "#62666e", "#f2f2f2", "#1f2023"]],
    ["yes", { icon: "", words: "Yes", tone: "yes" }, ["#6d5aa2", "#ffffff"]],
  ]) {
    const svg = chip(chipOf(more)).svg.toLowerCase();
    assert.match(svg, /prefers-color-scheme/, name);
    for (const colour of colours) assert.ok(svg.includes(colour), `${name}: no ${colour}`);
  }
});

test("a state's tone colours the ground, the icon and the words", T, async () => {
  const { chip } = await chipsModule();
  const [dark, light] = chip(chipOf({ words: "4 stopped", tone: "red" })).svg.toLowerCase().split("prefers-color-scheme");
  for (const [part, ground, letters] of [[dark, "#452727", "#f07e7e"], [light, "#fce7e7", "#ac4040"]]) {
    assert.ok(part.includes(`rect{fill:${ground}}`), part);
    assert.ok(part.includes(`path{stroke:${letters}`) && part.includes(`text{fill:${letters}}`), part);
  }
});
