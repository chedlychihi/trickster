// #937 agents band, the rules (docs/specs/agents-band.md, Test plan "Rules"; Spec values 3, 4, 5). Contract of hooks/band/rows.mjs
// (plain ES module, see the choice at the top of test/journeys/agents-band.test.js): roleOf(type), look(role), fmtTime(ms),
// rowsOf(entries, now), headOf(rows), bandOn(configText). Look table: the owner's band-look.md, copied into TONES below.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { M, NOW, load, entry, ended } = require("../helpers/band-view");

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
  builder: ["tool", "Builder"], researcher: ["find", "Researcher"], "test-writer": ["test", "Test writer"], "spec-reviewer": ["eye", "Spec critic"],
  "module-reviewer": ["eye", "Module reviewer"], "screens-checker": ["screen", "Screens checker"], "ux-reviewer": ["screen", "UX reviewer"],
  "security-reviewer": ["shield", "Security reviewer"], "isolation-reviewer": ["shield", "Isolation reviewer"], retro: ["loop", "Retro"],
  "pr-shipper": ["ship", "Shipper"], "ci-fixer": ["tool", "Check fixer"], tracker: ["list", "Tracker"], "qa-runner": ["test", "Test runner"],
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

test("usually N min is the middle of the ended runs of the role, from two of them; before that no usual time", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const run = entry({ id: "now", role: "trickster:builder" });
  const usual = (list) => rowsOf([...list, run], NOW).find((r) => r.id === "now").usual;
  assert.equal(usual([]), null);
  assert.equal(usual([ended("x", "trickster:builder", 10, "completed", 20 * M)]), null);
  assert.equal(usual([ended("x", "trickster:builder", 10, "completed", 20 * M), ended("y", "trickster:builder", 10, "completed", 30 * M)]), 10);
  assert.equal(usual([4, 10, 20].map((m, i) => ended(`e${i}`, "trickster:builder", m, "completed", (20 + i) * M))), 10);
  assert.equal(usual([4, 10, 20].map((m, i) => ended(`e${i}`, "trickster:researcher", m, "completed", (20 + i) * M))), null);
});

test("states come from the report: running, waits, done, failed, stopped (killed too)", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const list = [entry({ id: "r" }), entry({ id: "w", status: "waiting" }), ended("d", "trickster:docs-checker", 5, "completed", M),
    ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), ended("k", "trickster:retro", 5, "killed", M)];
  const state = Object.fromEntries(rowsOf(list, NOW).map((r) => [r.id, r.state]));
  assert.deepEqual(state, { r: "run", w: "wait", d: "done", f: "failed", s: "stopped", k: "stopped" });
});

test("order: failed, stopped, waits, running longest first, done; it moves with a state, never with the clock", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const list = [ended("d", "trickster:docs-checker", 5, "completed", M), entry({ id: "r5", started: NOW - 5 * M }), entry({ id: "r20", started: NOW - 20 * M }),
    entry({ id: "w", status: "waiting" }), ended("s", "trickster:ux-reviewer", 5, "stopped", M), ended("f", "trickster:ci-fixer", 5, "failed", M)];
  const ids = (now, l = list) => rowsOf(l, now).map((r) => r.id);
  assert.deepEqual(ids(NOW), ["f", "s", "w", "r20", "r5", "d"]);
  assert.deepEqual(ids(NOW + 90000), ids(NOW));
  const failedNow = ids(NOW, list.map((e) => (e.id === "r5" ? { ...e, status: "failed", ended: NOW - 1000 } : e)));
  assert.deepEqual(new Set(failedNow.slice(0, 2)), new Set(["f", "r5"]));
  assert.equal(failedNow[2], "s");
});

test("done stays 3 minutes and only when it ran over 1 minute; failed and stopped stay 3 minutes whatever they ran", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const count = (...args) => rowsOf([ended("x", ...args)], NOW).length;
  assert.equal(count("trickster:docs-checker", 0.5, "completed", 5000), 0, "30 s of work: no label");
  assert.equal(count("trickster:docs-checker", 1.5, "completed", 5000), 1);
  assert.equal(count("trickster:docs-checker", 2, "completed", 179000), 1);
  assert.equal(count("trickster:docs-checker", 2, "completed", 181000), 0, "after 3 minutes");
  for (const status of ["failed", "stopped"]) {
    assert.equal(count("trickster:ci-fixer", 0.2, status, 170000), 1, `${status} after 12 s of work shows`);
    assert.equal(count("trickster:ci-fixer", 0.2, status, 181000), 0, `${status} after 3 minutes is gone`);
  }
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
