// Shared by test/session-checkpoint*.test.js (docs/specs/session-checkpoint.md): a throwaway project with stories, the
// prompt hook (guided-collab) and the PreCompact hook (checkpoint) run as children that end before the test does, a
// transcript file, and the session.json the checkpoint lands in. GitHub is the fake gh.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { storyProject } = require("./story-mgmt");

const hookFile = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);
const ENV = (p) => ({ ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") });

/** A story project; extra config (e.g. { handoff: { warnTokens: 1000 } }) is merged into the minimal config */
function checkpointProject(t, config = {}) {
  const p = storyProject(t, { project: { name: "x", owner: "t" }, branches: { base: "main" }, ...config });
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  return Object.assign(p, {
    sessionFile: path.join(p.state, "handoffs", "session.json"),
    session: () => (fs.existsSync(p.sessionFile) ? JSON.parse(fs.readFileSync(p.sessionFile, "utf8")) : null),
    /** a hook run from the main checkout: { status, stdout, stderr, context } (context: the added text, or "") */
    hook(name, input, env = {}) {
      const done = spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, env: { ...ENV(p), ...env }, timeout: 30000 });
      let context = "";
      try { context = JSON.parse(done.stdout).hookSpecificOutput.additionalContext; } catch { /* no output, or not JSON */ }
      return { status: done.status, stdout: done.stdout, stderr: done.stderr, context };
    },
    /** a story added in a stage (steps: open to-dos, branch: its branch); its number */
    add(title, { stage = "building", branch, steps = [] } = {}) {
      const args = ["add", title, "--kind", "feature", "--stage", stage, ...(branch ? ["--branch", branch] : []), ...steps.flatMap((step) => ["--step", step])];
      return p.ok(...args) && p.id(title);
    },
    /** a running agent in the agents-status record (the status line's list) */
    agent(role, job) { fs.mkdirSync(p.state, { recursive: true }); fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify([{ role, job, since: new Date().toISOString() }])); },
  });
}

/** A transcript line: an assistant entry whose usage sums to `tokens` (split over the three counters, as Claude Code writes them) */
const usageLine = (tokens, extra = {}) => {
  const big = tokens > 2000;
  const usage = big ? { input_tokens: 1000, cache_read_input_tokens: tokens - 2000, cache_creation_input_tokens: 1000 } : { input_tokens: tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  return JSON.stringify({ type: "assistant", isSidechain: false, message: { role: "assistant", usage: { ...usage, output_tokens: 50 } }, ...extra });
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

module.exports = { checkpointProject, usageLine, userLine, transcript, promptOf, compactOf, hookFile, ENV };
