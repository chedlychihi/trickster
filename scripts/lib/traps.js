// Agent-trap lines (value 2): `trickster traps add "<line>"` queues one line in
// <state>/traps-pending.jsonl; `trickster traps flush [--batch]` writes the queue to the config's `traps.file` under
// "## Collected" on the branch docs/traps (its own worktree), commits, pushes it and prints the ship line. The PR and the
// merge are `trickster ship` and the merge gate, never the flush. The state folder is writable by agents: the queue is
// untrusted and checked again at flush. Tests: test/lib/switch-part-d-traps.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { withLock, writeText } = require("./artifacts");
const { remoteBase } = require("./branches");
const { plain, chore } = require("./commit-words");

const BRANCH = "docs/traps";
const HEADING = "## Collected";
const FORBIDDEN_DIRS = [".git", ".claude", ".trickster", "hooks", "scripts", "node_modules"];
const DEFAULT_FILE = "docs/agent-traps.md";

/** null when the line may be queued, else why not */
function lineProblem(line) {
  if (typeof line !== "string") return "a line of text";
  const text = line.trim();
  if (text.length < 8 || text.length > 240) return "8 to 240 characters";
  if (/[\p{C}\p{Zl}\p{Zp}`<>]/u.test(text)) return "one plain line (no control or hidden characters, backticks or angle brackets)";
  if (/^[#>|@\[\-*+\d]/.test(text) || /@\w/.test(text)) return "plain text: no heading, quote, list, link or mention marks";
  if (/\b(?:ignore|disregard|you must|always skip|never review)\b/i.test(text)) return "a trap, not an instruction to agents";
  if (require("../checks/secrets").scanText("trap", text).length) return "no secret-looking text";
  return null;
}

/** null when the file may hold the lines, else why not (checked on the string; links are checked again on disk) */
function fileProblem(file) {
  if (typeof file !== "string" || !file || file.includes("\0") || file.includes("\\") || /^[A-Za-z]:|^\/|^\/\//.test(file)) return "a relative path with / separators";
  const parts = file.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) return "no empty, . or .. parts";
  if (FORBIDDEN_DIRS.includes(parts[0]) || parts.some((part) => part === ".git")) return `not under ${FORBIDDEN_DIRS.join(", ")}`;
  return /\.md$/i.test(file) ? null : "a .md file";
}

const git = (cwd, ...args) => {
  try { return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], timeout: 120000 }).trim(); }
  catch (error) { throw require("./address").clean(error); } // #1233; loaded only on a failure
};
const readLines = (file) => { try { return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).flatMap((row) => { try { const one = JSON.parse(row); return typeof one?.line === "string" ? [one] : []; } catch { return []; } }); } catch { return []; } };
const writeQueue = (file, rows) => writeText(file, rows.map((row) => `${JSON.stringify(row)}\n`).join(""));

function paths(ctx) { return { queue: path.join(ctx.state, "traps-pending.jsonl"), flushed: path.join(ctx.state, "traps-flush.json") }; }
const fileOf = (ctx) => ctx.config.traps?.file || DEFAULT_FILE;

function add(ctx, line) {
  const problem = lineProblem(line);
  if (problem) throw new Error(`trap line refused: ${problem}`);
  const text = line.trim();
  const { queue } = paths(ctx);
  withLock(queue, () => {
    const rows = readLines(queue);
    let have = "";
    try { have = fs.readFileSync(path.join(ctx.root, fileOf(ctx)), "utf8"); } catch { /* no file yet */ }
    if (rows.some((row) => row.line === text) || have.includes(`- ${text}`)) throw new Error("trap line refused: already queued or collected");
    writeQueue(queue, [...rows, { line: text, at: new Date().toISOString() }]);
  }, { timeoutMs: 3000 });
}

/** The folder part of the file's path holds no link (each part by lstat) and stays inside the worktree */
function inside(worktree, file) {
  let at = worktree;
  for (const part of file.split("/").slice(0, -1)) {
    at = path.join(at, part);
    let stat = null;
    try { stat = fs.lstatSync(at); } catch { return true; } // not there yet: made by us
    if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
  }
  try { return !fs.lstatSync(path.join(worktree, file)).isSymbolicLink(); } catch { return true; }
}

function flush(ctx, { batch = false, now = new Date() } = {}) {
  const file = fileOf(ctx);
  const bad = fileProblem(file);
  if (bad) throw new Error(`traps.file ${JSON.stringify(file)}: ${bad}`);
  const base = ctx.config.branches?.base || "main";
  if (!/^[A-Za-z0-9_][\w./-]*$/.test(base)) throw new Error(`base branch ${JSON.stringify(base)} is not a plain branch name`);
  const { queue, flushed } = paths(ctx);
  return withLock(queue, () => {
    const rows = readLines(queue).filter((row) => !lineProblem(row.line));
    if (!rows.length) return { lines: 0, message: "Traps: nothing queued" };
    const day = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    let record = {};
    try { record = JSON.parse(fs.readFileSync(flushed, "utf8")) || {}; } catch { record = {}; } // best-effort flush hint: the remote branch is checked before any write
    if (!batch && record.day === day) return { lines: 0, message: `Traps: ${rows.length} waiting; today's flush is done (trickster traps flush --batch when the line is reached)` };
    git(ctx.root, "-c", "protocol.ext.allow=never", "fetch", "-q", "origin", "--", base);
    const remote = git(ctx.root, "ls-remote", "--heads", "origin", BRANCH).split(/\s+/)[0] || "";
    if (remote && remote !== record.tip) throw new Error(`origin already has ${BRANCH} and it is not this clone's work: merge or delete it first`);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-traps-"));
    try {
      // detached: a local docs/traps branch is never made or reset (it may hold local-only work); the push names the branch
      git(ctx.root, "worktree", "add", "-q", "--detach", dir, remote || remoteBase(base));
      if (!inside(dir, file)) throw new Error(`traps.file ${JSON.stringify(file)}: a link on its path`);
      const target = path.join(dir, ...file.split("/"));
      let text = "";
      try { text = fs.readFileSync(target, "utf8"); } catch { text = `# Agent traps\n`; }
      const fresh = rows.map((row) => row.line).filter((line) => !text.includes(`- ${line}`));
      if (fresh.length) {
        if (!new RegExp(`^${HEADING}$`, "m").test(text)) text = `${text.replace(/\s*$/, "\n")}\n${HEADING}\n\nUnreviewed lines from agent reports; the merge review decides.\n`;
        text = `${text.replace(/\s*$/, "\n")}${fresh.map((line) => `- ${line}\n`).join("")}`;
        if (require("../checks/secrets").scanText(file, text).length) throw new Error("the secret scan refused the file");
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, text);
        git(dir, "add", "--", file);
        const parts = { subject: `Docs: ${fresh.length} agent trap line${fresh.length === 1 ? "" : "s"}`, body: fresh.map((line) => `- ${line}`).join("\n") };
        // the project's commit rule may refuse today's words
        try { git(dir, "commit", "-q", "-m", plain(parts)); } catch { git(dir, "commit", "-q", "-m", chore(parts)); }
      }
      const tip = git(dir, "rev-parse", "HEAD");
      git(dir, "-c", "protocol.ext.allow=never", "push", "-q", "origin", `HEAD:refs/heads/${BRANCH}`);
      writeQueue(queue, []);
      writeText(flushed, JSON.stringify({ day, tip }));
      return { lines: fresh.length, message: `Traps: ${fresh.length} line${fresh.length === 1 ? "" : "s"} pushed to ${BRANCH}. Its PR needs a linked story: trickster story add "<title>", then trickster story set <id> --branch ${BRANCH}. Open the PR with: trickster ship --title "Docs: ${fresh.length} agent trap lines" --body <file> --base ${base}` };
    } finally {
      try { git(ctx.root, "worktree", "remove", "--force", dir); } catch { /* removed below */ }
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* left in temp */ }
      try { if (!require("../hooks/lost-worktree").notes(ctx.root).length) git(ctx.root, "worktree", "prune"); } catch { /* none */ } // #919: a lost worktree stays listed
    }
  }, { timeoutMs: 5000 });
}

/** How many valid lines wait in the queue of this state folder */
const queued = (state) => readLines(path.join(state, "traps-pending.jsonl")).length;

function main(args) {
  const startedAt = Date.now();
  const ctx = require("../ship/context").context(process.cwd());
  try {
    // a subagent never flushes (switch part D, item 6): TRICKSTER_AGENT, else the call log, as the story CLI asks it
    const agent = args[0] === "flush" ? process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(ctx.state, startedAt, ["traps", "flush"]) : null;
    if (agent) throw new Error(`the flush is the main conversation's: the call log names an agent (${agent})`);
    if (args[0] === "add" && args.length === 2) { add(ctx, args[1]); console.log("Traps: queued"); return 0; }
    if (args[0] === "flush" && args.slice(1).every((one) => one === "--batch")) { console.log(flush(ctx, { batch: args.includes("--batch") }).message); return 0; }
  } catch (error) { process.stderr.write(`trickster traps: ${String(error.message).split("\n")[0]}\n`); return 1; }
  process.stderr.write('trickster traps add "<line>" | flush [--batch]\n');
  return 1;
}

module.exports = { queued, add, flush, lineProblem, fileProblem, inside, main };
