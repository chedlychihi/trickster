// #825 (docs/specs/fast-hooks.md): the hooks of one event in one process. hooks/pinned.js calls run() for a plain call
// and own() for a commit, push or merge. A hook's return value and whatever it writes make its answer; a hook that
// throws is named in `crashed` and the next one runs. After a refusal or the owner's words the rest runs in an own
// process, stopped at the deadline, so a slow neighbour loses neither. The plugin's stub also takes from here what an
// older copy lacks (older, diskPaths): built-ins only. Tests: test/install/fast-hooks-*.test.js, test/unit/fast-hooks.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFile, spawnSync } = require("node:child_process");

// the hooks that take the owner's words: their answer is kept before the next hook starts
const WORDS = new Set(["look-ok-chat", "lane-ok-chat", "switch-chat"]);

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

/** A hook's stdout taken into its answer: the two JSON fields; any other text is context */
function absorb(answer, stdout) {
  const text = String(stdout || "").trim();
  if (!text) return answer;
  let out;
  try { out = JSON.parse(text); } catch { out = undefined; }
  const add = (key, value) => { if (value) answer[key] = [answer[key], value].filter(Boolean).join("\n"); };
  if (out && typeof out === "object") { add("context", out.hookSpecificOutput?.additionalContext); add("systemMessage", out.systemMessage); }
  else add("context", text);
  return answer;
}

/** The answers of one event as one: any refusal refuses, its texts first; contexts and messages one per line, in order */
function join(list) {
  const lines = (key) => list.map((one) => one[key]).filter(Boolean).join("\n");
  const refusals = list.filter((one) => one.code === 2);
  return { code: refusals.length ? 2 : 0, stderr: [...refusals, ...list.filter((one) => one.code !== 2)].map((one) => one.stderr || "").join(""), context: lines("context"), systemMessage: lines("systemMessage") };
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

/** One hook's answer { code, stderr, context, systemMessage }, or null: it threw, at load, while running or async */
async function one(name, input) {
  const taken = { stdout: "", stderr: "" };
  const real = {};
  for (const key of Object.keys(taken)) {
    real[key] = process[key].write;
    process[key].write = (chunk, ...rest) => { taken[key] += String(chunk); rest.find((arg) => typeof arg === "function")?.(); return true; };
  }
  let broke = false, result;
  const fail = () => { broke = true; };
  process.on("uncaughtException", fail);
  process.on("unhandledRejection", fail);
  try {
    result = await require(path.join(__dirname, `${name}.js`)).main(input);
    await new Promise(setImmediate); // an error it left for the next turn is still its own
  } catch { broke = true; } finally {
    process.removeListener("uncaughtException", fail);
    process.removeListener("unhandledRejection", fail);
    for (const key of Object.keys(taken)) process[key].write = real[key];
  }
  if (broke) return null;
  const answer = typeof result === "object" && result ? { ...result } : { code: result || 0 };
  answer.stderr = (answer.stderr || "") + taken.stderr;
  if (answer.code === 2) {
    try { require("../story/retro-record").blocked(name, Buffer.from(input), answer.stderr); } catch (error) { answer.stderr += `retro entry not recorded: ${String(error.message).split("\n")[0]}\n`; }
  }
  return absorb(answer, taken.stdout);
}

/** The hooks in an own process, stopped after `ms`: its { answered, crashed, ...answer }, or null (stopped or unreadable) */
function own(names, input, ms) {
  const ran = spawnSync(process.execPath, [__filename, String(Math.floor(ms)), ...names], { input, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 24, timeout: Math.max(1, Math.floor(ms)), killSignal: "SIGKILL" });
  if (ran.error?.code === "ETIMEDOUT") return { answered: [], crashed: [], cause: `timed out (limit ${Math.floor(ms)} ms)` };
  if (ran.error || ran.status !== 0) return null;
  try {
    const out = JSON.parse(ran.stdout);
    return Array.isArray(out?.answered) ? out : null;
  } catch { return null; }
}

/** The hooks in order, as one answer (join) plus the names that answered and those that threw */
async function run(names, input, ms) {
  process.env.TRICKSTER_CAUSE_FD = "run"; // lib/causes: a refusal's cause line follows it on stderr
  const end = Date.now() + ms;
  const answers = [], answered = [], crashed = [];
  for (const [at, name] of names.entries()) {
    const answer = await one(name, input);
    if (!answer) { crashed.push(name); continue; }
    answered.push(name);
    answers.push(answer);
    const rest = names.slice(at + 1);
    if (rest.length && (answer.code === 2 || (WORDS.has(name) && answer.context))) {
      const later = own(rest, input, end - Date.now());
      if (later) { answers.push(later); answered.push(...later.answered); crashed.push(...later.crashed || []); }
      break;
    }
  }
  return { answered, crashed, ...join(answers) };
}

if (require.main === module) {
  const [ms, ...names] = process.argv.slice(2);
  // 500 ms under the caller's limit, so an answer known here still reaches it
  run(names, fs.readFileSync(0, "utf8"), Number(ms) - 500).then((answer) => process.stdout.write(JSON.stringify(answer)));
}

module.exports = { run, own, older, hasMain, diskPaths };
