// Retro intake (#395): every problem of a session is one `retro` log entry on the story it
// happened on (the session's retro story when none), with its signal, subject, cause and evidence; the same signal and
// subject on the same story while open add one to its count. The one writer is `recordProblems` (never throws: a
// failure is one stderr line, the caller's exit code and output stay as they were); `close` is the retro's, run by the
// main conversation after the picks. Tests: test/*/retro-intake-*.test.js.
const S = require("./stories");
const M = require("./management");
const { iso } = require("./text");
const { parseRef } = require("./clone");
const { readSession } = require("./handoffs");
const { scanText } = require("../checks/secrets");

const SIGNALS = ["red-check", "red-ship", "merge-gate", "merge-conflict", "forced-fact", "failed-command", "fact-line", "brief-refused",
  "blocked-tool", "review-round", "round-cap", "correction", "probe-missing"];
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
/** #689 value 7: only a lesson (a `correction`) needs closing; every other signal is a record the retro counts */
const isLesson = (entry) => entry.type === "retro" && entry.signal === "correction";

/** The log with every lesson numbered: a recorded `n` stays, older ones are counted in log order */
function numbered(log = []) {
  let last = 0;
  return log.map((entry) => {
    if (!isLesson(entry)) return entry;
    last = Math.max(entry.n || last + 1, last);
    return entry.n ? entry : { ...entry, n: last };
  });
}

/** The story of the session (a hand-off to the next): the open one whose `session` is the latest hand-off's time, made when none */
function sessionStory(list, store, now) {
  const session = readSession(store.dir)?.at ?? null;
  const found = list.items.find((item) => "session" in item && item.session === session && item.stage !== "done" && item.title.startsWith(`${TITLE} `));
  if (found) return { list, item: found };
  const details = "Problems of one session that belong to no story; the retro closes them.";
  const added = S.addStory(list, { title: `${TITLE} ${stamp(now)}`, stage: "inbox", kind: "other", details },{ by: "claude", now, kinds: store.kinds, config: store.config });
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
  const stored = S.find(list, target.id).item?.log ?? target.log; // an archived row keeps no log: numbers and repeats are in the archive
  const found = (stored || []).findIndex((entry) => openEntry(entry, key));
  const old = numbered(stored)[found];
  const n = problem.signal !== "correction" ? null : old?.n ?? Math.max(0, ...numbered(stored).map((entry) => entry.n || 0)) + 1;
  const apply = (whole) => {
    const item = { ...whole, log: numbered(whole.log) };
    if (!old) return M.logEntry(item, "retro", safe(problem.cause) || problem.signal, { by: problem.by || "claude", now, fields: { ...key, evidence, count: 1, lastAt: at, ...(n ? { n } : {}) } });
    const same = old.by === (problem.by || "claude");
    const log = item.log.map((entry, index) => (index === found ? { ...entry, count: (entry.count || 1) + 1, lastAt: at, ...(same ? { evidence } : {}) } : entry));
    return { item: M.touch({ ...item, log }, now) };
  };
  const done = S.withItem(list, target.id, apply, { now });
  return n && !done.error ? { ...done, lesson: `${target.id}.r${n}` } : done;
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
    let lessons = [];
    const done = store.change((list) => {
      const now = store.now();
      lessons = [];
      for (const problem of problems) {
        const next = put(list, store, problem, now);
        if (next.error) return next;
        list = next.list;
        if (next.lesson) lessons.push(next.lesson);
      }
      return { status: 200, list };
    }, lockMs ? { lockMs } : {});
    return done?.error ? fail(done.error) : { ok: true, lessons };
  } catch (error) { return fail(error.message); }
}

/** The story of a run: the one named, else the open story linked to its branch (check-story.js); null: the session's */
function storyOf(store, { story, branch } = {}) {
  if (story !== undefined && story !== null && story !== "") return story;
  try { return require("./check-story").storyFor(store.read().items, { branch }, store.clone())?.id ?? null; } catch { return null; }
}

/** A forced fact (fact --force, set --force) as a problem on its story: the fields forced (else the fact's kind), the reason */
function forced(store, fact) {
  const subject = Object.keys(fact.data?.fields || {}).join(", ") || fact.kind;
  recordProblems(store, [{ story: fact.story, signal: "forced-fact", subject, cause: `forced: ${subject}`, evidence: `${fact.data?.reason || "no reason"} (by ${fact.by || "claude"})`, by: "story" }]);
}

/** The records of the period (`inPeriod` of an entry's lastAt), counted per signal and subject */
function automaticCounts(items, inPeriod) {
  const entries = items.flatMap((item) => (item.log || []).filter((entry) => entry.type === "retro" && !isLesson(entry) && inPeriod(entry.lastAt || entry.at)));
  const counts = new Map();
  for (const { signal, subject, count } of entries) {
    const key = JSON.stringify([signal, subject]);
    counts.set(key, { signal, subject, count: (counts.get(key)?.count || 0) + (count || 1) });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/** A ship that changes a playbook, a rule or the traps names its story's open lessons with the closing command */
function shipLines(item, files, config) {
  const books = [config.playbook?.team, config.playbook?.owner];
  if (!item || !files.some((file) => books.includes(file) || /^(?:docs\/)?rules\//.test(file))) return [];
  return numbered(item.log).filter((entry) => isLesson(entry) && !entry.closed)
    .map((entry) => `Open lesson ${item.id}.r${entry.n} (${entry.subject}): trickster story retro close ${item.id}.r${entry.n} --home "<file or #story>"`);
}

/** `retro close <id>.r<n>`: the lesson closed with its home or a reason (`how`) */
function closeLesson(store, id, n, how) {
  return store.change((list) => {
    const found = S.find(list, id);
    if (found.error) return found;
    const now = store.now();
    const log = numbered(found.item.log);
    const at = log.findIndex((entry) => isLesson(entry) && entry.n === n && !entry.closed);
    if (at < 0) return { status: 404, error: `#${found.item.id} has no open lesson ${found.item.id}.r${n}` };
    log[at] = { ...log[at], closed: { at: iso(now), by: "claude", ...how } };
    const item = M.touch({ ...found.item, log }, now);
    const facts = [], next = { ...list, items: list.items.map((one) => (one.id === item.id ? item : one)) };
    return { status: 200, item, list: endEmptied(next, iso(now).slice(0, 10), now, facts, (one) => one.id === item.id), facts };
  });
}

/** A session story with no open lesson and no open step ends; its resolved fact goes into `facts` → the list */
function endEmptied(list, date, now, facts, only = () => true) {
  for (const item of list.items.filter((one) => "session" in one && one.stage !== "done" && one.title.startsWith(TITLE) && only(one))) {
    const entries = (item.log || []).filter((entry) => entry.type === "retro");
    if (!entries.length || entries.some((entry) => isLesson(entry) && !entry.closed) || (item.steps || []).some((step) => !step.done)) continue;
    const moved = S.doneStory(list, item.id, { by: "claude", now });
    if (moved.error) continue;
    const noted = S.withItem(moved.list, item.id, (one) => M.logEntry(one, "note", `closed by retro ${date}`, { by: "claude", now }), { now });
    list = noted.error ? moved.list : noted.list;
    facts.push({ story: String(item.id), kind: "resolved", by: "claude", ts: iso(now), data: moved.item.resolution || {} });
  }
  return list;
}

/** The retro's gathered problems: every open lesson, the most repeated first */
function openProblems(items) {
  return items.flatMap((item) => numbered(item.log).filter((entry) => isLesson(entry) && !entry.closed)
    .map((entry) => ({ story: item.id, lesson: `${item.id}.r${entry.n}`,signal: entry.signal, subject: entry.subject, cause: entry.text, evidence: entry.evidence, count: entry.count || 1, at: entry.at, lastAt: entry.lastAt || entry.at })))
    .sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt));
}

/** #1190: the open problems grouped by signal and subject, the `most` groups with the highest summed count; cause,
 * evidence and lastAt are the newest entry's, `stories` the first 5 */
function problemGroups(problems, most = 20) {
  const groups = new Map();
  for (const { signal, subject, count, story, lesson, lastAt, cause, evidence } of problems) {
    const key = JSON.stringify([signal, subject]);
    const group = groups.get(key) || { signal, subject, count: 0, stories: new Set(), lessons: [], lastAt, cause, evidence };
    group.count += count;
    group.stories.add(story);
    group.lessons.push(lesson);
    if (Date.parse(lastAt) > Date.parse(group.lastAt)) Object.assign(group, { lastAt, cause, evidence });
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt))
    .slice(0, most).map((group) => ({ ...group, stories: [...group.stories].sort((a, b) => a - b).slice(0, 5) }));
}

/** Old "[Retro] Session problems" stories (no entries: filed as Inbox ideas) still open */
const oldProblemStories = (items) => items.filter((item) => item.title.startsWith(TITLE) && item.stage !== "done" && !(item.log || []).some((entry) => entry.type === "retro"))
  .map((item) => ({ id: item.id, title: item.title, openSteps: (item.steps || []).filter((step) => !step.done).length }));

/** `retro close`: a lesson a finding cites, its count and lastAt still the gathered ones, is closed; the emptied session stories go to done → { closed, left } or a refusal */
function close(store, report) {
  const date = report.date;
  const wanted = report.problems || [];
  const cited = new Set(JSON.stringify(report.findings || []).match(/\b\d+\.r\d+\b/g)); // #689 value 7: a lesson closes with its home
  let closed = 0;
  const done = store.change((list) => {
    const now = store.now();
    const facts = [];
    list = { ...list, items: list.items.map((item) => ({ ...item, log: numbered(item.log).map((entry) => {
      const hit = isLesson(entry) && !entry.closed && cited.has(`${item.id}.r${entry.n}`) && wanted.some((one) => Number(one.story) === item.id && one.signal === entry.signal && one.subject === entry.subject
        && one.count === (entry.count || 1) && one.lastAt === (entry.lastAt || entry.at));
      if (hit) closed += 1;
      return hit ? { ...entry, closed: { at: iso(now), by: `retro ${date}` } } : entry;
    }) })) };
    list = endEmptied(list, date, now, facts);
    return { status: 200, list, facts };
  });
  return done.error ? done : { closed, left: wanted.length - closed };
}

module.exports = { SIGNALS, TITLE, safe, recordProblems, giveUp, HOOK_LOCK_MS, storyOf, forced, openProblems, problemGroups, oldProblemStories, close, automaticCounts, shipLines, closeLesson, numbered };
