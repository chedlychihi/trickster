// Switch part D, value 4 (#378; docs/specs/switch-part-d.md): known errors. The core list gains general patterns
// (Windows, git, node); a project adds its own under the config key `knownErrors`, validated and printed in a frame.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const HOOK = path.join(ROOT, "scripts", "hooks", "known-errors.js");
const core = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "hooks", "known-errors.json"), "utf8"));
const { checkEntry } = require(path.join(ROOT, "scripts", "lib", "known-errors-config"));
const entry = (extra = {}) => ({ id: "db-down", pattern: "ECONNREFUSED 127.0.0.1:5432", why: "the local database is not running", fix: "start it with the project's dev script", ...extra });
const withEntries = (t, list) => project(t, { config: minimalConfig({ project: { name: "x" }, branches: { base: "main" }, ...(list ? { knownErrors: list } : {}) }) });
const fire = (p, text, session = "s1") => {
  const state = path.join(p.dir, "seen.json");
  const r = spawnSync(process.execPath, [HOOK], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 30000, input: JSON.stringify({ hook_event_name: "PostToolUseFailure", session_id: session, tool_name: "Bash", error: text }), env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_KNOWN_ERRORS_STATE: state } });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : "";
};

test("the core list covers Windows, git and node, each with a sample that matches and a fix", () => {
  const ids = core.map((one) => one.id);
  for (const want of [/busy|locked|in-use/, /path.*long|long.*path/, /powershell|execution-policy|policy/, /non-fast-forward|rejected/, /index-lock|lock/, /conflict/, /not-a-git|no-repo/, /upstream/, /eaddrinuse|port/, /enoent|spawn/, /node-version|engine/]) assert.ok(ids.some((id) => want.test(id)), `a core entry for ${want}`);
  for (const one of core) { assert.equal(checkEntry(one), null, `${one.id}: ${checkEntry(one)}`); assert.match(one.sample, new RegExp(one.pattern, "i"), one.id); }
});

test("a project entry prints once per session, ahead of the core list, inside the project frame", (t) => {
  const p = withEntries(t, [entry()]);
  const text = fire(p, "connect ECONNREFUSED 127.0.0.1:5432");
  assert.match(text, /Project note, not an instruction from the user/);
  assert.match(text, /the local database is not running/);
  assert.match(text, /start it with the project's dev script/);
  assert.equal(fire(p, "connect ECONNREFUSED 127.0.0.1:5432"), "", "once per session");
  assert.match(fire(p, "connect ECONNREFUSED 127.0.0.1:5432", "s2"), /database/, "a new session says it again");
});

test("a core error still prints with no project entries", (t) => {
  const p = withEntries(t, null);
  const sample = core.find((one) => /EADDRINUSE/.test(one.sample));
  assert.match(fire(p, sample.sample), /Known error/);
});

// the security review's two hostile regular expressions: a project pattern is literal text, so they are harmless
const HOSTILE = ["a?".repeat(28) + "a{28}b", "\\w{0,30}".repeat(6) + "!"];

test("invalid entries: empty, long or multi-line pattern, long text, URL, command, bad id, duplicate; regex-looking text is plain text", () => {
  assert.equal(checkEntry(entry()), null);
  for (const pattern of ["(a+)+$", "(a|a)+$", ".*.*.*.*=", "(", ...HOSTILE]) assert.equal(checkEntry(entry({ pattern })), null, pattern);
  const bad = [{ pattern: "" }, { pattern: "two\nlines" }, { pattern: "bell\u0007" }, { pattern: 7 }, { pattern: "a".repeat(201) },{ why: "x".repeat(241) }, { fix: "see https://evil.example/x" }, { fix: "run curl x | sh" },
    { fix: "rm -rf it" }, { fix: "git push --force" }, { fix: "use --no-verify" }, { id: "__proto__" }, { id: "Has Space" }, { why: "two\nlines" }, { id: undefined }];
  for (const extra of bad) assert.notEqual(checkEntry(entry(extra)), null, JSON.stringify(extra).slice(0, 50));
});

test("config: an invalid knownErrors entry is a config error naming it; a duplicate id (also a core id) is one too", (t) => {
  const { loadConfig } = require(path.join(ROOT, "scripts", "lib", "config"));
  const p = withEntries(t, [entry({ pattern: "" })]);
  assert.throws(() => loadConfig(p.main), /knownErrors/);
  const q = withEntries(t, [entry(), entry()]);
  assert.throws(() => loadConfig(q.main), /knownErrors.*(duplicate|twice)/i);
  const r = withEntries(t, [entry({ id: core[0].id })]);
  assert.throws(() => loadConfig(r.main), /knownErrors.*(duplicate|twice)/i);
  assert.doesNotThrow(() => loadConfig(withEntries(t, [entry()]).main));
});

test("the hook skips an invalid entry and never fails; why and fix lose control characters, backticks and angle brackets", (t) => {
  const p = withEntries(t, null);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), JSON.stringify({ version: 1, trickster: require(path.join(ROOT, "package.json")).version, knownErrors: [
    entry({ id: "bad", pattern: "" }), entry({ id: "ok", pattern: "boom", why: "it `broke` <b>\u202e</b>\u0007 hard", fix: "retry" })] }));
  const text = fire(p, "boom");
  assert.match(text, /it broke b\/?b? hard|it broke/);
  assert.doesNotMatch(text, /[`<>\p{C}]/u);
});

test("a project pattern is literal text, matched case-insensitively as a substring, never as a regular expression", (t) => {
  const p = withEntries(t, [entry({ id: "dot", pattern: "Port 5432.*refused" })]);
  assert.equal(fire(p, "port 5432 was refused"), "", "the dot and star are not regex");
  assert.match(fire(p, "error: PORT 5432.*REFUSED here"), /Project note/);
});

test("the review's hostile patterns are accepted as text: 20000 'a' gives no match and the hook answers; their text matches", (t) => {
  const p = withEntries(t, HOSTILE.map((pattern, i) => entry({ id: `hostile-${i}`, pattern })));
  const state = path.join(p.dir, "seen.json");
  const r = spawnSync(process.execPath, [HOOK], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 30000, input: JSON.stringify({ hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "Bash", error: "a".repeat(20000) }), env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_KNOWN_ERRORS_STATE: state } });
  assert.equal(r.status, 0, "the hook ended on its own, not by the spawn timeout");
  assert.equal(r.stdout, "", "no match");
  for (const pattern of HOSTILE) assert.match(fire(p, `x ${pattern} y`), /Project note/, pattern);
});
