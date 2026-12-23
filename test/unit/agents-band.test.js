// #937 the agents band (docs/specs/agents-band.md, Test plan "Journey agents-band", Spec values 1-8).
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
//   a line is { key, id? (a row), parts: [{ text, key?, w?, color?, press?, button?, end?, svg?, alt? }] } (#1197, menu-section.md)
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
const SEVEN = () => [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", role: "trickster:tracker", status: "waiting" }),
  entry({ id: "r1", started: NOW - 30 * M }), entry({ id: "r2", role: "trickster:researcher", started: NOW - 20 * M }), entry({ id: "r3", role: "trickster:qa-runner", started: NOW - 10 * M }), ended("d", "trickster:docs-checker", 5, "completed", M)];

const bare = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const rowText = (out, id) => textOf(rowLines(out).find((l) => l.id === id));
const history = () => [ended("h1", "trickster:builder", 10, "completed", 30 * M), ended("h2", "trickster:builder", 10, "completed", 40 * M)];
const LONG = "Write the failing tests of the agents band for every user";

test("two agents start: two rows working; one ends and turns to done, then goes, then the section is gone", { timeout: 120000 }, async () => {
  const out = await drawn(two(), {});
  assert.deepEqual(idsOf(out), ["a1", "a2"]);
  assert.equal(rowText(out, "a1"), "› ● Working Build the band #920 Builder 12 min");
  assert.match(out.alt, /2 agents/);
  const done = two().map((e) => (e.id === "a1" ? { ...e, status: "completed", ended: NOW } : e));
  assert.match(rowText(await drawn(done, {}), "a1"), /✓ Done .* ran 12 min/);
  assert.deepEqual(idsOf(await drawn(done, {}, NOW + 3 * M + 1000)), ["a2"]);
  assert.equal(await drawn(done.slice(0, 1), {}, NOW + 3 * M + 1000), null, "nothing runs: no section, no space");
});

test("an agent of twice the usual time is taking long and says the usual time; before two ended ones it just works", { timeout: 120000 }, async () => {
  const late = entry({ id: "a1", started: NOW - 20 * M });
  assert.match(rowText(await drawn([...history(), late], {}), "a1"), /! Taking long .* 20 min, usually 10$/);
  assert.match(rowText(await drawn([history()[0], late], {}), "a1"), /● Working .* 20 min$/);
  assert.match(rowText(await drawn([...history(), entry({ id: "a1", started: NOW - 19 * M })], {}), "a1"), /● Working/);
});

test("the states say their own word and mark; a failed one has Dismiss, a waiting one says it goes on", { timeout: 120000 }, async () => {
  const list = [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", status: "waiting" })];
  const out = await drawn(list, {});
  assert.match(rowText(out, "f"), /✗ Failed .* failed \d\d:\d\d, ran 5 min Dismiss$/);
  assert.match(rowText(out, "s"), /■ Stopped .* stopped \d\d:\d\d, ran 5 min$/);
  assert.match(rowText(out, "w"), /… Standing by .* 12 min, goes on by itself$/);
  assert.match(rowText(await drawn(list, { width: 75 }), "f"), / at \d\d:\d\d Dismiss$/);
  const app = rowLines(await drawn(list, { surface: "desktop" }))[0].parts.find((p) => p.alt === "x");
  assert.ok(app.text === "Failed" && app.svg.startsWith("<svg") && app.color === "error");
});

test("the row shows the story's short title, else the job's words; general-purpose is Helper; a narrow row has no story number", { timeout: 120000 }, async () => {
  assert.match(rowText(await drawn(two(), { titles: { 920: "Menu section" } }), "a1"), /Menu section #920/);
  assert.match(rowText(await drawn(two(), { width: 75 }), "a1"), /^› ● Working Build the band Builder 12 min$/);
  assert.match(rowText(await drawn([entry({ role: "general-purpose" })], {}), "a1"), /Helper/);
});

test("a title is cut to the room left, the time and state words are never cut", { timeout: 120000 }, async () => {
  const list = [entry({ story: null, job: LONG, status: "waiting" })];
  const narrow = rowText(await drawn(list, { width: 75 }), "a1"), wide = rowText(await drawn(list, { width: 160 }), "a1");
  assert.ok(wide.includes(LONG));
  assert.match(narrow, /Standing by Write.*… Builder 12 min, goes on by itself$/);
});

test("background tasks share the last line; a failed one has a row of its own", { timeout: 120000 }, async () => {
  const task = (id, job, more = {}) => entry({ id, role: undefined, job, story: null, backgroundTaskId: `b-${id}`, model: undefined, ...more });
  const out = await drawn([task("t1", "npm run dev"), task("t2", "npm test"), task("t3", "git fetch", { status: "failed", ended: NOW })], {});
  assert.deepEqual(idsOf(out), ["t3"]);
  assert.match(rowText(out, "t3"), /Failed git fetch Background task/);
  assert.match(textOf(lastOf(out)), /2 background npm run dev, npm test/);
});

test("several failures share one line; opened, each has Dismiss and the last line Dismiss all", { timeout: 120000 }, async () => {
  const list = [ended("f1", "trickster:ci-fixer", 5, "failed", M), ended("f2", "trickster:retro", 5, "failed", M)];
  const closed = await drawn(list, {});
  assert.deepEqual([textsOf(closed)[0], buttonsOf(closed)], ["› ✗ 2 failed trickster:ci-fixer job, trickster:retro job", []]);
  const open = await drawn(list, { open: "group" });
  assert.deepEqual(idsOf(open), ["f1", "f2"]);
  assert.deepEqual(buttonsOf(open), ["Dismiss", "Dismiss", "Dismiss all"]);
  assert.equal(await drawn(list, { dismissed: ["f1", "f2"] }), null);
});

test("an opened row shows job and model below it, narrow job and story; on a full page it takes the calmest row's line", { timeout: 120000 }, async () => {
  assert.match(textsOf(await drawn(two(), { open: "a1" }))[1], /Job: Build the band Model: opus 5\.5/);
  assert.match(textsOf(await drawn(two(), { open: "a1", width: 75 }))[1], /Job: Build the band Story #920/);
  const full = SEVEN().slice(2, 6);
  const closed = await drawn(full, {}), open = await drawn(full, { open: "w" });
  assert.equal(open.lines.length, closed.lines.length + 1, "the line, and the button that holds the pushed row");
  assert.deepEqual([idsOf(open).length, buttonsOf(open)], [3, ["1 working"]]);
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
  const list = [...history(), entry({ id: "a1", started: NOW - 25 * M })];
  for (const surface of ["vscode", "mobile"]) assert.equal(textsOf(await drawn(list, { surface }))[0], "Taking long: Build the band, Builder, 25 min, usually 10", surface);
  const icons = async (surface) => (await drawn(two(), { surface })).lines.flatMap((l) => l.parts).filter((p) => p.svg).length;
  assert.deepEqual([await icons("desktop"), await icons("terminal")], [4, 0]);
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
  const roles = ["builder", "tracker", "retro", "qa-runner", "ci-fixer", "researcher", "pr-shipper"];
  fs.writeFileSync(path.join(p.main, ".trickster", "agents-active.json"), JSON.stringify(roles.map((role, i) => ({ role, job: `job ${i}`, since: new Date(Date.now() - (i + 2) * M).toISOString() }))));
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
  assert.ok(lines.length >= 7 && /pr-shipper/.test(bare(out)), "today's status line shows its agents");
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
  const out = await drawn([ended("f1", "trickster:retro", 5, "failed", M)], { compact: true, open: "label:failed", width: 115 });
  const why = out.lines[1].parts.find((part) => part.text === "Ask why");
  assert.match(why.press.why, /^Why did the Retro fail\? Job: "trickster:retro job"/);
});

test("one of several failures, pressed in the open group, keeps the group open and offers Ask why", { timeout: 120000 }, async () => {
  const failed = (id) => ended(id, "trickster:retro", 5, "failed", M);
  const out = await drawn([failed("f1"), failed("f2")], { open: "f1", width: 115 });
  const texts = textsOf(out);
  assert.match(texts[2], /^Reason not known\. .*Ask why$/);
  assert.match(texts.at(-1), /Dismiss all/);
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

test("compact names two at most, trouble first, and counts the rest; two of a kind share one label with Dismiss all when open", { timeout: 120000 }, async () => {
  const task = entry({ id: "t", role: undefined, job: "npm test", story: null, backgroundTaskId: "b1" });
  const failed = (id) => ended(id, "trickster:retro", 5, "failed", M);
  const out = await drawn([failed("f1"), entry({ id: "a1" }), task], { compact: true });
  assert.deepEqual(textsOf(out), ["✗ Failed: trickster:retro job ● Working: Build the band 1 background"]);
  const calm = [entry({ id: "w", status: "waiting", job: "Small findings" }), entry({ id: "a1" }), entry({ id: "a2" }), task];
  assert.deepEqual(textsOf(await drawn([failed("f1"), failed("f2"), ...calm], { compact: true })), ["✗ 2 failed … Standing by: Small findings 2 more, 1 background"]);
  const one = async (view) => textsOf(await drawn([{ ...failed("f1"), story: "#920" }, ...calm], { compact: true, open: "label:failed", ...view }))[1];
  assert.match(await one({}), /^✗ Failed trickster:retro job #920 Retro failed \d\d:\d\d, ran 5 min Ask why Dismiss$/);
  assert.match(await one({ width: 75 }), /^✗ Failed Retro at \d\d:\d\d, ran 5 min Ask why Dismiss$/);
  assert.match(await one({ open: "label:w", width: 75 }), /^… Standing by Builder 12 min, goes on by itself$/);
  const app = await drawn([failed("f1"), ...calm], { compact: true, open: "label:failed", surface: "desktop" });
  assert.deepEqual(app.lines[0].parts.map((p) => [p.text, Boolean(p.svg)]), [["Failed: trickster:retro job", true], ["Standing by: Small findings", true], ["2 more, 1 background", false]]);
  assert.equal(app.lines[1].parts.filter((p) => p.svg).length, 2, "the opened line has the state's and the role's icon");
  assert.deepEqual(textsOf(await drawn([failed("f1"), failed("f2")], { compact: true, open: "label:failed" })), ["✗ 2 failed", "✗ 2 failed trickster:retro job, trickster:retro job Dismiss all"]);
  assert.match(textsOf(await drawn([...calm, entry({ id: "a3" })], { compact: true, open: "label:more" }))[1], /^2 working: Build the band, Build the band, 1 background: npm test$/);
});

test("every line fits a narrow terminal: a failed row, the open group, paging and the compact names", { timeout: 120000 }, async () => {
  const failed = (id) => ended(id, "trickster:ci-fixer", 5, "failed", M);
  const work = (id) => entry({ id, job: LONG, role: "trickster:security-reviewer" });
  const task = entry({ id: "t", role: undefined, job: LONG, story: null, backgroundTaskId: "b1" });
  const cells = (line) => line.parts.reduce((n, p) => n + (p.w ?? [...p.text].length) + (p.button ? 4 : 0) + 1, -1);
  const many = [...["f1", "f2", "f3"].map(failed), ...["r1", "r2", "r3", "r4"].map(work), task];
  for (const [list, view] of [[[failed("f1"), work("r1"), task], {}], [many, {}], [many, { open: "group" }], [many, { open: "f1" }],
    ...["label:failed", "label:more"].map((open) => [many, { compact: true, open }])]) {
    const out = await drawn(list, { width: 75, ...view });
    for (const line of out.lines) assert.ok(cells(line) <= (view.compact ? 75 : 71), `${JSON.stringify(view)} ${cells(line)}: ${textOf(line)}`);
  }
});

test("a shortened paging button still names the trouble behind it; compact names stay whole while they fit", { timeout: 120000 }, async () => {
  const failed = (id) => ended(id, "trickster:ci-fixer", 5, "failed", M);
  const work = (id, minutes) => entry({ id, job: LONG, started: NOW - minutes * M });
  const list = [...history(), ...["f1", "f2", "f3"].map(failed), ...["r1", "r2", "r3", "r4"].map((id) => work(id, 5)), work("slow", 200)];
  for (const id of ["r5", "r6", "r7", "r8"]) list.push(work(id, 5));
  assert.match(textOf(lastOf(await drawn(list, { width: 75, open: "f3" }))), /more: 1 taking long…/);
  assert.equal(textsOf(await drawn([failed("f1"), entry({ id: "a1" })], { compact: true, width: 75 }))[0], "✗ Failed: trickster:ci-fixer job ● Working: Build the band");
});
