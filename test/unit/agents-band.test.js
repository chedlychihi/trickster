// #937 the agents band (docs/features/screens.md, Test plan "Journey agents-band", Spec values 1-8).
//
// CHOICE (the builder follows it): Node 22 runs no .tsx and a plugin module is an ES module, so the band's facts live in two plain
// ES modules that the module imports and these tests load with import(): hooks/band/rows.mjs (roleOf, look, fmtTime, rowsOf, headOf,
// bandOn) and hooks/band/draw.mjs (render, cutAgentRows). The module (hooks/band/register.tsx, named by hooks/hooks.json `modules`)
// stays thin: it reads $.agent.list(), the clock and the config text, calls render() and puts the answer into ui.Svg / Text; its own
// test is hooks/band/band.test.tsx (claude plugin test). Contract used here:
//   entry   { id, role: "trickster:builder", job, story: "#920"|null, model, status: running|waiting|completed|failed|stopped|killed,
//             started: ms|null, ended: ms|null, backgroundTaskId?: string }   (backgroundTaskId set = a background command, no role)
//   render(entries, now, { surface: terminal|desktop|vscode|mobile, width: bodyColumns, open: row id|"group", page, maxRows, over,
//     dismissed: ids, titles: { story number: short title } }) -> null (nothing to show or any error) | { lines, page, pages, alt }
//   a line is { key, id? (a row), parts: [{ text, key?, w?, color?, press?, button?, end?, svg?, alt? }] } (#1197, docs/features/screens.md)
//   cutAgentRows(text) takes the status line's marked agent rows out of its stdout and leaves the rest.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { M, NOW, load, entry, ended, textOf, textsOf, rowLines, idsOf, lastOf, buttonsOf } = require("../helpers/band-view");

const two = () => [entry({ id: "a1" }), entry({ id: "a2", role: "trickster:security-reviewer", job: "Review the diff", story: "#921", started: NOW - 3 * M })];
const drawn = async (list, view, now = NOW) => (await load("draw.mjs")).render(list, now, { surface: "terminal", width: 115, ...view });
const SEVEN = () => [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", role: "trickster:docs-checker", status: "waiting" }),
  entry({ id: "r1", started: NOW - 30 * M }), entry({ id: "r2", role: "trickster:researcher", started: NOW - 20 * M }), entry({ id: "r3", role: "trickster:qa-runner", started: NOW - 10 * M }), ended("d", "trickster:docs-checker", 5, "completed", M)];

const bare = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const rowText = (out, id) => textOf(rowLines(out).find((l) => l.id === id));
const LONG = "Write the failing tests of the agents band for every user";
// #1258: the usual time comes from the remembered runs (view.usual, the store's `usual`), not from the ended entries of the list
const usual = (min = 10) => ({ builder: { runs: [min * M, min * M, min * M], at: NOW } });

test("two agents start: two rows working; one ends and turns to done, then goes, then the section is gone", { timeout: 120000 }, async () => {
  const out = await drawn(two(), {});
  assert.deepEqual(idsOf(out), ["a1", "a2"]);
  assert.equal(rowText(out, "a1"), "Builder Build the band #920 12 min");
  assert.match(out.alt, /2 agents/);
  const done = two().map((e) => (e.id === "a1" ? { ...e, status: "completed", ended: NOW } : e));
  assert.match(rowText(await drawn(done, {}), "a1"), /^Builder Build the band #920 .*✓ Done .*12 min$/);
  assert.deepEqual(idsOf(await drawn(done, {}, NOW + 3 * M + 1000)), ["a2"]);
  assert.equal(await drawn(done.slice(0, 1), {}, NOW + 3 * M + 1000), null, "nothing runs: no section, no space");
});

test("over the remembered usual time the row says it, amber only past twice the usual; without a remembered run only the time", { timeout: 120000 }, async () => {
  const at = async (min, view) => rowLines(await drawn([entry({ id: "a1", started: NOW - min * M })], view))[0];
  for (const [min, colour] of [[15, false], [20, false], [21, true], [25, true]]) {
    const row = await at(min, { usual: usual() });
    assert.match(textOf(row), new RegExp(`${min} min, usually 10$`), String(min));
    assert.equal(row.parts.some((p) => p.color === "warning"), colour, String(min));
  }
  assert.match(textOf(await at(25, {})), /#920 25 min$/);
  const ended2 = [ended("h1", "trickster:builder", 10, "completed", 30 * M), ended("h2", "trickster:builder", 10, "completed", 40 * M)];
  assert.match(rowText(await drawn([...ended2, entry({ id: "a1", started: NOW - 25 * M })], {}), "a1"), /#920 25 min$/, "ended entries of the list give no usual time");
});

test("the states say their own word; a failed one has its time and no button in the row, a waiting one its time", { timeout: 120000 }, async () => {
  const list = [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", status: "waiting" })];
  const out = await drawn(list, {});
  assert.match(rowText(out, "f"), /✗ Failed \d\d:\d\d$/);
  assert.match(rowText(out, "s"), /■ Stopped .*5 min/);
  assert.match(rowText(out, "w"), /Standing by .*12 min/);
  assert.deepEqual(buttonsOf(out), []);
  assert.match(rowText(await drawn(list, { width: 75 }), "f"), /Failed \d\d:\d\d$/);
  const app = rowLines(await drawn(list, { surface: "desktop" }))[0].parts.find((p) => p.alt === "x");
  assert.ok(app.text.startsWith("Failed") && app.svg.startsWith("<svg") && app.color === "error");
});

test("the row shows role, then the story's short title, else the job's words, then the number, also narrow; general-purpose is Helper", { timeout: 120000 }, async () => {
  assert.match(rowText(await drawn(two(), { titles: { 920: "Menu section" } }), "a1"), /^Builder Menu section #920 /);
  assert.equal(rowText(await drawn(two(), { width: 75 }), "a1"), "Builder Build the band #920 12 min");
  assert.match(rowText(await drawn([entry({ role: "general-purpose" })], {}), "a1"), /^Helper /);
});

test("a title is cut to the room left, the time and state words are never cut", { timeout: 120000 }, async () => {
  const list = [entry({ story: null, job: LONG, status: "waiting" })];
  const narrow = rowText(await drawn(list, { width: 75 }), "a1"), wide = rowText(await drawn(list, { width: 160 }), "a1");
  assert.ok(wide.includes(LONG));
  assert.match(narrow, /^Builder Write.*… .*Standing by .*12 min$/);
});

test("each background command is a row of its own below the agents, with its description; a failed one says Failed", { timeout: 120000 }, async () => {
  const task = (id, job, more = {}) => entry({ id, role: undefined, job, story: null, backgroundTaskId: `b-${id}`, model: undefined, ...more });
  const out = await drawn([task("t1", "npm run dev"), task("t3", "git fetch", { status: "failed", ended: NOW }), entry({ id: "a1" })], {});
  assert.deepEqual(idsOf(out), ["a1", "t3", "t1"]);
  assert.match(rowText(out, "t3"), /^Command git fetch .*✗ Failed \d\d:\d\d$/);
  assert.equal(rowText(out, "t1"), "Command npm run dev 12 min");
  assert.ok(textsOf(out).every((text) => !/background task|\d background/i.test(text)));
});

test("several failed agents share one line; opened, each has Ask why and Dismiss and then Dismiss all", { timeout: 120000 }, async () => {
  const list = [ended("f1", "trickster:ci-fixer", 5, "failed", M), ended("f2", "trickster:retro", 5, "failed", M)];
  const closed = await drawn(list, {});
  assert.match(textsOf(closed)[0], /^2 agents trickster:ci-fixer job, trickster:retro job .*Failed$/);
  assert.deepEqual(buttonsOf(closed), []);
  const open = await drawn(list, { open: "group" });
  assert.deepEqual(idsOf(open), ["f1", "f2"]);
  assert.deepEqual(buttonsOf(open), ["Ask why", "Dismiss", "Ask why", "Dismiss", "Dismiss all"]);
  assert.equal(await drawn(list, { dismissed: ["f1", "f2"] }), null);
});

test("an opened row says how long and which model below it; from three rows on the height stays", { timeout: 120000 }, async () => {
  for (const width of [115, 75]) assert.match(textsOf(await drawn(two(), { open: "a1", width }))[1], /^Ran 12 min, opus 5\.5$/, String(width));
  const full = SEVEN().slice(2, 6);
  const closed = await drawn(full, {}), open = await drawn(full, { open: "w" });
  assert.equal(open.lines.length, closed.lines.length);
  assert.ok(idsOf(open).includes("w") && buttonsOf(open).some((text) => /working/.test(text)), textsOf(open).join(" / "));
});

test("hostile text in a job or role is shown as text: no markup, no control signs", { timeout: 120000 }, async () => {
  const evil = [entry({ id: "e1", story: null, job: '<img src=x onerror=alert(1)>\x1b[31m\x07"&', role: "lab:<b>x</b>" }), entry({ id: "e2", job: "</text><script>alert(1)</script>", model: '"><svg onload=1>' })];
  for (const surface of ["terminal", "desktop", "mobile"]) for (const open of ["", "e2"]) {
    const out = await drawn(evil, { surface, open });
    for (const text of [...textsOf(out), out.alt]) assert.doesNotMatch(text, /[\x00-\x1f\x7f-\x9f<>]/);
    for (const p of out.lines.flatMap((l) => l.parts)) if (p.svg) assert.doesNotMatch(p.svg, /<(img|script|b)\b|onload/);
  }
});

test("VS Code and the phone get one sentence a row; the app gets icons, the terminal none", { timeout: 120000 }, async () => {
  const list = [entry({ id: "a1", started: NOW - 25 * M })];
  for (const surface of ["vscode", "mobile"]) assert.equal(textsOf(await drawn(list, { surface, usual: usual() }))[0], "Taking long: Build the band, Builder, 25 min, usually 10", surface);
  const icons = async (surface) => (await drawn(two(), { surface })).lines.flatMap((l) => l.parts).filter((p) => p.svg).length;
  assert.ok(await icons("desktop") >= 2, "a role icon a row");
  assert.equal(await icons("terminal"), 0);
});

test("an error in the section draws nothing and throws nothing", { timeout: 120000 }, async () => {
  const { render } = await load("draw.mjs");
  const boom = { get role() { throw new Error("boom"); }, id: "x", status: "running" };
  for (const list of [[boom], null, undefined, [null], [{ id: 1, status: {}, started: "x" }]]) {
    for (const surface of ["desktop", "terminal"]) assert.equal(render(list, NOW, { surface, width: 100 }), null);
  }
  assert.equal(render(two(), NOW, null), null);
});

/** the status line's own stdout for a project whose session has seven agents, in a terminal of `columns` columns */
function statusOut(t, columns) {
  const p = project(t);
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  const roles = ["builder", "docs-checker", "retro", "qa-runner", "ci-fixer", "researcher", "pr-shipper"];
  fs.writeFileSync(path.join(p.main, ".trickster", "agents-active.json"), JSON.stringify(roles.map((role, i) => ({ role, job: `job ${i}`, agentId: `a${i}`, since: new Date(Date.now() - (i + 2) * M).toISOString() }))));
  const env = { ...process.env, COLUMNS: String(columns) };
  delete env.TRICKSTER_HOOK_NOW;
  const input = JSON.stringify({ session_id: "s1", cwd: p.main, workspace: { current_dir: p.main }, model: { display_name: "Opus 9" } });
  const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "hook", "statusline"], { cwd: p.main, input, env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(ran.status, 0, ran.stderr);
  return ran.stdout.replace(/\n$/, "");
}

test("the band takes trickster's agent rows out of the status line and leaves every other line, marked look-alikes included", { timeout: 120000 }, async (t) => {
  const { cutAgentRows } = await load("draw.mjs");
  const out = statusOut(t, 30); // one column: five rows and a +2 more line
  const lines = out.split("\n");
  assert.ok(lines.length === 7 && /Shipper/.test(bare(out)), "five rows and +2 more, by role name");
  const foreign = ["\x1b[38;2;1;2;3m●\x1b[39m plugin-x builder 3m", "another plugin's line"];
  const cut = cutAgentRows([out, ...foreign].join("\n")).split("\n");
  assert.deepEqual(cut, [lines[0], ...foreign]);
  assert.equal(cutAgentRows(lines[0]), lines[0]);
  assert.equal(cutAgentRows(foreign.join("\n")), foreign.join("\n"), "no mark, no cut");
});

test("agentsBand is a top-level boolean of the config: on by default, false turns it off, anything else is refused", { timeout: 120000 }, () => {
  const { parseConfig } = require("../../scripts/lib/config");
  const read = (extra) => parseConfig(minimalConfig(extra));
  assert.equal(read({}).agentsBand, true);
  assert.equal(read({ agentsBand: false }).agentsBand, false);
  assert.throws(() => read({ agentsBand: "no" }), /agentsBand/);
  assert.equal(read({ ui: { files: [] } }).agentsBand, true, "not under ui");
});

test("trickster's plugin names the module, keeps its hooks and asks for no Claude Code version", { timeout: 120000 }, () => {
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  assert.ok(Array.isArray(file.modules) && file.modules.length === 1, "hooks.json names one module");
  assert.ok(fs.existsSync(path.join(ROOT, "hooks", file.modules[0])), file.modules[0]);
  assert.match(file.modules[0], /band\//);
  const commands = Object.values(file.hooks).flat().flatMap((one) => one.hooks.map((h) => h.command));
  assert.ok(commands.length >= 5 && commands.every((c) => c.startsWith('node "${CLAUDE_PLUGIN_ROOT}/hooks/pinned.js"')), "the other hooks stay as they were");
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin", "plugin.json"), "utf8"));
  assert.deepEqual(Object.keys(manifest).filter((k) => /engine|require|minimum|min_?version|compat|claude/i.test(k)), []);
});

test("the band's sources start programs only through $.process.run, read and write no file, and call no tool", { timeout: 120000 }, () => {
  const dir = path.join(ROOT, "hooks", "band");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(mjs|tsx?|jsx?)$/.test(f) && !/\.test\./.test(f)) : [];
  assert.ok(files.includes("rows.mjs") && files.includes("draw.mjs") && files.some((f) => /^register\./.test(f)), `band files: ${files}`);
  const banned = /child_process|node:|\bfrom\s+["'](?:fs|os|net|http|https|path)["']|\brequire\(|\bimport\(|\beval\(|new Function|\bfetch\(|\$\.(?:network|tool|prompt(?!\.(?:read|fill|submit)\b)|command(?!\.run\b)|session\.append|agent\.(?:spawn|stop|send)|fs\.(?:write|remove|mkdir))/;
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), "utf8"), banned, f);
});

test("the module has its own test, and claude plugin test runs it where the claude command exists", { timeout: 120000 }, (t) => {
  assert.ok(fs.existsSync(path.join(ROOT, "hooks", "band", "band.test.tsx")), "hooks/band/band.test.tsx is missing");
  const names = process.platform === "win32" ? ["claude.exe"] : ["claude"];
  // #1206: a claude below 2.1.354 draws nothing for a button that holds a picture; inside a session the app's own claude comes first
  const all = [process.env.CLAUDE_CODE_EXECPATH, ...(process.env.PATH || "").split(path.delimiter).flatMap((d) => names.map((n) => path.join(d, n)))].filter((f) => f && fs.existsSync(f));
  const enough = (f) => {
    const [major, minor, patch] = (/(\d+)\.(\d+)\.(\d+)/.exec(spawnSync(f, ["--version"], { encoding: "utf8", windowsHide: true, timeout: 30000 }).stdout) || []).slice(1).map(Number);
    return major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 354)));
  };
  const found = all.find(enough);
  if (!found) return t.skip(`claude plugin test skipped: ${all.length ? "claude is older than 2.1.354" : "no claude command on this machine"}`);
  const ran = spawnSync(found, ["plugin", "test", ROOT], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(ran.status, 0, `${ran.stdout}\n${ran.stderr}`);
});

test("a failed row's label, opened in the compact view, offers Ask why, whose press holds the job as a question", { timeout: 120000 }, async () => {
  const out = await drawn([ended("f1", "trickster:retro", 5, "failed", M)], { compact: true, open: "label:f1", width: 115 });
  const why = out.lines[1].parts.find((part) => part.text === "Ask why");
  assert.match(why.press.why, /^Why did the Retro fail\? Job: "trickster:retro job"/);
});

test("one of several failures, pressed in the open group, keeps the group open with Ask why on each", { timeout: 120000 }, async () => {
  const failed = (id) => ended(id, "trickster:retro", 5, "failed", M);
  const out = await drawn([failed("f1"), failed("f2")], { open: "f1", width: 115 });
  assert.deepEqual(idsOf(out), ["f1", "f2"]);
  assert.deepEqual(buttonsOf(out), ["Ask why", "Dismiss", "Ask why", "Dismiss", "Dismiss all"]);
});

// The sum the hook uses, checked alone; the wheel-tick test in hooks/band/band.test.tsx covers the hook.
test("scroll correction adds overflow until maxRows changes, then grows back; invalid reports change nothing", { timeout: 120000 }, async () => {
  const { scrollCorrection } = await load("draw.mjs");
  const first = scrollCorrection(undefined, 12, { contentRows: 14, bodyRows: 12 });
  const second = scrollCorrection(first, 12, { contentRows: 13, bodyRows: 11 });
  assert.deepEqual([first.over, second.over], [2, 4]);
  assert.equal(scrollCorrection(second, 14).over, 0);
  for (const report of [{}, { contentRows: 9, bodyRows: 12 }, { contentRows: NaN, bodyRows: 12 }]) assert.deepEqual(scrollCorrection(second, 12, report), second);
  const rows = await Promise.all([0, 2, 4].map(async (over) => idsOf(await drawn(SEVEN(), { maxRows: 9, over })).length));
  assert.deepEqual(rows, [4, 3, 1]);
});

test("every line fits a narrow terminal: a failed row, the open group, paging and the compact names", { timeout: 120000 }, async () => {
  const failed = (id) => ended(id, "trickster:ci-fixer", 5, "failed", M);
  const work = (id) => entry({ id, job: LONG, role: "trickster:security-reviewer" });
  const task = entry({ id: "t", role: undefined, job: LONG, story: null, backgroundTaskId: "b1" });
  const cells = (line) => line.parts.reduce((n, p) => n + (p.w ?? [...p.text].length) + (p.button ? 4 : 0) + 1, -1);
  const many = [...["f1", "f2", "f3"].map(failed), ...["r1", "r2", "r3", "r4"].map(work), task];
  for (const [list, view] of [[[failed("f1"), work("r1"), task], {}], [many, {}], [many, { open: "group" }], [many, { open: "f1" }],
    ...["label:f1", "label:tasks"].map((open) => [many, { compact: true, open }])]) {
    const out = await drawn(list, { width: 75, ...view });
    for (const line of out.lines) assert.ok(cells(line) <= (view.compact ? 75 : 71), `${JSON.stringify(view)} ${cells(line)}: ${textOf(line)}`);
  }
});

test("a shortened paging button still names the trouble behind it", { timeout: 120000 }, async () => {
  const failed = (id) => ended(id, "trickster:ci-fixer", 5, "failed", M);
  const work = (id, minutes) => entry({ id, job: LONG, started: NOW - minutes * M });
  const list = [...["f1", "f2", "f3"].map(failed), ...["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"].map((id) => work(id, 5)), work("slow", 200)];
  assert.match(textOf(lastOf(await drawn(list, { width: 75, open: "f3", usual: usual() }))), /more: 1 taking long/);
});
