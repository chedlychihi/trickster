// #937 the agents band (docs/specs/agents-band.md, Test plan "Journey agents-band", Spec values 1-8).
//
// CHOICE (the builder follows it): Node 22 runs no .tsx and a plugin module is an ES module, so the band's facts live in two plain
// ES modules that the module imports and these tests load with import(): hooks/band/rows.mjs (roleOf, look, fmtTime, rowsOf, headOf,
// bandOn) and hooks/band/draw.mjs (render, cutAgentRows). The module (hooks/band/register.tsx, named by hooks/hooks.json `modules`)
// stays thin: it reads $.agent.list(), the clock and the config text, calls render() and puts the answer into ui.Svg / Text; its own
// test is hooks/band/band.test.tsx (claude plugin test). Contract used here:
//   entry   { id, role: "trickster:builder", job, story: "#920"|null, model, status: running|waiting|completed|failed|stopped|killed,
//             started: ms|null, ended: ms|null, backgroundTaskId?: string }   (backgroundTaskId set = a background command, no role)
//   render(entries, now, { surface: terminal|desktop|vscode|mobile, width: px (terminal: columns), open: Details? })
//     -> null (nothing to show or any error) | { kind: "svg", source, alt, more: N } | { kind: "text", lines: [string] }
// #955 (docs/specs/agents-band-details-always-fits-its-plac.md): view also takes maxRows (rows of the place, 20 px each; missing: five rows),
//   page (0 is the first; past the last shows the last) and over (rows taken off the room, from the app's ui.scroll report). The open answer
//   also gives pages (N >= 1), more (rows on the other pages) and height (px of the whole drawing, never above the room of Spec value 1,
//   save the one row that always stands, then without the head). Two lines per agent (a model part) while all fit, else one line (no model
//   part, every part of a row at the same y). "+N more" is a button of the module, not a part of the picture when open.
//   An entry may carry lastRequest (ms): a waiting one with nothing sent for 60 minutes (else since its start) is left out everywhere.
//   svg: a label is <g data-agent=id data-state=run|wait|done|failed|stopped data-line=n>, a Details row <g data-row=id ...>; parts are
//   <text data-part=role|story|job|model|time|state|more|head>; data-icon (role), data-state-icon (hourglass|check|x|square),
//   data-chip (filled|outlined). cutAgentRows(text) takes the status line's marked agent rows out of its stdout and leaves the rest.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { M, NOW, load, entry, ended, groups, wholePart, bare, width, painted, room, pagesOf } = require("../helpers/band-view");

const two = () => [entry({ id: "a1" }), entry({ id: "a2", role: "trickster:security-reviewer", job: "Review the diff", story: "#921", started: NOW - 3 * M })];
const drawn = async (list, view, now = NOW) => (await load("draw.mjs")).render(list, now, { surface: "desktop", width: 640, ...view });
const SEVEN = () => [ended("f", "trickster:ci-fixer", 5, "failed", M), ended("s", "trickster:ux-reviewer", 5, "stopped", M), entry({ id: "w", role: "trickster:tracker", status: "waiting" }),
  entry({ id: "r1", started: NOW - 30 * M }), entry({ id: "r2", role: "trickster:researcher", started: NOW - 20 * M }), entry({ id: "r3", role: "trickster:qa-runner", started: NOW - 10 * M }), ended("d", "trickster:docs-checker", 5, "completed", M)];

test("two agents start: two labels; Details opens two rows with working; one ends and turns to done, then goes", { timeout: 120000 }, async () => {
  const thin = await drawn(two(), {});
  assert.equal(thin.kind, "svg");
  assert.deepEqual(groups(thin.source, "data-agent").map((g) => g.id), ["a1", "a2"]);
  const [builder] = groups(thin.source, "data-agent");
  assert.deepEqual([builder.text("role"), builder.text("story"), builder.text("time")], ["Builder", "#920", "12 min"]);
  const open = await drawn(two(), { open: true });
  const rows = groups(open.source, "data-row");
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[0].text("job"), rows[0].text("model"), rows[0].text("state")], ["Build the band", "opus 5.5", "working"]);
  assert.match(wholePart(open.source, "head")[0], /2 agents/);
  const done = two().map((e) => (e.id === "a1" ? { ...e, status: "completed", ended: NOW } : e));
  const label = groups((await drawn(done, {})).source, "data-agent").find((g) => g.id === "a1");
  assert.deepEqual([label.state, label.text("state"), label.stateIcon], ["done", "done", "check"]);
  assert.deepEqual(groups((await drawn(done, {}, NOW + 3 * M + 1000)).source, "data-agent").map((g) => g.id), ["a2"]);
  assert.equal(await drawn(done.slice(0, 1), {}, NOW + 3 * M + 1000), null, "nothing runs: no band, no space");
});

test("a Details row says usually N min once two agents of the role ended, working before; at every width", { timeout: 120000 }, async () => {
  const history = [ended("h1", "trickster:builder", 10, "completed", 30 * M), ended("h2", "trickster:builder", 10, "completed", 40 * M)];
  for (const w of [320, 640]) {
    const rows = groups((await drawn([...history, entry({ id: "a1" }), entry({ id: "a2", role: "trickster:researcher" })], { open: true, width: w })).source, "data-row");
    assert.equal(rows.find((r) => r.id === "a1").text("state"), "usually 10 min", `width ${w}`);
    assert.equal(rows.find((r) => r.id === "a2").text("state"), "working", `width ${w}`);
  }
});

test("seven at once: at most two lines, +N more hides running and done first, Details without a place shows five rows on two pages", { timeout: 120000 }, async () => {
  const order = ["f", "s", "w", "r1", "r2", "r3", "d"];
  const thin = await drawn(SEVEN(), { width: 320 });
  const labels = groups(thin.source, "data-agent");
  assert.ok(labels.length >= 3 && labels.length < 7, `${labels.length} labels`);
  assert.deepEqual(labels.map((g) => g.id), order.slice(0, labels.length), "failed, stopped, waits first");
  assert.ok(labels.every((g) => ["0", "1"].includes(g.line)), "two lines at most");
  assert.equal(thin.more, 7 - labels.length);
  assert.deepEqual(wholePart(thin.source, "more"), [`+${thin.more} more`]);
  const open = await drawn(SEVEN(), { open: true });
  assert.deepEqual(groups(open.source, "data-row").map((g) => g.id), order.slice(0, 5));
  assert.deepEqual([open.more, open.pages, wholePart(open.source, "more")], [2, 2, []], "#955: +N more is the module's button, not a text of the picture");
  // #954: a band taller than its place takes the wheel from the chat: Details shows what fits, one row at least (#955; before: 5, 2, 1 rows)
  for (const [maxRows, shown] of [[40, 7], [14, 6], [3, 1]]) {
    const low = await drawn(SEVEN(), { open: true, maxRows });
    assert.deepEqual([groups(low.source, "data-row").length, low.more], [shown, 7 - shown], `${maxRows} rows of place`);
  }
});

test("failed and stopped have an own icon and word, the same for every role, a filled and an outlined chip; a waiting one shows its time alone, Details says waits", { timeout: 120000 }, async () => {
  for (const role of ["trickster:builder", "trickster:security-reviewer"]) {
    const list = [ended("f", role, 5, "failed", M), ended("s", role, 5, "stopped", M), entry({ id: "w", role, status: "waiting" })];
    const [f, s, w] = groups((await drawn(list, {})).source, "data-agent");
    assert.deepEqual([f.text("state"), f.stateIcon, f.chip], ["failed", "x", "filled"], role);
    assert.deepEqual([s.text("state"), s.stateIcon, s.chip], ["stopped", "square", "outlined"], role);
    assert.deepEqual([w.text("time"), w.text("state") ?? null, w.stateIcon ?? null], ["12 min", null, null], role);
    assert.doesNotMatch((await drawn(list, {})).source, />waits/, role);
    const alt = (await drawn(list, {})).alt;
    for (const word of ["failed", "stopped", "waits"]) assert.ok(alt.includes(word), `alt says ${word}`);
  }
  const rows = groups((await drawn([entry({ id: "w", status: "waiting" })], { open: true })).source, "data-row");
  assert.deepEqual([rows[0].text("state"), rows[0].stateIcon], ["waits for its own work", "hourglass"]);
});

test("a label shows the story, or the job cut at 20 characters; background commands are one label without a role", { timeout: 120000 }, async () => {
  const job = "Refactor the whole billing module today";
  const label = groups((await drawn([entry({ story: null, job })], {})).source, "data-agent")[0];
  assert.deepEqual([label.part("story").length, label.text("job").length <= 20, label.text("job").endsWith("…"), job.startsWith(label.text("job").slice(0, 10))], [0, true, true, true]);
  const task = (id, name) => entry({ id, role: undefined, job: name, story: null, backgroundTaskId: `b-${id}`, model: undefined });
  const three = groups((await drawn([task("t1", "npm run dev"), task("t2", "npm test"), task("t3", "git fetch")], {})).source, "data-agent");
  assert.equal(three.length, 1);
  assert.deepEqual([three[0].text("job"), three[0].part("role").length], ["3 background tasks", 0]);
  const one = groups((await drawn([task("t1", "npm run the very long dev server")], {})).source, "data-agent")[0];
  assert.ok(one.text("job").startsWith("npm run the") && one.text("job").length <= 20 && one.part("role").length === 0);
});

test("under 480 wide the time and state go under the title and the title is cut; wide they share the line", { timeout: 120000 }, async () => {
  const long = [entry({ story: null, job: "Write the failing tests of the agents band for every user" })];
  const at = async (w) => groups((await drawn(long, { open: true, width: w })).source, "data-row")[0];
  const [narrow, wide] = [await at(400), await at(700)];
  assert.ok(narrow.text("job").endsWith("…") && narrow.text("job").length < long[0].job.length);
  assert.equal(wide.text("job"), long[0].job);
  assert.ok(Number(narrow.part("time")[0].y) > Number(narrow.part("job")[0].y), "narrow: time under the title");
  assert.equal(wide.part("time")[0].y, wide.part("job")[0].y, "wide: one line");
});

test("hostile text in a job or role is shown as text: no markup, no control signs, in the picture and in the words for readers", { timeout: 120000 }, async () => {
  const evil = [entry({ id: "e1", story: null, job: '<img src=x onerror=alert(1)>\x1b[31m\x07"&', role: "lab:<b>x</b>" }), entry({ id: "e2", job: "</text><script>alert(1)</script>", model: '"><svg onload=1>' })];
  for (const view of [{}, { open: true }]) {
    const out = await drawn(evil, view);
    for (const text of [out.source, out.alt]) assert.doesNotMatch(text, /[\x00-\x08\x0b-\x1f\x7f-\x9f]/);
    assert.doesNotMatch(out.source, /<(img|script|b|svg onload)\b|<\/b>/);
    assert.ok(out.source.includes("&lt;"), "the text is there, escaped");
    assert.doesNotMatch(out.alt, /<[a-z/]/i);
  }
  const term = (await drawn(evil, { surface: "terminal", width: 100 })).lines.join("\n").replace(/\x1b\[(?:38;2;\d+;\d+;\d+|39)m/g, "");
  assert.doesNotMatch(term, /[\x00-\x08\x0b-\x1f\x7f-\x9f]/);
});

test("the terminal draws text: five rows at most then +N more, the mark of the state, only the marks coloured, the role colour on the dot", { timeout: 120000 }, async () => {
  const out = await drawn(SEVEN(), { surface: "terminal", width: 100 });
  assert.equal(out.kind, "text");
  const rows = out.lines.filter((l) => /^[●✓✗■…]/.test(bare(l).trim()));
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map((l) => bare(l).trim()[0]), ["✗", "■", "…", "●", "●"]);
  assert.ok(out.lines.some((l) => bare(l).includes("+2 more")));
  assert.match(bare(rows[0]), /Check fixer.*failed/);
  assert.match(bare(rows[1]), /UX reviewer.*stopped/);
  assert.match(bare(rows[2]), /waits for its own work/);
  for (const line of out.lines) assert.doesNotMatch(line.replace(/\x1b\[38;2;\d+;\d+;\d+m[●✓✗■…]\x1b\[39m/g, ""), /\x1b/, "only marks carry colour");
  const dot = painted(rows[3]).find((c) => c.ch === "●");
  assert.deepEqual(dot.rgb, [86, 156, 214]);
  const doneRow = (await drawn([ended("d", "trickster:docs-checker", 5, "completed", M)], { surface: "terminal", width: 100 })).lines[0];
  assert.match(bare(doneRow), /^\s*✓.*done/);
});

test("a narrow terminal keeps state and time on one line: the job is cut first, then usually goes", { timeout: 120000 }, async () => {
  const history = [ended("h1", "trickster:builder", 10, "completed", 30 * M), ended("h2", "trickster:builder", 10, "completed", 40 * M)];
  const list = [...history, entry({ story: null, job: "Write the failing tests of the agents band for every user" })];
  const wide = (await drawn(list, { surface: "terminal", width: 140 })).lines;
  assert.match(bare(wide[0]), /Write the failing tests of the agents band for every user.*12 min/);
  assert.match(bare(wide[0]), /usually 10 min/);
  const narrow = (await drawn(list, { surface: "terminal", width: 60 })).lines;
  assert.equal(narrow.length, 1, "no wrap");
  assert.ok(width(narrow[0]) <= 60, bare(narrow[0]));
  assert.match(bare(narrow[0]), /Write the.*…|…/);
  assert.match(bare(narrow[0]), /12 min/);
});

test("the surfaces of the app draw a picture with a text for readers; the terminal does not", { timeout: 120000 }, async () => {
  for (const surface of ["desktop", "vscode", "mobile"]) {
    const out = await drawn(two(), { surface });
    assert.equal(out.kind, "svg", surface);
    assert.ok(/^<svg\b/.test(out.source) && /Builder/.test(out.alt) && /#921/.test(out.alt), surface);
  }
  assert.equal((await drawn(two(), { surface: "terminal", width: 100 })).kind, "text");
});

test("an error in the band draws nothing and throws nothing", { timeout: 120000 }, async () => {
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
  const found = (process.env.PATH || "").split(path.delimiter).flatMap((d) => names.map((n) => path.join(d, n))).find((f) => fs.existsSync(f));
  if (!found) return t.skip("claude plugin test skipped: no claude command on this machine");
  const ran = spawnSync(found, ["plugin", "test", ROOT], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(ran.status, 0, `${ran.stdout}\n${ran.stderr}`);
});

// The sum the hook uses, checked alone; the wheel-tick test in hooks/band/band.test.tsx covers the hook.
test("scroll correction adds overflow until maxRows changes, then grows back; invalid reports change nothing", { timeout: 120000 }, async () => {
  const { scrollCorrection } = await load("draw.mjs");
  const first = scrollCorrection(undefined, 12, { contentRows: 14, bodyRows: 12 });
  const second = scrollCorrection(first, 12, { contentRows: 13, bodyRows: 11 });
  assert.deepEqual([first.over, second.over], [2, 4]);
  assert.equal(scrollCorrection(second, 14).over, 0);
  for (const report of [{}, { contentRows: 9, bodyRows: 12 }, { contentRows: NaN, bodyRows: 12 }]) assert.deepEqual(scrollCorrection(second, 12, report), second);
  const heights = await Promise.all([0, first.over, second.over].map((over) => drawn(SEVEN(), { open: true, maxRows: 12, over })));
  assert.ok(heights[0].height > heights[1].height && heights[1].height > heights[2].height);
  assert.ok((await drawn(SEVEN(), { open: true, maxRows: 14, over: scrollCorrection(second, 14).over })).height > heights[0].height);
});
