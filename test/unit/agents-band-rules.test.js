// #937 agents band, the rules (docs/specs/agents-band.md, Test plan "Rules"; Spec values 3, 4, 5). Contract of hooks/band/rows.mjs
// (plain ES module, see the choice at the top of test/unit/agents-band.test.js): roleOf(type), look(role), fmtTime(ms),
// rowsOf(entries, now), headOf(rows), bandOn(configText). #955: the pages and height of the open band (draw.mjs render; contract in the header of
// test/unit/agents-band.test.js) stand at the end of this file, the journey file being at its line limit. Look table: the owner's band-look.md, copied into TONES below.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { M, NOW, load, entry, ended, groups, wholePart, bare, room, pagesOf } = require("../helpers/band-view");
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
  "security-reviewer": ["shield", "Security reviewer"], retro: ["loop", "Retro"],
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
test("order: failed, taking long, standing by, working longest first, then stopped and done; it moves with a state, never with the clock", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const usual = [ended("u1", "trickster:builder", 5, "completed", 10 * M), ended("u2", "trickster:builder", 5, "completed", 10 * M)];
  const list = [...usual, ended("d", "trickster:docs-checker", 5, "completed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M),
    entry({ id: "short", role: "trickster:researcher", started: NOW - 2 * M }), entry({ id: "work", role: "trickster:qa-runner", started: NOW - 30 * M }),
    entry({ id: "w", role: "trickster:tracker", status: "waiting" }), entry({ id: "long", started: NOW - 11 * M }), ended("f", "trickster:ci-fixer", 5, "failed", M)];
  const ids = (at) => rowsOf(list, at).map((r) => r.id);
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
  const usual = (list) => rowsOf([...list, entry({ id: "now" })], NOW).find((r) => r.id === "now").usual;
  const one = ended("x", "trickster:builder", 10, "completed", 20 * M);
  assert.equal(usual([one, stale]), null, "the stale one is no ended run");
});

const two = () => [entry({ id: "a1" }), entry({ id: "a2", role: "trickster:security-reviewer", job: "Review the diff", story: "#921", started: NOW - 3 * M })];
const drawn = async (list, view, now = NOW) => (await load("draw.mjs")).render(list, now, { surface: "desktop", width: 640, ...view });
const SEVEN = () => [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", role: "trickster:tracker", status: "waiting" }),
  entry({ id: "r1", started: NOW - 30 * M }), entry({ id: "r2", role: "trickster:researcher", started: NOW - 20 * M }), entry({ id: "r3", role: "trickster:qa-runner", started: NOW - 10 * M }), ended("d", "trickster:docs-checker", 5, "completed", M)];

const LONG = "Write the failing tests of the agents band for every user and then some more words to be cut";

test("Details in 12 rows: two agents get two lines each, three or seven get one line each, never taller than the room", { timeout: 120000 }, async () => {
  const two2 = await drawn(two(), { open: true, maxRows: 12 });
  assert.deepEqual([two2.more, two2.pages], [0, 1]);
  assert.ok(groups(two2.source, "data-row").every((g) => g.part("model").length === 1), "two lines: model shown");
  assert.ok(two2.height <= room(12), `${two2.height} px in ${room(12)}`);
  for (const list of [SEVEN().slice(0, 3), SEVEN()]) {
    const out = await drawn(list, { open: true, maxRows: 12 });
    const rows = groups(out.source, "data-row");
    assert.ok(rows.length >= 3 && rows.every((g) => g.part("model").length === 0), "one line: no model part");
    assert.ok(out.height <= room(12), `${out.height} px in ${room(12)}`);
    assert.equal(out.more, list.length - rows.length);
    assert.equal(wholePart(out.source, "head").length, 1, "the head stands");
    for (const g of rows) assert.equal(new Set(g.texts.map((t) => t.y)).size, 1, "all parts of a row on one line");
  }
  assert.equal((await drawn(SEVEN().slice(0, 3), { open: true, maxRows: 12 })).pages, 1);
});

test("the pages of seven agents hold each agent once, in order, and a page past the last shows the last", { timeout: 120000 }, async () => {
  const pages = await pagesOf(SEVEN(), { maxRows: 12 });
  assert.ok(pages.length >= 2);
  assert.deepEqual(pages.flatMap((p) => p.ids), ["f", "s", "w", "r1", "r2", "r3", "d"]);
  for (const p of pages) assert.deepEqual([p.more, p.pages, p.height <= room(12)], [7 - p.ids.length, pages.length, true]);
  const past = await drawn(SEVEN(), { open: true, maxRows: 12, page: 99 });
  assert.deepEqual(groups(past.source, "data-row").map((g) => g.id), pages.at(-1).ids);
  const fewer = SEVEN().slice(0, 3);
  assert.deepEqual(groups((await drawn(fewer, { open: true, maxRows: 12, page: pages.length - 1 })).source, "data-row").map((g) => g.id), fewer.map(e => e.id));
});

test("a place of 3 rows: one row without the head, the seven agents on seven pages", { timeout: 120000 }, async () => {
  const pages = await pagesOf(SEVEN(), { maxRows: 3 });
  assert.equal(pages.length, 7);
  assert.deepEqual(pages.map((p) => p.ids.length), Array(7).fill(1));
  assert.ok(pages.every((p) => wholePart(p.source, "head").length === 0 && p.more === 6));
});

test("over takes rows off the room: fewer rows each time and the drawing still fits", { timeout: 120000 }, async () => {
  const counts = [];
  for (const over of [0, 2, 4]) {
    const out = await drawn(SEVEN(), { open: true, maxRows: 12, over });
    counts.push(groups(out.source, "data-row").length);
    assert.ok(out.height <= room(12, over), `over ${over}: ${out.height} px in ${room(12, over)}`);
  }
  assert.ok(counts[1] < counts[0] && counts[2] < counts[1], counts.join());
});

test("a job with long text stays in its one line, cut, left of the time", { timeout: 120000 }, async () => {
  const list = [entry({ id: "l", story: null, job: LONG, status: "waiting" }), ...SEVEN().slice(3, 6)];
  const row = groups((await drawn(list, { open: true, maxRows: 12 })).source, "data-row").find((g) => g.id === "l");
  assert.ok(row, "the row stands");
  assert.ok(row.text("job").endsWith("…") && row.text("job").length < LONG.length);
  assert.equal(new Set(row.texts.map((t) => t.y)).size, 1);
  assert.ok(Number(row.part("job")[0].x) < Number(row.part("time")[0].x));
});

test("a waiting agent silent for 60 minutes is left out of labels, Details, the head and the terminal; one that works stays", { timeout: 120000 }, async () => {
  const old = entry({ id: "old", status: "waiting", started: NOW - 39 * 60 * M, lastRequest: NOW - 61 * M });
  const fresh = entry({ id: "fresh", status: "waiting", started: NOW - 39 * 60 * M, lastRequest: NOW - 59 * M });
  const busy = entry({ id: "busy", started: NOW - 39 * 60 * M });
  const list = [old, fresh, busy];
  assert.deepEqual(groups((await drawn(list, {})).source, "data-agent").map((g) => g.id).sort(), ["busy", "fresh"]);
  const open = await drawn(list, { open: true });
  assert.deepEqual(groups(open.source, "data-row").map((g) => g.id).sort(), ["busy", "fresh"]);
  assert.match(wholePart(open.source, "head")[0], /2 agents/);
  const term = (await drawn(list, { surface: "terminal", width: 100 })).lines.filter((l) => /^[●✓✗■…]/.test(bare(l).trim()));
  assert.equal(term.length, 2);
  assert.equal(await drawn([old], {}), null, "only a stale wait: no band");
  assert.notEqual(await drawn([{ ...old, lastRequest: NOW - M }], {}), null, "a new request brings it back");
});

test("12 and 14 rows with 1, 3, 7 and 12 agents: every page and its buttons fit, and no row exceeds the picture", { timeout: 120000 }, async () => {
  for (const maxRows of [12, 14]) for (const count of [1, 3, 7, 12]) {
    const list = Array.from({ length: count }, (_, i) => entry({ id: `a${i}` }));
    const pages = await pagesOf(list, { maxRows });
    assert.deepEqual(pages.flatMap(p => p.ids), list.map(e => e.id));
    for (const p of pages) {
      assert.ok(p.height + 28 + 40 <= maxRows * 20, `${maxRows} rows, ${count} agents: ${p.height}`);
      for (const g of groups(p.source, "data-row")) {
        const y = Number(/transform="translate\(0 ([\d.]+)\)"/.exec(g.chunk)[1]);
        const h = Number(/<rect class="rg"[^>]*height="([\d.]+)"/.exec(g.chunk)[1]);
        assert.ok(y + h <= p.height, `${g.id} exceeds its picture`);
      }
    }
  }
});
