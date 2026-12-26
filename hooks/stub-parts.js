// #825 (docs/specs/fast-hooks.md): what the plugin's stub (pinned.js) needs and no copy may hold: the git folder read
// from disk, the join of several answers, and an older copy's hooks started one by one. A leaf: built-ins only, so the
// libraries that use it make no cycle. The git hooks' lone copy of pinned.js never loads it.
// Tests: test/install/fast-hooks-versions.test.js, test/unit/fast-hooks.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");

// with one of these set, git answers
const GIT_ENV = ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"];

/** #825: the checkout's top and git's common dir read from disk, without starting git; null: odd or none, ask git */
function diskPaths(folder, env = process.env) {
  if (GIT_ENV.some((key) => env[key] !== undefined)) return null;
  try {
    for (let dir = fs.realpathSync.native(folder); ; dir = path.dirname(dir)) {
      if (path.basename(dir).toLowerCase() === ".git") return null;
      const dot = path.join(dir, ".git"), stat = fs.statSync(dot, { throwIfNoEntry: false });
      if (stat) {
        const git = stat.isDirectory() ? dot : path.resolve(dir, /^gitdir: (.+)/.exec(fs.readFileSync(dot, "utf8"))[1].trim());
        const link = path.join(git, "commondir");
        const common = fs.existsSync(link) ? path.resolve(git, fs.readFileSync(link, "utf8").trim()) : git;
        return fs.existsSync(path.join(git, "HEAD")) && fs.existsSync(path.join(common, "objects")) ? { top: dir, common } : null;
      }
      if (fs.existsSync(path.join(dir, "HEAD")) || path.dirname(dir) === dir) return null; // a bare repository, or none
    }
  } catch { return null; }
}

/** A hook's stdout taken into its answer: the two JSON fields and an ask with its new input (#1317, never an allow); any other text is context */
function absorb(answer, stdout) {
  const text = String(stdout || "").trim();
  if (!text) return answer;
  let out;
  try { out = JSON.parse(text); } catch { out = undefined; }
  const add = (key, value) => { if (value) answer[key] = [answer[key], value].filter(Boolean).join("\n"); };
  if (out && typeof out === "object") { add("context", out.hookSpecificOutput?.additionalContext); add("systemMessage", out.systemMessage); }
  else add("context", text);
  const said = out?.hookSpecificOutput;
  if (said?.permissionDecision === "ask") answer.ask = { permissionDecision: "ask", updatedInput: said.updatedInput };
  if (out?.decision === "block") { answer.decision = "block"; add("reason", out.reason); } // a Stop hook's block reaches the model
  return answer;
}

/** The answers of one event as one: any refusal refuses, its texts first; contexts and messages one per line, in order */
function join(list) {
  const lines = (key) => list.map((one) => one[key]).filter(Boolean).join("\n");
  const refusals = list.filter((one) => one.code === 2);
  const ask = list.find((one) => one.ask)?.ask;
  return { code: refusals.length ? 2 : 0, stderr: [...refusals, ...list.filter((one) => one.code !== 2)].map((one) => one.stderr || "").join(""), context: lines("context"), systemMessage: lines("systemMessage"), ...(ask && { ask }), ...(list.some((one) => one.decision) ? { decision: "block", reason: lines("reason") } : {}) };
}

/** false for a hook that is a program only (one hooks.json never names, or an older copy's); told from the source, since
 * requiring such a script would run it */
function hasMain(dir, name) {
  try { return /module\.exports = \{[^}]*\bmain\b/.test(fs.readFileSync(path.join(dir, "scripts", "hooks", `${name}.js`), "utf8")); } catch { return false; }
}

/** Each hook as before, its own program, side by side (an older copy, or a lone program): one hook's output goes through as it is */
async function older(dir, names, input, env, budget, safety) {
  const ran = await Promise.all(names.map((name) => new Promise((resolve) => {
    const child = execFile(process.execPath, [path.join(dir, "bin", "trickster.js"), "hook", name], { encoding: "utf8", maxBuffer: 1 << 24, env, windowsHide: true, timeout: budget, killSignal: "SIGKILL" }, (error, stdout, stderr) => resolve({ name, error, stdout, stderr }));
    child.stdin.on("error", () => {}); // a child that never reads: its exit says the rest
    child.stdin.end(input);
  })));
  const answers = [], lost = [];
  for (const { name, error, stdout, stderr } of ran) {
    const status = error ? error.code : 0;
    if (status === 0 || status === 2) { answers.push(names.length === 1 ? { code: status, stderr, raw: stdout } : absorb({ code: status, stderr }, stdout)); continue; }
    if (/^trickster hook: no hook /.test(stderr) && !safety.has(name)) continue;
    const cause = error.killed || status === 124 ? `timed out (limit ${budget} ms)` : typeof status === "string" ? `did not run (${error.message})` : error.signal ? `was stopped by ${error.signal}` : `exited with ${status}`;
    lost.push({ name, cause, said: String(stderr || "").trim().split(/\r?\n/).filter(Boolean).pop() });
  }
  return { answer: names.length === 1 ? answers[0] || {} : join(answers), lost, asToday: true };
}

/** #1204: after safety hook `hook` crashed or was lost, refuses a subagent's shell call or write (writes the line, true). Only
 * in a trickster project (a plain file check, no git start); asked only then, never on a healthy call */
function stopsAgent(hook, input, cause, folder = process.env.CLAUDE_PROJECT_DIR || process.cwd()) {
  let call;
  try { call = JSON.parse(input); } catch { return false; }
  if (call?.hook_event_name !== "PreToolUse" || !call.agent_id || !/^(?:Bash|PowerShell|Monitor|Write|Edit)$/.test(call.tool_name)) return false;
  for (let dir = path.resolve(folder); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "trickster.config.json"))) return process.stderr.write(`Blocked: the ${hook} check crashed: ${cause}. Report this line in your hand-off.\n`), true;
    if (dir === path.dirname(dir)) return false;
  }
}

module.exports = { diskPaths, absorb, join, hasMain, older, stopsAgent };
