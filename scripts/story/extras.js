// What a story carries beside its stage, as pure functions on one story or the list: sub-tasks (small things left with
// no stage of their own), the brief (`about`, `nextUp`) and the user's note, parts (a merged PR closes its story only
// when it is the last part), two stories made one (nothing lost), and a release's gaps brought in as stories (a
// project's release tooling, an extension, gives the gaps). Tests: test/phase3-stories.test.js.
const { MAX_DETAILS, clean, iso, refused } = require("./text");
const { logEntry } = require("./management");

/** The owner's switch wins; otherwise size and the card's Files use the screen comparison's matcher. */
function storyBranchOf(story, cardTexts = [], config = {}) {
  if (["on", "off"].includes(story.storyBranch)) return { on: story.storyBranch === "on", why: "owner" };
  if (story.kind === "feature" && story.size === "L") return { on: true, why: "size L" };
  const { pathsIn, sectionsOf } = require("./cards");
  const files = cardTexts.flatMap((text) => pathsIn(sectionsOf(text).Files));
  return require("../lib/ui-targets").isScreenChange(files, config) ? { on: true, why: "screen files" } : { on: false, why: null };
}

// ---------- tasks

const MAX_TASK = 200;
const MAX_TASKS = 30;

/** A task added, open, numbered after the last → { item } or a refusal (over 200 characters: refused, never cut) */
function addTask(item, text, now) {
  const words = clean(text);
  if (!words) return refused(400, "Write the task first");
  if (words.length > MAX_TASK) return refused(400, `A task is ${MAX_TASK} characters at most`);
  const have = item.tasks || [];
  if (have.length >= MAX_TASKS) return refused(400, `A story keeps ${MAX_TASKS} tasks at most`);
  return { item: { ...item, tasks: [...have, { id: Math.max(0, ...have.map((task) => task.id)) + 1, text: words, done: false }], updatedAt: iso(now) } };
}

/** Task n ticked (by whom, when) or unticked → { item } or a refusal */
function setTask(item, n, done, by, now) {
  const have = item.tasks || [];
  const at = have.findIndex((task) => task.id === Number(n));
  if (at < 0) return refused(404, `No task ${n} in #${item.id}`);
  const { doneBy, doneAt, ...task } = have[at];
  const changed = done ? { ...task, done: true, doneBy: clean(by) || "claude", doneAt: iso(now) } : { ...task, done: false };
  return { item: { ...item, tasks: have.map((one, index) => (index === at ? changed : one)), updatedAt: iso(now) } };
}

// ---------- the brief and the note

const MAX_BRIEF = 140;
const MAX_NOTE = 2000;

/** about / nextUp put on the story ("none" or "" clears); a refusal for a line over 140 characters, else null */
function applyBrief(item, fields) {
  for (const key of ["about", "nextUp"].filter((name) => name in fields)) {
    const text = clean(fields[key]);
    if (text.length > MAX_BRIEF) return refused(400, `A brief line is ${MAX_BRIEF} characters at most`);
    if (text && text.toLowerCase() !== "none") item[key] = text; else delete item[key];
  }
  return null;
}

/** The user's note saved (on a story in progress it marks the story "changed by you") */
function saveNote(item, text, { by = "claude", now } = {}) {
  const note = String(text ?? "").replace(/\r\n/g, "\n").trim();
  if (!note) return refused(400, "Write the note first");
  if (note.length > MAX_NOTE) return refused(400, `A note is ${MAX_NOTE} characters at most`);
  const next = { ...item, note: { text: note, at: iso(now) }, updatedAt: iso(now) };
  if (by === "you" && !["todo", "hold", "done"].includes(item.stage)) next.changedByYou = true;
  return { item: next };
}

/** The user's note removed (marked as saveNote marks it); no note: 409 */
function clearNote(item, { by = "claude", now } = {}) {
  if (!item.note) return refused(409, `#${item.id} has no note`);
  const { note, ...next } = { ...item, updatedAt: iso(now) };
  if (by === "you" && !["todo", "hold", "done"].includes(item.stage)) next.changedByYou = true;
  return { item: next };
}

/** Claude's answer to the note: the log entry "Your note → <what I did>"; the note stays until the user clears it */
function answerNote(item, text, now) {
  if (!item.note) return refused(400, `#${item.id} has no note from you`);
  const done = clean(text);
  if (!done) return refused(400, "Say what you did about the note");
  const { changedByYou, ...rest } = item;
  return logEntry(rest, "note", `Your note → ${done}`, { now });
}

// ---------- parts

const MAX_PARTS = 50;
const PART_STEP = /^(?:part|phase)\s*\d+\b/i;
const prsIn = (text) => [...String(text).matchAll(/\bPR\s*#(\d+)/gi)].map((match) => Number(match[1]));

/** parts from the fields ("none" or 1 clears); a refusal, else null */
function applyParts(item, fields) {
  if (!("parts" in fields)) return null;
  const given = String(fields.parts ?? "").trim().toLowerCase();
  if (given === "none" || given === "1") { delete item.parts; return null; }
  const count = Number(given);
  if (!Number.isInteger(count) || count < 2 || count > MAX_PARTS) return refused(400, `parts is a number from 2 to ${MAX_PARTS}, or none`);
  item.parts = count;
  return null;
}

/** Why the story has another part left after this merged PR, or null when it is its last open part */
function stillOpen(item, pr) {
  if (item.link?.part && item.link.pr === pr.number) return "the PR was linked as a part";
  const merged = new Set([...(item.mergedPrs || []), pr.number]);
  if (item.parts && merged.size < item.parts) return `part ${merged.size} of ${item.parts}`;
  const step = (item.steps || []).find((one) => !one.done && (PART_STEP.test(one.text.trim()) || prsIn(one.text).some((number) => number !== pr.number)));
  return step ? `a step is still open: ${step.text.slice(0, 80)}` : null;
}

/** The story after a merge that isn't its last part: the PR in `mergedPrs`, a note in its log (`next`: what is left) */
const notePartial = (item, pr, now, next) => ({
  ...item, mergedPrs: [...new Set([...(item.mergedPrs || []), pr.number])], updatedAt: iso(now),
  log: [...(item.log || []), { at: iso(now), by: "trickster", type: "note", kind: "report", text: next ? `part merged (PR #${pr.number}); next: ${next}` : `PR #${pr.number} merged: ${pr.title || pr.branch || "no title"}` }],
});

// ---------- two stories made one

// What <from>'s snapshot leaves out: carried as it was into <to>'s own fields
const CARRIED = ["details", "steps", "pictures", "tasks", "note", "nextStep", "order", "mergedFrom", "stageLog"];
const sameWait = (a, b) => a.id === b.id && a.pr === b.pr;
const uniqueWaits = (waits) => waits.filter((entry, index) => waits.findIndex((one) => sameWait(one, entry)) === index);
const linkText = (link) => [link.pr ? `PR #${link.pr}` : "", link.branch || ""].filter(Boolean).join(" ");

/** The list with story `from` merged into `into`: { status, list, item, removed } or a refusal; nothing of <from> is lost */
function mergeStories(list, { from, into }, now) {
  if (from.id === into.id) return refused(400, "A story can't be merged into itself");
  const lines = [`Merged from #${from.id}: ${from.title}`, ...(from.details ? [from.details] : [])];
  const steps = [...into.steps];
  let nextStep = into.nextStep;
  for (const step of from.steps) steps.push({ ...step, id: nextStep++ });
  let { link, linkedAt } = into;
  if (from.link && !into.link) ({ link, linkedAt } = from);
  else if (from.link && linkText(from.link) !== linkText(into.link)) steps.push({ id: nextStep++, text: `Also linked (from #${from.id}): ${linkText(from.link)}`, done: true, at: iso(now) });
  if (from.needs && into.needs && from.needs !== into.needs) lines.push(`Needs you (from #${from.id}): ${from.needs}`);
  if (from.note && into.note) lines.push(`The user's note (from #${from.id}): ${from.note.text}`);
  const details = [into.details, lines.join("\n")].filter(Boolean).join("\n\n");
  if (details.length > MAX_DETAILS) return refused(400, `The merged details would pass ${MAX_DETAILS} characters: nothing was changed`);
  const seen = new Set((into.pictures || []).map((picture) => picture.path));
  const pictures = [...(into.pictures || []), ...(from.pictures || []).filter((picture) => !seen.has(picture.path))];
  const tasks = [...(into.tasks || []), ...(from.tasks || []).map((task, at) => ({ ...task, id: Math.max(0, ...(into.tasks || []).map((one) => one.id)) + at + 1 }))];
  const snapshot = Object.fromEntries(Object.entries(from).filter(([key]) => !CARRIED.includes(key)));
  const merged = {
    ...into, details, steps, nextStep, link, linkedAt, needs: into.needs || from.needs || null, agent: into.agent || from.agent || null,
    after: uniqueWaits([...(into.after || []), ...(from.after || [])].filter((entry) => entry.id !== into.id && entry.id !== from.id)),
    ...(pictures.length ? { pictures } : {}), ...(tasks.length ? { tasks } : {}), ...(into.note || from.note ? { note: into.note || from.note } : {}),
    mergedFrom: [...(into.mergedFrom || []), ...(from.mergedFrom || []), { ...snapshot, mergedAt: iso(now) }], updatedAt: iso(now), touchedAt: iso(now),
  };
  const items = list.items.filter((item) => item.id !== from.id).map((item) => {
    if (item.id === into.id) return merged;
    if (!item.after?.some((entry) => entry.id === from.id)) return item;
    return { ...item, after: uniqueWaits(item.after.map((entry) => (entry.id === from.id ? { ...entry, id: into.id, name: into.title } : entry)).filter((entry) => entry.id !== item.id)) };
  });
  return { status: 200, list: { ...list, items }, item: merged, removed: from };
}

// ---------- a release's gaps

const PRIORITIES = ["blocker", "should", "later"];

/**
 * A release's open gaps ([{ id, title, priority, status, details?, story? }]) as stories: a gap a story covers marks that
 * story's `release`, a new gap becomes a To do story; each gap once (list.releaseGaps), so a second import changes nothing
 */
function importRelease(list, gaps, { now, add }) {
  const moved = [];
  const linked = [];
  let next = { ...list, items: [...list.items], releaseGaps: { ...(list.releaseGaps || {}) } };
  for (const gap of (gaps || []).filter((one) => ["open", "doing"].includes(one.status))) {
    const key = String(gap.id);
    if (next.releaseGaps[key]) continue;
    const priority = PRIORITIES.includes(gap.priority) ? gap.priority : "should";
    const covered = next.items.find((item) => item.id === Number(gap.story));
    let id;
    if (covered) {
      next.items = next.items.map((item) => (item.id === covered.id ? { ...item, release: priority, updatedAt: iso(now) } : item));
      linked.push({ gap: gap.id, id: covered.id });
      id = covered.id;
    } else {
      const added = (add || require("./stories").addStory)(next, { title: clean(gap.title).slice(0, 120), details: gap.details || "" }, { by: "claude", now });
      if (added.error) return added;
      next = { ...added.list, items: added.list.items.map((item) => (item.id === added.item.id ? { ...item, release: priority } : item)) };
      moved.push({ gap: gap.id, id: added.item.id });
      id = added.item.id;
    }
    next.releaseGaps[key] = id;
  }
  return { status: 200, list: next, moved, linked };
}

module.exports = { MAX_TASK, MAX_BRIEF, PRIORITIES, storyBranchOf, addTask, setTask, applyBrief, saveNote, clearNote, answerNote, applyParts, stillOpen, notePartial, mergeStories, importRelease };
