// The known-error hook (scripts/hooks/known-errors.js, list known-errors.json): a failed command whose output matches an
// entry adds its why and fix as context, once per session.
//   PostToolUse:        { hook_event_name: "PostToolUse", session_id, tool_name: "Bash", tool_response: { stdout, stderr } }
//   PostToolUseFailure: { hook_event_name: "PostToolUseFailure", session_id, tool_name: "Bash", error: "<text>" }
// match(payload, entries, seen) -> { id, context } | null (pure; only the first 20000 chars of output are matched).
// Spawned: stdout empty or { hookSpecificOutput: { hookEventName, additionalContext } }; always exit 0. Env overrides
// (tests): TRICKSTER_KNOWN_ERRORS_FILE (the list), TRICKSTER_KNOWN_ERRORS_STATE (the state file, keyed by session_id).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { match } = require("../../scripts/hooks/known-errors.js");

const ROOT = path.join(__dirname, "..", "..");
const HOOK = path.join(ROOT, "scripts", "hooks", "known-errors.js");
const LIST = path.join(ROOT, "scripts", "hooks", "known-errors.json");
const entries = JSON.parse(fs.readFileSync(LIST, "utf8"));
const post = (text) => ({ hook_event_name: "PostToolUse", session_id: "s1", tool_name: "Bash", tool_response: { stdout: "", stderr: text } });
const postOut = (text) => ({ hook_event_name: "PostToolUse", session_id: "s1", tool_name: "Bash", tool_response: { stdout: text, stderr: "" } });
const failure = (text) => ({ hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "Bash", error: text });
const tmp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "known-errors-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const spawnHook = (payload, env = {}) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(payload), encoding: "utf8", env: { ...process.env, ...env } });

test("every entry has an id, pattern, why, fix and sample; the generic ones are there", () => {
  assert.ok(entries.length >= 2);
  for (const e of entries) for (const k of ["id", "pattern", "why", "fix", "sample"]) assert.ok(e[k], `${e.pattern} lacks ${k}`);
  const fixes = entries.map((e) => e.fix).join("\n");
  for (const f of [/npm install/, /npm\.cmd/]) assert.match(fixes, f);
});

test("each entry's sample maps to its own fix, in both payload shapes", () => {
  for (const e of entries) {
    for (const payload of [post(e.sample), postOut(e.sample), failure(e.sample)]) {
      const hit = match(payload, entries, new Set());
      assert.ok(hit, `no match: ${e.pattern}`);
      assert.ok(hit.context.includes(e.fix), `fix missing for ${e.pattern}`);
    }
  }
});

test("an unknown error adds nothing", () => {
  assert.equal(match(post("something nobody has seen: kaboom 42"), entries, new Set()), null);
  assert.equal(match({}, entries, new Set()), null);
});

test("the same entry twice in a session is added once", () => {
  const first = match(failure(entries[0].sample), entries, new Set());
  assert.ok(first);
  assert.equal(match(failure(entries[0].sample), entries, new Set([first.id])), null);
});

test("the once-per-session record is keyed on the entry's id (its pattern when it has none)", () => {
  assert.equal(match(failure(entries[0].sample), entries, new Set()).id, entries[0].id);
  const noId = [{ pattern: "kaboom \\d+", why: "w", fix: "f" }];
  assert.equal(match(failure("kaboom 42"), noId, new Set()).id, "kaboom \\d+");
  const shared = [{ id: "one", pattern: "kaboom", why: "w1", fix: "f1" }, { id: "two", pattern: "kaboom", why: "w2", fix: "f2" }];
  assert.equal(match(failure("kaboom"), shared, new Set(["one"])).id, "two", "two entries with one pattern stay apart");
});

test("output past 20 kB is cut before matching", () => {
  const e = entries[0];
  assert.ok(match(failure(`${e.sample}\n${"x".repeat(30000)}`), entries, new Set()), "inside the first 20 kB");
  assert.equal(match(failure(`${"x".repeat(25000)}\n${e.sample}`), entries, new Set()), null, "beyond 20 kB");
});

test("spawned: a known error gives valid JSON context once per session, exit 0", (t) => {
  const env = { TRICKSTER_KNOWN_ERRORS_STATE: path.join(tmp(t), "state.json") };
  const e = entries[0];
  const first = spawnHook(failure(e.sample), env);
  assert.equal(first.status, 0);
  const out = JSON.parse(first.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, "PostToolUseFailure");
  assert.ok(out.hookSpecificOutput.additionalContext.includes(e.fix));
  const second = spawnHook(failure(e.sample), env);
  assert.equal(second.status, 0);
  assert.equal(second.stdout.trim(), "");
});

test("spawned: unknown error, garbage input, broken or missing list: exit 0 and nothing", (t) => {
  const dir = tmp(t);
  const state = { TRICKSTER_KNOWN_ERRORS_STATE: path.join(dir, "state.json") };
  assert.equal(spawnHook(post("nothing known here"), state).stdout.trim(), "");
  const garbage = spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8", env: { ...process.env, ...state } });
  assert.equal(garbage.status, 0);
  const broken = path.join(dir, "broken.json");
  fs.writeFileSync(broken, "{ not json");
  for (const file of [broken, path.join(dir, "missing.json")]) {
    const run = spawnHook(failure(entries[0].sample), { ...state, TRICKSTER_KNOWN_ERRORS_FILE: file });
    assert.equal(run.status, 0);
    assert.equal(run.stdout.trim(), "");
  }
});
