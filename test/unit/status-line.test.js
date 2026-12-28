// #785 status line with the running agents (docs/specs/status-line.md, Test plan: the layout's rules). Every run goes
// through the Contract, `trickster hook statusline`: Claude Code's JSON on stdin, lines on stdout.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, copyTree } = require("../helpers/project");

const T = { timeout: 120000 };
const MIN = 60000;
const SGR = /\x1b\[[0-9;]*m/g;

const env = (more) => {
  const out = { ...process.env, ...more };
  for (const key of ["COLUMNS", "CLAUDE_PROJECT_DIR", "TRICKSTER_HOOK_NOW"]) if (!(more && key in more)) delete out[key];
  return out;
};
const cli = (hook, cwd, input, more) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "hook", hook],
  { cwd, input, env: env(more), encoding: "utf8", windowsHide: true, timeout: 60000 });
const sent = (cwd, more = {}) => ({
  session_id: "s1", cwd, workspace: { current_dir: cwd }, model: { display_name: "Opus 9" },
  context_window: { used_percentage: 42 }, cost: { total_lines_added: 12, total_lines_removed: 3 }, ...more,
});

/** Runs the status line: exit 0 and a silent stderr are part of every case */
function line(cwd, { input = sent(cwd), columns } = {}) {
  const ran = cli("statusline", cwd, typeof input === "string" ? input : JSON.stringify(input), columns ? { COLUMNS: String(columns) } : undefined);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stderr, "");
  const raw = ran.stdout.replace(/\n$/, "").split("\n");
  return { out: ran.stdout, raw, text: raw.map((one) => one.replace(SGR, "")) };
}

const agent = (role, minutes = 4, more = {}) => ({ role, job: "no story here", agentId: "a1", since: new Date(Date.now() - minutes * MIN - 5000).toISOString(), ...more });
function listed(t, entries) {
  const p = project(t);
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  p.list = path.join(p.main, ".trickster", "agents-active.json");
  fs.writeFileSync(p.list, JSON.stringify(entries));
  return p;
}

/** The 24-bit colour in force at each visible character of a line: [{ ch, rgb }] */
function painted(raw) {
  const out = [];
  let rgb = null;
  for (const [part] of raw.matchAll(/\x1b\[[0-9;]*m|[\s\S]/g)) {
    if (part.length === 1) { out.push({ ch: part, rgb }); continue; }
    const codes = part.slice(2, -1);
    const colour = /(?:^|;)38;2;(\d+);(\d+);(\d+)/.exec(codes);
    if (colour) rgb = colour.slice(1).map(Number); else if (/^(0|39)?$/.test(codes)) rgb = null;
  }
  return out;
}
const textOf = (chars) => chars.map((one) => one.ch).join("");
/** The colour of a word's first letter */
const colourOf = (raw, word) => { const chars = painted(raw); return chars[word instanceof RegExp ? textOf(chars).search(word) : textOf(chars).indexOf(word)]?.rgb; };

test("the first line shows the repository folder, branch, context percent, lines added and removed, and model", T, (t) => {
  const p = project(t);
  fs.mkdirSync(path.join(p.main, "deep"));
  const { text } = line(path.join(p.main, "deep"));
  assert.equal(text.length, 1, text.join("\n"));
  for (const part of [/my project/, /\bmain\b/, /\b42%/, /\+12\b/, /[-−]3\b/, /Opus 9/]) assert.match(text[0], part);
  assert.doesNotMatch(text[0], /deep/);
});

test("the branch is the session folder's own", T, (t) => {
  const p = project(t);
  assert.match(line(p.wt).text[0], /feature\/x/);
});

test("the context bar is 10 cells, empty and full", T, (t) => {
  const p = project(t);
  const bar = (used) => line(p.main, { input: sent(p.main, { context_window: { used_percentage: used } }) }).text[0];
  const [none, all] = [bar(0), bar(100)];
  for (const one of [none, all]) assert.match(one, /([^\sA-Za-z0-9])\1{9}/);
  assert.notEqual(none.replace("0%", ""), all.replace("100%", ""));
});

test("a value Claude Code does not send is left out, and the context reads --%", T, (t) => {
  const p = project(t);
  const { text } = line(p.main, { input: { cwd: p.main, context_window: { used_percentage: null } } });
  assert.match(text[0], /my project/);
  assert.match(text[0], /--%/);
  assert.doesNotMatch(text[0], /undefined|null|NaN|\+\d/);
});

test("a listed agent shows its role name, the job's words with the number once after them, and the time", T, (t) => {
  const p = listed(t, [agent("builder", 4, { job: "#785 Status line" }), agent("researcher", 64)]);
  const { text } = line(p.main);
  assert.equal(text.length, 3, text.join("\n"));
  assert.match(text[1], /^Researcher +no story here +1 ?h ?04/);
  assert.doesNotMatch(text[1], /#/);
  assert.match(text[2], /^Builder +Status line #785 +4 ?m/);
  assert.equal(text[2].match(/#785/g).length, 1);
});

test("agents are listed oldest first", T, (t) => {
  const p = listed(t, [agent("builder", 2), agent("retro", 20), agent("docs-checker", 9)]);
  assert.deepEqual(line(p.main).text.slice(1).map((one) => /builder|retro|docs checker/i.exec(one)?.[0].toLowerCase()), ["retro", "docs checker", "builder"]);
});

test("an agent of the worktree session is read from the main checkout's list", T, (t) => {
  const p = listed(t, [agent("builder")]);
  assert.match(line(p.wt).text[1] || "", /^Builder /);
});

test("this session's agents and those with no session are shown, another session's and entries over 12 h are not", T, (t) => {
  const p = listed(t, [agent("builder", 4, { session_id: "s1" }), agent("retro", 4), agent("docs-checker", 4, { session_id: "s2" }), agent("researcher", 13 * 60)]);
  const shown = line(p.main).text.slice(1).join("\n");
  assert.match(shown, /Builder/);
  assert.match(shown, /Retro/);
  assert.doesNotMatch(shown, /docs checker|researcher/i);
});

test("the role name takes the role's colour, and grey for a role the table does not know", T, (t) => {
  const p = listed(t, [agent("builder", 9), agent("security-reviewer", 8), agent("general-purpose", 7)]);
  const { raw } = line(p.main);
  const [blue, red, grey] = [colourOf(raw[1], "Builder"), colourOf(raw[2], "Security reviewer"), colourOf(raw[3], "Helper")];
  assert.ok(blue && red && grey, "each role name has a 24-bit colour");
  assert.ok(blue[2] > blue[0], `builder is blue: ${blue}`);
  assert.ok(red[0] > red[2] && red[0] > red[1], `security-reviewer is red: ${red}`);
  assert.ok(Math.max(...grey) - Math.min(...grey) <= 30, `unknown role is grey: ${grey}`);
});

test("a role that is not a plain name never reaches a file path", T, (t) => {
  const p = listed(t, [agent("../agents/builder")]);
  const { raw, text } = line(p.main);
  assert.match(text[1] || "", /\.\.\/agents\/builder/);
  const dot = colourOf(raw[1], "../agents/builder");
  assert.ok(dot && Math.max(...dot) - Math.min(...dot) <= 30, `grey, not builder's blue: ${dot}`);
});

test("the age is orange from 30 minutes and red from 60", T, (t) => {
  const p = listed(t, [agent("builder", 60), agent("retro", 30), agent("docs-checker", 29)]);
  const { raw } = line(p.main);
  const [red, orange, fresh] = [colourOf(raw[1], /1 ?h ?00/), colourOf(raw[2], /30 ?m/), colourOf(raw[3], /29 ?m/)];
  assert.ok(orange && orange[0] > orange[1] && orange[1] > orange[2], `orange: ${orange}`);
  assert.ok(red && red[0] > red[1] && red[1] < orange[1], `red: ${red}`);
  assert.notDeepEqual(fresh, orange);
  assert.notDeepEqual(fresh, red);
});

test("one agent a row at any width, five rows, then +N more", T, (t) => {
  const p = listed(t, Array.from({ length: 12 }, (_, at) => agent("builder", 20 - at, { job: `#${at + 10} Job ${at + 10}` })));
  for (const columns of [undefined, 10, 60, 200]) {
    const rows = line(p.main, { columns }).text.slice(1);
    assert.equal(rows.length, 6, `${columns}: ${rows.join("\n")}`);
    assert.equal(rows.join(" ").match(/Job \d+/g).length, 5);
    assert.match(rows[5], /\+7 more/);
  }
});

test("a role name of trickster is never cut, another plugin's longer one is, and the titles start in one column", T, (t) => {
  const p = listed(t, [agent("security-reviewer", 9, { job: "First title" }), agent(`lab:a${"very-long-role-".repeat(4)}end`, 8, { job: "Second title" })]);
  const rows = line(p.main, { columns: 120 }).text.slice(1);
  assert.equal(rows.length, 2, rows.join("\n"));
  assert.match(rows[0], /^Security reviewer +First title/);
  assert.match(rows[1], /^Avery long.*(…|\.\.\.) +Second title/);
  assert.doesNotMatch(rows[1], / end/);
  assert.equal(rows[0].indexOf("First title"), rows[1].indexOf("Second title"));
});

test("control characters are removed from every shown text", T, (t) => {
  const evil = "\x1b]0;pwn\x07\x1b[2J\x1b[38;2;1;2;3m\r\n\x9b2J";
  const p = listed(t, [agent(`bad${evil}role`, 4, { job: `#7 ${evil}` })]);
  const { out, text } = line(p.main, { input: sent(p.main, { model: { display_name: `Op${evil}us` } }) });
  assert.equal(text.length, 2, JSON.stringify(out));
  assert.doesNotMatch(out.replace(SGR, ""), /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
  assert.equal(out.includes("\x1b[38;2;1;2;3m"), false);
  assert.match(text[1], /#7/);
});

test("an empty, missing or unreadable list gives only the first line", T, (t) => {
  const p = listed(t, []);
  const only = () => { const { text } = line(p.main); assert.equal(text.length, 1, text.join("\n")); assert.match(text[0], /Opus 9/); };
  only();
  fs.writeFileSync(p.list, "{ not json");
  only();
  fs.rmSync(p.list);
  only();
  fs.mkdirSync(p.list);
  only();
});

test("bad input never prints an error", T, (t) => {
  const p = project(t);
  for (const input of ["", "not json", "null", "[1]", JSON.stringify({ model: 5, cwd: 7, workspace: "x", cost: null })]) {
    assert.match(line(p.main, { input }).out, /--%/, `input ${JSON.stringify(input)}`);
  }
});

test("without a trickster config the first line still shows", T, (t) => {
  const p = project(t, { config: null });
  const { text } = line(p.main);
  assert.equal(text.length, 1);
  assert.match(text[0], /my project/);
  assert.match(text[0], /\b42%/);
});

test("the agents-status hook stores the session on the entry it lists, at a start and at a resume", T, (t) => {
  const p = project(t);
  const started = cli("agents-status", p.main, JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Agent", session_id: "s1", cwd: p.main, tool_input: { subagent_type: "researcher", description: "look it up" } }));
  assert.equal(started.status, 0, started.stderr);
  const resumed = cli("agents-status", p.main, JSON.stringify({ hook_event_name: "SubagentStart", agent_type: "retro", agent_id: "r-1", session_id: "s2", cwd: p.main }));
  assert.equal(resumed.status, 0, resumed.stderr);
  const entries = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "agents-active.json"), "utf8"));
  assert.deepEqual(entries.map((one) => [one.role, one.session_id]), [["researcher", "s1"], ["retro", "s2"]]);
});

test("a role table that cannot be loaded leaves the raw role name", T, (t) => {
  const p = listed(t, [agent("security-reviewer", 4, { job: "First title" })]);
  // a copy of the program whose role table does not load; the checkout stays as it is
  const copy = path.join(p.main, "..", "programme copié");
  for (const dir of ["bin", "scripts", "hooks", "agents"]) copyTree(path.join(ROOT, dir), path.join(copy, dir));
  fs.copyFileSync(path.join(ROOT, "package.json"), path.join(copy, "package.json"));
  fs.writeFileSync(path.join(copy, "hooks", "band", "rows.mjs"), "this does not load(");
  const ran = spawnSync(process.execPath, [path.join(copy, "bin", "trickster.js"), "hook", "statusline"],
    { cwd: p.main, input: JSON.stringify(sent(p.main)), env: env(), encoding: "utf8", windowsHide: true, timeout: 60000 });
  t.after(() => { try { fs.rmSync(copy, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout.replace(SGR, "").split("\n")[1], /^security-reviewer +First title +4 ?m/);
});
