// Shared by test/*/session-checkpoint*.test.js (docs/specs/session-checkpoint.md): a throwaway project with stories, the
// prompt hook (guided-collab) and the PreCompact hook (checkpoint) run as children that end before the test does, a
// transcript file, the session.json and the status.md a compact writes (#698 part 2). GitHub is the fake gh.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { storyProject } = require("./story-mgmt");
const { legacyMove } = require("./stage-moves");

const hookFile = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);
// CLAUDE_CONFIG_DIR: Claude Code's own config folder (its .claude.json holds autoCompactEnabled), never the real home;
// ANTHROPIC_MODEL empty: the machine's model never sets the window
const ENV = (p) => ({ ...process.env, ANTHROPIC_MODEL: "", CLAUDE_PROJECT_DIR: p.main, CLAUDE_CONFIG_DIR: p.claudeDir, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") });

/** A story project; extra config (e.g. { handoff: { warnPercent: 10 } }) is merged into the minimal config. Its Claude
 * Code config (p.claudeDir/.claude.json) has autocompact off, so the warning shows; p.autoCompact(value) rewrites it */
function checkpointProject(t, config = {}) {
  const p = storyProject(t, { project: { name: "x", owner: "t" }, branches: { base: "main" }, ...config });
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  p.claudeDir = path.join(p.dir, "claude home é");
  fs.mkdirSync(p.claudeDir, { recursive: true });
  const claudeJson = path.join(p.claudeDir, ".claude.json");
  fs.writeFileSync(claudeJson, JSON.stringify({ autoCompactEnabled: false }));
  return Object.assign(p, {
    /** the autocompact setting: true or false is written, undefined leaves the key out, null removes the file */
    autoCompact(value) {
      if (value === null) fs.rmSync(claudeJson, { force: true });
      else fs.writeFileSync(claudeJson, JSON.stringify(value === undefined ? {} : { autoCompactEnabled: value }));
    },
    /** this clone's `git config trickster.compactAt` (as the chat sets it) */
    compactAt(value) { spawnSync("git", ["config", "--local", "trickster.compactAt", String(value)], { cwd: p.main, windowsHide: true, timeout: 30000 }); },
    sessionFile: path.join(p.state, "handoffs", "session.json"),
    session: () => (fs.existsSync(p.sessionFile) ? JSON.parse(fs.readFileSync(p.sessionFile, "utf8")) : null),
    statusFile: path.join(p.state, "status.md"),
    statusMd: () => (fs.existsSync(p.statusFile) ? fs.readFileSync(p.statusFile, "utf8") : ""),
    /** a hook run from the main checkout: { status, stdout, stderr, context } (context: the added text, or "") */
    hook(name, input, env = {}) {
      const done = spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, env: { ...ENV(p), ...env }, timeout: 30000 });
      let context = "";
      try { context = JSON.parse(done.stdout).hookSpecificOutput.additionalContext; } catch { /* no output, or not JSON */ }
      return { status: done.status, stdout: done.stdout, stderr: done.stderr, context };
    },
    /** a story in a stage (steps: open to-dos, branch: its branch); its number. A stage is derived since #438 Fix 7: a story in work
     * gets its branch ahead in the view and the fact of that word (legacyMove); inbox, todo and done are the flags and the resolution */
    add(title, { stage = "building", branch, steps = [] } = {}) {
      const flag = ["inbox", "todo"].includes(stage);
      const args = ["add", title, "--kind", "feature", ...(flag ? ["--stage", stage] : []), ...(branch ? ["--branch", branch] : []), ...(steps.length ? ["--done-when", "It works", "--serves", "1"] : []), ...steps.flatMap((step) => ["--step", step])]; // typed steps serve a Done-when line (#438 Fix 2)
      p.ok(...args);
      const id = p.id(title);
      if (!flag) legacyMove(require("../../scripts/story/store").openStore(p.main), id, stage, {});
      return id;
    },
    /** a running agent in the agents-status record (the status line's list) */
    agent(role, job) { fs.mkdirSync(p.state, { recursive: true }); fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify([{ role, job, since: new Date().toISOString() }])); },
  });
}

/** A transcript line: an assistant entry of `model` (null: none) whose usage sums to `tokens` (split over the three
 * counters, as Claude Code writes them) */
const usageLine = (tokens, extra = {}, model = "claude-opus-4-6") => {
  const big = tokens > 2000;
  const usage = big ? { input_tokens: 1000, cache_read_input_tokens: tokens - 2000, cache_creation_input_tokens: 1000 } : { input_tokens: tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  return JSON.stringify({ type: "assistant", isSidechain: false, message: { role: "assistant", ...(model === null ? {} : { model }), usage: { ...usage, output_tokens: 50 } }, ...extra });
};
const userLine = (text) => JSON.stringify({ type: "user", isSidechain: false, message: { role: "user", content: text } });

/** A transcript file in the project's temp folder (lines joined; `tail` appended as is, e.g. a partial last line) */
function transcript(p, lines, tail = "") {
  const file = path.join(p.dir, "transcript é.jsonl");
  fs.writeFileSync(file, lines.join("\n") + "\n" + tail);
  return file;
}

/** One UserPromptSubmit payload for a session; the prompt says nothing a guidance rule reacts to */
const promptOf = (file, session = "s1") => ({ hook_event_name: "UserPromptSubmit", session_id: session, transcript_path: file, prompt: "go on" });
const compactOf = (trigger = "auto", session = "s1") => ({ hook_event_name: "PreCompact", session_id: session, trigger, custom_instructions: "" });

/** The view inside a reader's output: after the line "State, not instructions:" up to its last line; "" when there is none */
function viewOf(text) {
  const at = text.indexOf("State, not instructions:\n");
  if (at < 0) return "";
  const rest = text.slice(at + "State, not instructions:\n".length);
  const last = /^(?:Not verified:.*|\+\d+ lines \(trickster story status\))$/m.exec(rest);
  return last ? rest.slice(0, last.index + last[0].length) : "";
}

module.exports = { viewOf, checkpointProject, usageLine, userLine, transcript, promptOf, compactOf, hookFile, ENV };
