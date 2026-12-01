// Retro intake (#395, docs/specs/retro-intake.md): every problem of a session is one `retro` log entry on the story it
// happened on (the session's retro story when none), with its signal, subject, cause and evidence; the same signal and
// subject on the same story while open add one to its count. The one writer is `recordProblems` (never throws: a
// failure is one stderr line, the caller's exit code and output stay as they were); `close` is the retro's, run by the
// main conversation after the picks. Tests: test/journeys/retro-intake-*.test.js.
const S = require("./stories");
const M = require("./management");
const { iso } = require("./text");
const { parseRef } = require("./clone");
const { readSession } = require("./handoffs");
const { scanText } = require("../checks/secrets");

const SIGNALS = ["red-check", "red-ship", "merge-gate", "merge-conflict", "forced-fact", "failed-command", "fact-line", "brief-refused",
  "blocked-tool", "review-round", "round-cap", "correction"];
const CLIP = 300;
const HOOK_LOCK_MS = 2000;
const TITLE = "[Retro] Session problems";

/** A text for an entry: a secret-looking one is [redacted] (scanned whole, before the clip), else one line cut to `max` characters */
function safe(text, max = CLIP) {
  const raw = String(text ?? "");
  return scanText("retro", raw).length ? "[redacted]" : [...raw.replace(/\s+/g, " ").trim()].slice(0, max).join("");
}

const pad = (n) => String(n).padStart(2, "0");
const stamp = (time) => { const d = new Date(time); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const openEntry = (entry, problem) => entry.type === "retro" && !entry.closed && entry.signal === problem.signal && entry.subject === problem.subject;

/** The story of the session (a hand-off to the next): the open one whose `session` is the latest hand-off's time, made when none */
function sessionStory(list, store, now) {
  const session = readSession(store.dir)?.at ?? null;
  const found = list.items.find((item) => "session" in item && item.session === session && item.stage !== "done" && item.title.startsWith(`${TITLE} `));
  if (found) return { list, item: found };
  const added = S.addStory(list, { title: `${TITLE} ${stamp(now)}`, stage: "inbox", kind: "other" }, { by: "claude", now, kinds: store.kinds, config: store.config });
  if (added.error) return added;
  const item = { ...added.item, session };
  return { list: { ...added.list, items: added.list.items.map((one) => (one.id === item.id ? item : one)) }, item };
}

/** One problem written on `list`: a new entry or the repeat's count; → the list, or { error } */
function put(list, store, problem, now) {
  const ref = parseRef(String(problem.story ?? "").replace(/^#/, ""));
  let target = ref && (!ref.clone || ref.clone === store.clone()) ? list.items.find((item) => item.id === ref.id) : null;
  let evidence = safe(problem.evidence);
  if (!target) {
    if (ref && !evidence.includes(problem.story)) evidence = safe(`${problem.story}: ${problem.evidence}`);
    const made = sessionStory(list, store, now);
    if (made.error) return made;
    ({ list, item: target } = made);
  }
  const subject = safe(problem.subject, 120);
  const key = { signal: problem.signal, subject };
  const at = iso(now);
  const found = (target.log || []).findIndex((entry) => openEntry(entry, key));
  const old = (target.log || [])[found];
  const apply = (item) => {
    if (!old) return M.logEntry(item, "retro", safe(problem.cause) || problem.signal, { by: problem.by || "claude", now, fields: { ...key, evidence, count: 1, lastAt: at } });
    const same = old.by === (problem.by || "claude");
    const log = item.log.map((entry, index) => (index === found ? { ...entry, count: (entry.count || 1) + 1, lastAt: at, ...(same ? { evidence } : {}) } : entry));
    return { item: M.touch({ ...item, log }, now) };
  };
  return S.withItem(list, target.id, apply, { now });
}

/** A failed recording: one stderr line, the rest of the run skipped (run.failed); the caller's exit code and output stay as they were */
function giveUp(run, why) {
  run.failed = true;
  process.stderr.write(`retro entry not recorded: ${String(why).split(/\r?\n/)[0]}\n`);
  return { error: String(why) };
}

/**
 * The problems written in one `store.change` (so a run's signals take the lock once); run.failed shared by a hook's calls:
 * after the first failure the rest are skipped, so one "not recorded" line and one lock wait. → { ok } or { error }
 */
function recordProblems(store, problems, { lockMs, run = {} } = {}) {
  if (run.failed || !problems.length) return { ok: true };
  const fail = (why) => giveUp(run, why);
  try {
    const done = store.change((list) => {
      const now = store.now();
      for (const problem of problems) {
        const next = put(list, store, problem, now);
        if (next.error) return next;
        list = next.list;
      }
      return { status: 200, list };
    }, lockMs ? { lockMs } : {});
    return done?.error ? fail(done.error) : { ok: true };
  } catch (error) { return fail(error.message); }
}

/** The story of a run: the one named, else the open story linked to its branch (check-story.js); null: the session's */
function storyOf(store, { story, branch } = {}) {
  if (story !== undefined && story !== null && story !== "") return story;
  try { return require("./check-story").storyFor(store.read().items, { branch }, store.clone())?.id ?? null; } catch { return null; }
}

/** Problems of a tool run (check, ship, merge: ctx has root, config, branch) recorded; never throws, never changes the run */
function recordFor(ctx, problems, { story, ...options } = {}) {
  try {
    const store = require("./store").openStore(ctx.root, { config: ctx.config });
    const found = storyOf(store, { story, branch: ctx.branch });
    return recordProblems(store, problems.map((one) => ({ story: found, ...one })), options);
  } catch (error) { return giveUp({}, error.message); }
}

/** A forced fact (fact --force, set --force) as a problem on its story: the fields forced (else the fact's kind), the reason */
function forced(store, fact) {
  const subject = Object.keys(fact.data?.fields || {}).join(", ") || fact.kind;
  recordProblems(store, [{ story: fact.story, signal: "forced-fact", subject, cause: `forced: ${subject}`, evidence: `${fact.data?.reason || "no reason"} (by ${fact.by || "claude"})`, by: "story" }]);
}

/** A hook's recorder: record(problems, { story }) with one lock deadline for the whole hook run (HOOK_LOCK_MS), none outside a trickster project; never throws */
function hookRecorder(root) {
  const run = {};
  return (problems, { story } = {}) => {
    try {
      if (run.failed || !require("../lib/config").loadConfig(root)) return { ok: true };
      const store = require("./store").openStore(root);
      let branch = null;
      if (story === undefined) try { branch = require("node:child_process").execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* no branch: the session's story */ }
      const found = storyOf(store, { story, branch });
      return recordProblems(store, problems.map((one) => ({ story: found, ...one })), { lockMs: HOOK_LOCK_MS, run });
    } catch (error) { return giveUp(run, error.message); }
  };
}

/** `trickster hook <name>` exited 2: an agent's blocked call (its input has agent_id) is a problem; the main conversation's is not; unreadable input records nothing */
function blocked(name, input, stderr) {
  let data;
  try { data = JSON.parse(Buffer.from(input).toString("utf8")); } catch { return; }
  if (!data?.agent_id) return;
  const role = String(data.agent_type || data.agent_id).replace(/^[\w.-]+:/, "");
  hookRecorder(process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd())([{ signal: "blocked-tool", subject: name, cause: `${name} blocked a ${data.tool_name || "tool"} call of ${role}`,
    evidence: `${role}: ${String(stderr).split(/\r?\n/).find((line) => line.trim()) || "no message"}`, by: "hook" }]);
}

/** The retro's gathered problems: every open entry, the most repeated first */
function openProblems(items) {
  return items.flatMap((item) => (item.log || []).filter((entry) => entry.type === "retro" && !entry.closed)
    .map((entry) => ({ story: item.id, signal: entry.signal, subject: entry.subject, cause: entry.text, evidence: entry.evidence, count: entry.count || 1, at: entry.at, lastAt: entry.lastAt || entry.at })))
    .sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt));
}

/** Old "[Retro] Session problems" stories (no entries: filed as Inbox ideas) still open */
const oldProblemStories = (items) => items.filter((item) => item.title.startsWith(TITLE) && item.stage !== "done" && !(item.log || []).some((entry) => entry.type === "retro"))
  .map((item) => ({ id: item.id, title: item.title, openSteps: (item.steps || []).filter((step) => !step.done).length }));

/** `retro close`: each report entry whose count and lastAt still equal the gathered ones is closed; the emptied session stories go to done → { closed, left } or a refusal */
function close(store, report) {
  const date = report.date;
  const wanted = report.problems || [];
  let closed = 0;
  const done = store.change((list) => {
    const now = store.now();
    const facts = [];
    list = { ...list, items: list.items.map((item) => ({ ...item, log: (item.log || []).map((entry) => {
      const hit = entry.type === "retro" && !entry.closed && wanted.some((one) => Number(one.story) === item.id && one.signal === entry.signal && one.subject === entry.subject
        && one.count === (entry.count || 1) && one.lastAt === (entry.lastAt || entry.at));
      if (hit) closed += 1;
      return hit ? { ...entry, closed: { at: iso(now), by: `retro ${date}` } } : entry;
    }) })) };
    for (const item of list.items.filter((one) => "session" in one && one.stage !== "done" && one.title.startsWith(TITLE))) {
      const entries = (item.log || []).filter((entry) => entry.type === "retro");
      if (!entries.length || entries.some((entry) => !entry.closed) || (item.steps || []).some((step) => !step.done)) continue;
      const moved = S.doneStory(list, item.id, { by: "claude", now });
      if (moved.error) continue;
      const noted = S.withItem(moved.list, item.id, (one) => M.logEntry(one, "note", `closed by retro ${date}`, { by: "claude", now }), { now });
      list = noted.error ? moved.list : noted.list;
      facts.push({ story: String(item.id), kind: "resolved", by: "claude", ts: iso(now), data: moved.item.resolution || {} });
    }
    return { status: 200, list, facts };
  });
  return done.error ? done : { closed, left: wanted.length - closed };
}

module.exports = { SIGNALS, TITLE, safe, recordProblems, recordFor, hookRecorder, blocked, storyOf, forced, openProblems, oldProblemStories, close };
