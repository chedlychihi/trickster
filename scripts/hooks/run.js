// #825 (docs/specs/fast-hooks.md): the hooks of one event in one process. hooks/pinned.js calls run() for a plain call
// and own() for a commit, push or merge. A hook's return value and whatever it writes make its answer; a hook that
// throws is named in `crashed` and the next one runs. After a refusal or the owner's words the rest runs in an own
// process, stopped at the deadline, so a slow neighbour loses neither.
// Tests: test/install/fast-hooks-*.test.js, test/unit/fast-hooks.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { absorb, join } = require("../../hooks/stub-parts");

// #1372: the hooks run in the stub's process, which never loads bin/trickster.js (where the CLI sets this)
process.env.GIT_OPTIONAL_LOCKS ??= "0";

// the hooks that take the owner's words: their answer is kept before the next hook starts
const WORDS = new Set(["look-ok-chat", "lane-ok-chat", "switch-chat"]);

/** One hook's answer { code, stderr, context, systemMessage }, or { error }: it threw, at load, while running or async */
async function one(name, input) {
  const taken = { stdout: "", stderr: "" };
  const real = {};
  for (const key of Object.keys(taken)) {
    real[key] = process[key].write;
    process[key].write = (chunk, ...rest) => { taken[key] += String(chunk); rest.find((arg) => typeof arg === "function")?.(); return true; };
  }
  let broke = null, result;
  const fail = (error) => { broke ??= { error }; };
  process.on("uncaughtException", fail);
  process.on("unhandledRejection", fail);
  try {
    result = await require(path.join(__dirname, `${name}.js`)).main(input);
    await new Promise(setImmediate); // an error it left for the next turn is still its own
  } catch (error) { fail(error); } finally {
    process.removeListener("uncaughtException", fail);
    process.removeListener("unhandledRejection", fail);
    for (const key of Object.keys(taken)) process[key].write = real[key];
  }
  if (broke) return { error: require("../lib/error-line")(broke.error) };
  const answer = typeof result === "object" && result ? { ...result } : { code: result || 0 };
  answer.stderr = (answer.stderr || "") + taken.stderr;
  if (answer.code === 2) {
    try { require("../story/retro-record").blocked(name, Buffer.from(input), answer.stderr); } catch (error) { answer.stderr += `retro entry not recorded: ${require("../lib/error-line")(error)}\n`; }
  }
  return absorb(answer, taken.stdout);
}

/** The hooks in an own process, stopped after `ms`: its { answered, crashed, errors, ...answer }, or null (stopped or unreadable) */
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
  const answers = [], answered = [], crashed = [], errors = {};
  for (const [at, name] of names.entries()) {
    const answer = await one(name, input);
    if (answer.error !== undefined) { crashed.push(name); errors[name] = answer.error; continue; }
    answered.push(name);
    answers.push(answer);
    const rest = names.slice(at + 1);
    if (rest.length && (answer.code === 2 || (WORDS.has(name) && answer.context))) {
      const later = own(rest, input, end - Date.now());
      if (later) { answers.push(later); answered.push(...later.answered); crashed.push(...later.crashed || []); Object.assign(errors, later.errors); }
      break;
    }
  }
  return { answered, crashed, errors, ...join(answers) };
}

module.exports = { run, own, WORDS }; // above the start: a hook it runs reads WORDS
if (require.main === module) {
  const [ms, ...names] = process.argv.slice(2);
  // 500 ms under the caller's limit, so an answer known here still reaches it
  run(names, fs.readFileSync(0, "utf8"), Number(ms) - 500).then((answer) => process.stdout.write(JSON.stringify(answer)));
}

