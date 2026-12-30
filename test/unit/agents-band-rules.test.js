// #937 agents band, the rules (docs/features/screens.md, Test plan "Rules"; Spec values 3, 4, 5). Contract of hooks/band/rows.mjs
// (plain ES module, see the choice at the top of test/unit/agents-band.test.js): roleOf(type), look(role), fmtTime(ms),
// rowsOf(entries, now), headOf(rows), bandOn(configText). #955, #1197: the pages of the rows (draw.mjs render; contract in the header of
// test/unit/agents-band.test.js) stand at the end of this file, the journey file being at its line limit. Look table: the owner's band-look.md, copied into TONES below.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { M, NOW, load, entry, ended, textOf, textsOf, idsOf, buttonsOf } = require("../helpers/band-view");
const T = { timeout: 120000 };
const AGENTS = path.join(__dirname, "..", "..", "agents");
// tone: [dark text, dark ground, light text, light ground, terminal rgb]
const TONES = {
  blue: ["#70a6f6", "#283547", "#3e66a2", "#e8f1fe", [86, 156, 214]], cyan: ["#33b6c1", "#1f3a3c", "#1d7077", "#e2f5f6", [86, 182, 194]],
  pink: ["#ea84bf", "#442e3b", "#944d76", "#fcecf5", [224, 108, 180]], red: ["#f07e7e", "#452727", "#ac4040", "#fce7e7", [224, 80, 80]],
  orange: ["#f2994a", "#463424", "#8f5a2c", "#fdf1e6", [230, 145, 56]], green: ["#51b986", "#253a30", "#307352", "#e6f5ee", [152, 195, 121]],
  yellow: ["#d9ab2b", "#41381e", "#7e6319", "#faf3e1", [229, 192, 123]], purple: ["#af95fa", "#373148", "#6d5aa2", "#f3effe", [198, 120, 221]],
  gray: ["#9ea3ac", "#313235", "#62666e", "#efeff1", [150, 150, 150]],
};
// role: [icon, shown name]
const ROLES = {
  builder: ["tool", "Builder"], researcher: ["find", "Researcher"], "test-writer": ["test", "Test writer"], "spec-reviewer": ["eye", "Spec critic"], "spec-writer": ["doc", "Spec writer"],
  "ux-reviewer": ["screen", "UX reviewer"],
  "security-reviewer": ["shield", "Security reviewer"], retro: ["loop", "Retro"],
  "pr-shipper": ["ship", "Shipper"], "ci-fixer": ["tool", "Check fixer"], "qa-runner": ["test", "Test runner"],
  "card-reviewer": ["eye", "Card reviewer"], "docs-checker": ["doc", "Docs checker"], "explore-cheap": ["find", "Explorer"], "prompt-reader": ["doc", "Prompt reader"],
};
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const rgbHex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
const colourOfFile = (role) => /^color:\s*(\w+)/m.exec(fs.readFileSync(path.join(AGENTS, `${role}.md`), "utf8"))[1];
test("every agent file has a row in the table, and every row an agent file", T, () => {
  const files = fs.readdirSync(AGENTS).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort();
  assert.deepEqual(files, Object.keys(ROLES).sort());
});
test("each role has the colour of its agent file, the icon and the name of the table, with or without the trickster: prefix", T, async () => {
  const { look, roleOf } = await load("rows.mjs");
  for (const [role, [icon, name]] of Object.entries(ROLES)) {
    for (const type of [role, `trickster:${role}`]) {
      const one = look(roleOf(type));
      assert.deepEqual([one.tone, one.icon, one.name], [colourOfFile(role), icon, name], type);
    }
  }
});
test("#1490: an old run of the gone module-reviewer is still drawn", T, async () => {
  const { look, roleOf } = await load("rows.mjs");
  const one = look(roleOf("trickster:module-reviewer"));
  assert.deepEqual([one.tone, one.icon, one.name], ["cyan", "eye", "Module reviewer"]);
});
test("a role of another plugin is grey with the plain icon and its own name, never the colour of a trickster role of the same name", T, async () => {
  const { look, roleOf } = await load("rows.mjs");
  for (const type of ["lab:runner", "lab:builder"]) {
    const one = look(roleOf(type));
    assert.deepEqual([one.tone, one.icon], ["gray", "robot"], type);
  }
  assert.equal(look(roleOf("lab:runner")).name, "Runner");
  assert.notEqual(look(roleOf("lab:builder")).tone, look(roleOf("trickster:builder")).tone);
});
test("a role named like an Object.prototype key is another plugin's grey robot, never a crash", T, async () => {
  const { look, roleOf } = await load("rows.mjs");
  for (const type of ["constructor", "trickster:__proto__", "toString", "trickster:hasOwnProperty"]) {
    const one = look(roleOf(type));
    assert.deepEqual([one.tone, one.icon], ["gray", "robot"], type);
  }
});
test("every label holds the colours of the table and a contrast of 4.5 on a light and a dark app", T, async () => {
  const { look, roleOf } = await load("rows.mjs");
  const roles = [...Object.keys(ROLES).map((r) => `trickster:${r}`), "lab:runner", "task"];
  for (const type of roles) {
    const one = look(roleOf(type));
    const [dt, dg, lt, lg, term] = TONES[one.tone];
    assert.deepEqual([one.dark.text, one.dark.ground, one.light.text, one.light.ground, one.term], [dt, dg, lt, lg, term], type);
    assert.ok(contrast(dt, dg) >= 4.5 && contrast(lt, lg) >= 4.5, `${type} on its label`);
    assert.ok(contrast(rgbHex(term), "#0c0c0c") >= 4.5, `${type} in a dark terminal`);
  }
});
test("a time is written <1 min, N min rounded down, 1 h 05; no start, no time", T, async () => {
  const { fmtTime } = await load("rows.mjs");
  const cases = [[0, "<1 min"], [59999, "<1 min"], [M, "1 min"], [59 * M + 59999, "59 min"], [60 * M, "1 h 00"], [65 * M, "1 h 05"], [125 * M, "2 h 05"]];
  for (const [ms, text] of cases) assert.equal(fmtTime(ms), text, String(ms));
  assert.equal(fmtTime(null), "");
});
test("usually N min comes from the remembered runs of the role, never from the ended entries of the list", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const run = entry({ id: "now", role: "trickster:builder" });
  const usual = (list, runs) => rowsOf([...list, run], NOW, runs).find((r) => r.id === "now").usual;
  assert.equal(usual([]), null);
  assert.equal(usual([ended("x", "trickster:builder", 10, "completed", 20 * M), ended("y", "trickster:builder", 10, "completed", 30 * M)]), null);
  assert.equal(usual([], { builder: { runs: [4 * M, 10 * M, 20 * M], at: NOW } }), 10);
  assert.equal(usual([], { researcher: { runs: [10 * M], at: NOW } }), null);
});
test("states come from the report: running, waits, done, failed, stopped (killed too)", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const list = [entry({ id: "r" }), entry({ id: "w", status: "waiting" }), ended("d", "trickster:docs-checker", 5, "completed", M),
    ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), ended("k", "trickster:retro", 5, "killed", M)];
  const state = Object.fromEntries(rowsOf(list, NOW).map((r) => [r.id, r.state]));
  assert.deepEqual(state, { r: "run", w: "wait", d: "done", f: "failed", s: "stopped", k: "stopped" });
});
test("order: failed, taking long, standing by, working longest first, then stopped and done; it moves with a state, never with the clock", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const runs = { builder: { runs: [5 * M, 5 * M, 5 * M], at: NOW } };
  const list = [ended("d", "trickster:docs-checker", 5, "completed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M),
    entry({ id: "short", role: "trickster:researcher", started: NOW - 2 * M }), entry({ id: "work", role: "trickster:qa-runner", started: NOW - 30 * M }),
    entry({ id: "w", role: "trickster:docs-checker", status: "waiting" }), entry({ id: "long", started: NOW - 11 * M }), ended("f", "trickster:ci-fixer", 5, "failed", M)];
  const ids = (at) => rowsOf(list, at, runs).map((r) => r.id);
  assert.deepEqual(ids(NOW), ["f", "long", "w", "work", "short", "s", "d"]);
  assert.deepEqual(ids(NOW + 30000), ids(NOW));
});

test("done stays 3 minutes and only when it ran over 1 minute; failed and stopped do not leave by time, a failed task too", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const count = (...args) => rowsOf([ended("x", ...args)], NOW).length;
  assert.equal(count("trickster:docs-checker", 0.5, "completed", 5000), 0, "30 s of work: no label");
  assert.equal(count("trickster:docs-checker", 1.5, "completed", 5000), 1);
  assert.equal(count("trickster:docs-checker", 2, "completed", 179000), 1);
  assert.equal(count("trickster:docs-checker", 2, "completed", 181000), 0, "after 3 minutes");
  for (const status of ["failed", "stopped"]) assert.equal(count("trickster:ci-fixer", 0.2, status, 60 * M), 1, `${status} an hour ago still shows`);
  assert.equal(rowsOf([entry({ id: "t", backgroundTaskId: "t", status: "failed", ended: NOW - 60 * M })], NOW).length, 1, "a failed task");
});

test("a background command is told by Claude Code's task number and has no role; agents and commands count apart in the head", T, async () => {
  const { rowsOf, headOf } = await load("rows.mjs");
  const task = (id, job) => entry({ id, role: undefined, job, story: null, backgroundTaskId: `b${id}` });
  const rows = rowsOf([entry({ id: "a" }), entry({ id: "b2", started: NOW - 3 * M }), task("t1", "npm run dev"), task("t2", "npm test")], NOW);
  assert.deepEqual(rows.map((r) => r.kind).sort(), ["agent", "agent", "task", "task"]);
  assert.match(headOf(rows), /\b2 agents\b/);
  assert.match(headOf(rows), /\b2 background tasks\b/);
  assert.match(headOf(rows.filter((r) => r.id !== "t2")), /\b1 background task\b/);
});
test("agentsBand is on unless the project's config says false; a config that cannot be read leaves it on", T, async () => {
  const { bandOn } = await load("rows.mjs");
  assert.equal(bandOn(JSON.stringify({ agentsBand: false })), false);
  assert.equal(bandOn(JSON.stringify({ agentsBand: true })), true);
  for (const text of [JSON.stringify({}), "{ not json", "", undefined]) assert.equal(bandOn(text), true, String(text));
});
test("#955: a waiting agent with its last request 59 minutes old stays, 61 minutes old is gone; the start counts without a request", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const ids = (e) => rowsOf([e], NOW).map((r) => r.id);
  const wait = (more) => entry({ id: "w", status: "waiting", started: NOW - 39 * 60 * M, ...more });
  assert.deepEqual(ids(wait({ lastRequest: NOW - 59 * M })), ["w"]);
  assert.deepEqual(ids(wait({ lastRequest: NOW - 61 * M })), []);
  assert.deepEqual(ids(wait({ lastRequest: NOW - 60 * M })), []);
  assert.deepEqual(ids(wait({ started: NOW - 59 * M })), ["w"]);
  assert.deepEqual(ids(wait({ started: NOW - 61 * M })), []);
});
test("#955: a running agent of any age stays, and a waiting one that sent a new request is back with its own time", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const old = entry({ id: "r", started: NOW - 39 * 60 * M, lastRequest: NOW - 5 * 60 * M });
  assert.equal(rowsOf([old], NOW)[0].time, "39 h 00");
  const stale = entry({ id: "w", status: "waiting", started: NOW - 3 * 60 * M, lastRequest: NOW - 61 * M });
  assert.equal(rowsOf([stale], NOW).length, 0);
  assert.equal(rowsOf([{ ...stale, status: "running", lastRequest: NOW - M }], NOW)[0].time, "3 h 00");
});
test("#955: a stale waiting agent is not counted in the head, is never shown done and does not shape usually", T, async () => {
  const { rowsOf, headOf } = await load("rows.mjs");
  const stale = entry({ id: "s", status: "waiting", started: NOW - 39 * 60 * M, lastRequest: NOW - 61 * M });
  const run = entry({ id: "r" });
  assert.match(headOf(rowsOf([stale, run], NOW)), /\b1 agent\b/);
  assert.deepEqual(rowsOf([stale], NOW), []);
  assert.equal(rowsOf([stale, entry({ id: "now" })], NOW).find((r) => r.id === "now").usual, null, "no remembered run, no usual time");
});

const drawn = async (list, view) => (await load("draw.mjs")).render(list, NOW, { surface: "terminal", width: 115, ...view });
const SEVEN = () => [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", role: "trickster:docs-checker", status: "waiting" }),
  entry({ id: "r1", started: NOW - 30 * M }), entry({ id: "r2", role: "trickster:researcher", started: NOW - 20 * M }), entry({ id: "r3", role: "trickster:qa-runner", started: NOW - 10 * M }), ended("d", "trickster:docs-checker", 5, "completed", M)];

test("seven agents: four rows and a button that names the rest; the next page keeps the height and names the trouble behind", T, async () => {
  const first = await drawn(SEVEN(), {}), next = await drawn(SEVEN(), { page: 1 });
  assert.deepEqual([...idsOf(first), ...idsOf(next)], ["f", "w", "r1", "r2", "r3", "s", "d"]);
  assert.deepEqual(buttonsOf(first), ["3 more: 1 working, 1 stopped, 1 done"]);
  assert.deepEqual(buttonsOf(next), ["Back: 1 failed"]);
  assert.equal(next.lines.length, first.lines.length);
  assert.deepEqual(idsOf(await drawn(SEVEN(), { page: 99 })), idsOf(next), "past the last shows the last");
});

test("only stopped and done behind the button: their counts alone", T, async () => {
  const list = [...SEVEN().slice(2, 6), ...SEVEN().filter((e) => ["s", "d"].includes(e.id))];
  assert.deepEqual(buttonsOf(await drawn(list, {})), ["1 stopped, 1 done"]);
});

test("a place with less room puts rows on the next pages, one row at least", T, async () => {
  for (const [maxRows, shown] of [[12, 4], [6, 2], [3, 1]]) assert.equal(idsOf(await drawn(SEVEN(), { maxRows })).length, shown, `${maxRows} rows of place`);
});

test("a waiting agent silent for 60 minutes is left out of the rows and the head; one that works stays", T, async () => {
  const old = entry({ id: "old", status: "waiting", started: NOW - 39 * 60 * M, lastRequest: NOW - 61 * M });
  const busy = entry({ id: "busy", started: NOW - 39 * 60 * M });
  const out = await drawn([old, busy], {});
  assert.deepEqual(idsOf(out), ["busy"]);
  assert.match(out.alt, /^1 agent at work/);
  assert.equal(await drawn([old], {}), null, "only a stale wait: no section");
  assert.notEqual(await drawn([{ ...old, lastRequest: NOW - M }], {}), null, "a new request brings it back");
  assert.equal(textsOf(out).length, 1);
});

// moved here from the journey file, which is at its line limit
test("compact shows every agent and command as its own chip: role, title, number, progress; two lines at most, then +N more", { timeout: 120000 }, async () => {
  const task = (id) => entry({ id, role: undefined, job: `npm test ${id}`, story: null, backgroundTaskId: id });
  const failed = { ...ended("f1", "trickster:retro", 5, "failed", M), story: "#920" };
  const calm = [entry({ id: "w", status: "waiting", job: "Small findings", story: null }), ...["a1", "a2"].map((id) => entry({ id, story: null }))];
  const app = await drawn([failed, ...calm, task("t1"), task("t2")], { compact: true, surface: "desktop", width: 95 });
  const chips = app.lines.flatMap((line) => line.parts);
  assert.equal(chips.length, 6);
  assert.match(chips[0].text, /^Retro .*#920 failed$/);
  assert.match(chips[1].text, /^Builder Small find.* \d+ min$/);
  assert.match(chips.at(-1).text, /npm test t2 \d+ min$/);
  assert.ok(chips.every((p) => p.button && !/ more|background tasks/.test(p.text)));
  const crowd = Array.from({ length: 12 }, (_, i) => entry({ id: `c${i}`, story: "#920" }));
  const two = await drawn([...crowd, task("t1"), task("t2")], { compact: true, surface: "desktop", width: 95, open: "label:more" });
  assert.deepEqual([two.lines.length, two.lines[1].parts.at(-1).text], [3, `+${14 - two.lines[0].parts.length - two.lines[1].parts.length + 1} more`]);
  assert.match(textOf(two.lines[2]), /^Builder .*#920, Builder/);
  for (const id of ["t1", "t2"]) assert.ok(two.lines.slice(0, 2).some((line) => line.parts.some((p) => p.text.includes(`npm test ${id}`))), "the shorter kind stays");
  assert.notEqual(chips[0].tone, "orange", "a failed chip has the quiet ground, not its role's");
  assert.equal(chips[1].tone, "blue");
  const one = async (view) => textsOf(await drawn([failed, ...calm], { compact: true, open: "label:f1", ...view })).at(-1);
  for (const width of [115, 75]) assert.match(await one({ width }), /Failed \d\d:\d\d Ran 5 min.* Ask why Dismiss$/, String(width));
  assert.match(await one({ width: 115 }), /^trickster:retro job #920 .*Ran 5 min, opus 5\.5 Ask why Dismiss$/);
  assert.match(await one({ open: "label:w", width: 75 }), /12 min/);
});
