// What the cost tests share (docs/specs/lowest-cost.md): made-up session records in a temporary Claude home (never the
// real one), rows of the run log written and read, and the CLI. Every number is three digits so it shows as it is.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { folderName } = require("../../scripts/lib/transcript");

const CLI = path.join(ROOT, "bin", "trickster.js");
const MIN = 60000;

/** A private Claude home; process.env points at it too, so no child reads the real records */
function claudeHome(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "claude cfg é "));
  t.after(() => { try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  fs.mkdirSync(path.join(home, "projects"));
  process.env.CLAUDE_CONFIG_DIR = home;
  return home;
}

/**
 * The session record of `dir`. Created empty first: stamps are seconds after its creation, so they count; a negative
 * second is an answer copied in from an earlier session.
 */
function session(home, dir, name = "one") {
  const folder = path.join(home, "projects", folderName(fs.realpathSync.native(dir)));
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `session-${name}.jsonl`);
  fs.writeFileSync(file, "");
  const born = Math.ceil(fs.statSync(file).birthtimeMs || Date.now());
  const line = (type, second, message) => JSON.stringify({ type, sessionId: `session-${name}`, timestamp: new Date(born + second * 1000).toISOString(), message });
  const add = (text) => fs.appendFileSync(file, text);
  /** one answer: message id, tokens, and the command its Bash call runs */
  const answerLine = (second, id, { output = 0, cacheRead = 0 }, command) => line("assistant", second, { id: `${name}-${id}`, role: "assistant",
    content: [command ? { type: "tool_use", id: `tool-${id}`, name: "Bash", input: { command } } : { type: "text", text: "done" }],
    usage: { input_tokens: 0, output_tokens: output, cache_read_input_tokens: cacheRead, cache_creation_input_tokens: 0 } });
  return { file, add, answerLine,
    user: (second) => add(`${line("user", second, { role: "user", content: "go on" })}\n`),
    answer: (second, id, tokens, command) => add(`${answerLine(second, id, tokens, command)}\n`) };
}

const rowsFile = (state) => path.join(state, "runs.jsonl");
const rows = (state) => (fs.existsSync(rowsFile(state)) ? fs.readFileSync(rowsFile(state), "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
const addRows = (state, ...more) => { fs.mkdirSync(state, { recursive: true }); fs.appendFileSync(rowsFile(state), more.map((row) => `${JSON.stringify(row)}\n`).join("")); };
/** an agent's row as appendAgentRun writes it; `ago`: minutes before now */
const agentRow = (extra, ago = 1) => ({ kind: "agent", role: "builder", story: 1, agentId: "aaa", at: new Date(Date.now() - ago * MIN).toISOString(), seconds: 60, tokens: null, outcome: "DONE", ...extra });
const tokens = (output, cacheRead) => ({ input: 0, output, cacheRead, cacheWrite: 0 });

/** The sum of one token field over the main conversation's rows of a story (null: the shared part) */
const mainSum = (state, story, field = "output") => rows(state).filter((row) => row.kind === "main" && (row.story ?? null) === story)
  .reduce((sum, row) => sum + (row.tokens?.[field] || 0), 0);

/** `n` stands in the text as a number of its own */
const shows = (text, n) => new RegExp(`(?<![\\d.,])${n}(?![\\d.,])`).test(text);

const env = (extra = {}) => ({ ...process.env, CLAUDECODE: "", ...extra });
const cli = (cwd, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd, env: env(extra), encoding: "utf8", windowsHide: true, timeout: 60000 });
/** `runs …`, which must succeed; its output */
function runs(cwd, ...args) {
  const done = cli(cwd, ["runs", ...args]);
  if (done.status !== 0) throw new Error(`runs ${args.join(" ")}: exit ${done.status}: ${done.stderr || done.stdout}`);
  return done.stdout;
}
/** The same, not waited for: for readers that run at once */
function start(t, cwd, args, extra) {
  const child = spawn(process.execPath, [CLI, ...args], { cwd, env: env(extra), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let output = "";
  child.stdout.on("data", (data) => { output += data; });
  child.stderr.on("data", (data) => { output += data; });
  return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code) => resolve({ code, output })); });
}

/** `count` open stories, numbered from 1 */
function stories(root, count = 2) {
  const store = require("../../scripts/story/store").openStore(root);
  const { addStory } = require("../../scripts/story/stories");
  for (let i = 1; i <= count; i += 1) store.change((list) => addStory(list, { title: `Story number ${i}`, kind: "other" }));
  return store.dir;
}

module.exports = { MIN, claudeHome, session, rows, addRows, agentRow, tokens, mainSum, shows, cli, runs, start, stories };
