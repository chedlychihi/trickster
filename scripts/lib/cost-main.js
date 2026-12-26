// Main conversation usage is read only on demand. Checkpoints contain ids and measurements, never message text.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { withLock, writeJson, writeText } = require("./artifacts");
const { trusted, sumUsage, MAX_LINE } = require("./agent-runs");
const { folderName, lines } = require("./transcript");
const { retainRuns } = require("./retention");
const { storiesOf } = require("./cost-commands");
const fields = ["input", "output", "cacheRead", "cacheWrite"];
const real = (file) => { try { return fs.realpathSync.native(file); } catch { return null; } };
const names = (dir) => { try { return fs.readdirSync(dir); } catch { return []; } };
const json = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };
const parse = (text) => text.split(/\r?\n/).flatMap((line) => { try { const row = JSON.parse(line); return row && typeof row === "object" ? [row] : []; } catch { return []; } });
const rowsOf = (file) => { try { return parse(fs.readFileSync(file, "utf8")); } catch { return []; } };

/** Only this clone's checkout and registered worktrees; agent subdirectories are never scanned. */
function records(root, env) {
  const { mainCheckout, gitCommonDir } = require("./main-checkout");
  const main = mainCheckout(root), roots = new Set([real(root), real(main)].filter(Boolean));
  const common = main && String(gitCommonDir(main)).trim();
  for (const name of common ? names(path.join(common, "worktrees")) : []) {
    try { roots.add(real(path.dirname(fs.readFileSync(path.join(common, "worktrees", name, "gitdir"), "utf8").trim()))); }
    catch { continue; } // a worktree being removed is no longer readable
  }
  const projects = path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
  return [...roots].filter(Boolean).flatMap((dir) => {
    const made = path.join(projects, folderName(dir)), disk = path.basename(real(made) || made);
    // the name on disk (its drive letter may be lower case); any other name is a link's target, which trusted() must refuse
    const folder = disk.toLowerCase() === path.basename(made).toLowerCase() ? path.join(projects, disk) : made;
    return names(folder).map((name) => path.join(folder, name)).filter((file) => trusted(file, env));
  }).map((file) => ({ file, record: path.relative(projects, file).replace(/\\/g, "/") }));
}

const keyOf = (row) => JSON.stringify([row.record, row.born, row.story, row.day]);

function apply(rows, record, session, born, answer, sign) {
  const key = keyOf({ record, born, story: answer.story, day: answer.day });
  let row = rows.get(key);
  if (!row) {
    row = { kind: "main", session, record, born, story: answer.story, day: answer.day, at: answer.at, startedAt: answer.start,
      seconds: 0, tokens: Object.fromEntries(fields.map((one) => [one, 0])), answers: 0, missingTokens: 0, missingSeconds: 0 };
    rows.set(key, row);
  }
  row.answers += sign;
  row.missingTokens += answer.tokens ? 0 : sign;
  row.missingSeconds += answer.seconds === null ? sign : 0;
  if (answer.tokens) {
    row.tokens ||= Object.fromEntries(fields.map((key) => [key, 0]));
    for (const key of fields) row.tokens[key] += sign * answer.tokens[key];
  }
  if (answer.seconds !== null) row.seconds = (row.seconds || 0) + sign * answer.seconds;
  if (row.answers === row.missingTokens) row.tokens = null;
  if (row.answers === row.missingSeconds) row.seconds = null;
  if (answer.at > row.at) row.at = answer.at;
  if (answer.start && (!row.startedAt || answer.start < row.startedAt)) row.startedAt = answer.start;
}

function gained(file, checkpoint, born) {
  let end = checkpoint.end || 0, userAt = checkpoint.userAt ?? null;
  const answers = new Map(), old = checkpoint.last;
  // a dropped line may be the user entry: the next answer's time is then unknown, never guessed
  const dropped = (bytes) => { end += bytes + 1; userAt = null; };
  for (const line of lines(file, { start: end, end: fs.statSync(file).size, complete: true, max: MAX_LINE, dropped })) {
    end += Buffer.byteLength(line, "utf8") + 1;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const at = Date.parse(entry?.timestamp);
    if (!Number.isFinite(at) || at < born || entry.isSidechain || entry.message?.model === "<synthetic>") continue; // Claude Code's own entry
    if (entry.type === "user") { userAt = at; continue; }
    if (entry.type !== "assistant") continue;
    const id = typeof entry.message?.id === "string" ? entry.message.id : `@${end}`;
    const previous = answers.get(id) || (old?.id === id ? old : null);
    const stories = new Set(previous?.stories || []);
    for (const block of Array.isArray(entry.message?.content) ? entry.message.content : []) {
      if (block?.type === "tool_use" && ["Bash", "PowerShell"].includes(block.name)) {
        for (const story of storiesOf(block.input?.command)) stories.add(story);
      }
    }
    const start = previous?.start || (userAt === null ? null : new Date(userAt).toISOString());
    answers.set(id, { id, stories: [...stories], story: stories.size === 1 ? [...stories][0] : null,
      at: new Date(at).toISOString(), day: new Date(at).toISOString().slice(0, 10), start,
      seconds: start === null ? null : Math.max(0, (at - Date.parse(start)) / 1000), tokens: sumUsage([line]) || previous?.tokens || null });
  }
  return { answers, end, userAt };
}

/** What every record gained since its position; a row's own checkpoint repairs a crash between the two writes. */
function gainedRecords(ctx, saved, rows, env) {
  const sessions = {}, read = [];
  for (const record of records(ctx.root, env)) {
    try {
      const stat = fs.statSync(record.file), born = stat.birthtimeMs;
      let checkpoint = saved.sessions?.[record.record];
      if (!checkpoint || checkpoint.born !== born || checkpoint.end > stat.size) checkpoint = { born, end: 0, userAt: null };
      for (const row of rows) if (row.kind === "main" && row.record === record.record && row.born === born && row.end > checkpoint.end && row.cursor) checkpoint = row.cursor;
      const next = gained(record.file, checkpoint, born);
      const cursor = { born, end: next.end, userAt: next.userAt, last: [...next.answers.values()].at(-1) || checkpoint.last };
      sessions[record.record] = cursor;
      if (next.answers.size) read.push({ record: record.record, session: path.basename(record.file, ".jsonl"), born, checkpoint, cursor, answers: next.answers });
    } catch { sessions[record.record] = saved.sessions?.[record.record]; } // a removed or unreadable record is retried
  }
  return { sessions, read };
}

/** The log's rows. An unreadable log throws, so it is never written over with less */
function strict(file) {
  try { return parse(fs.readFileSync(file, "utf8")); } catch (error) { if (error.code === "ENOENT") return []; throw error; }
}

/** The main rows by key, with what was read. Only a count writes them and its lock is held: no run log lock needed */
function counted(rows, read) {
  const main = new Map(rows.filter((row) => row.kind === "main").map((row) => [keyOf(row), row]));
  const cursors = new Map();
  for (const { record, session, born, checkpoint, cursor, answers } of read) {
    for (const answer of answers.values()) {
      if (checkpoint.last?.id === answer.id) apply(main, record, session, born, checkpoint.last, -1);
      apply(main, record, session, born, answer, 1);
    }
    cursors.set(JSON.stringify([record, born]), cursor);
  }
  for (const [key, row] of main) {
    const cursor = cursors.get(JSON.stringify([row.record, row.born]));
    if (row.answers === 0) main.delete(key);
    else if (cursor) Object.assign(row, { end: cursor.end, cursor });
  }
  return main;
}

/** Under the run log's lock, kept short: each main row is replaced where it stands, a new one is appended */
function mergeRows(ctx, file, main, now) {
  const keep = (rows) => retainRuns(rows, { ...ctx.config.state, now });
  const rows = keep(strict(file)).flatMap((row) => {
    if (row.kind !== "main") return [row];
    const key = keyOf(row), next = main.get(key);
    main.delete(key);
    return next ? [next] : [];
  });
  writeText(file, [...rows, ...keep([...main.values()])].map((row) => `${JSON.stringify(row)}\n`).join(""));
}

/**
 * One count at a time (the lock of the read position). The records are read without the run log's lock, which an
 * agent's end waits only 3 s for: it is taken only to merge the rows in. The rows are written before the position.
 */
function recordMain(ctx, { env = process.env, now = Date.now() } = {}) {
  const file = path.join(ctx.state, "runs.jsonl"), position = path.join(ctx.state, "main-read.json");
  withLock(position, () => {
    const rows = strict(file), { sessions, read } = gainedRecords(ctx, json(position, {}), rows, env);
    if (read.length) {
      const main = counted(retainRuns(rows, { ...ctx.config.state, now }), read);
      withLock(file, () => mergeRows(ctx, file, main, now), { timeoutMs: 30000 });
    }
    writeJson(position, { sessions });
  }, { timeoutMs: 60000 });
}

module.exports = { recordMain, rowsOf };
