// Punch lists (#917 values 9 to 11): what a punch list is, its notes (a note's number is its
// place among the list's `note` log entries and never changes), `story show`, `story notes --for`, and what the triage
// pass of part 1 does with the notes (pack lines, answer lines, proof, closing). Tests: test/journeys/list-notes*.test.js.
const { createHash } = require("node:crypto");
const S = require("./stories");
const { refused } = require("./text");

const DAY = 86400000;
const MAX_GROUPS = 2, MIN_NOTES = 3, MAX_NOTES = 8;
const NOTE_FILE = /^(\S+): /;

/** The one rule: a story is a punch list by its kind or a title that starts with it, after an optional [tag] (a story that only mentions one is a story) */
const isPunch = (item) => item?.kind === "punch-list" || /^(?:\[[^\]]*\]\s*)?punch list\b/i.test(item?.title || "") || /^\[.*\]\s*.*slow and flaky/i.test(item?.title || "");

const fileIn = (text) => { const one = NOTE_FILE.exec(text)?.[1]; return one && /[/\\]|\.\w+$/.test(one) ? one : null; };
const stamp = (note) => createHash("sha256").update(JSON.stringify([note.at, note.text, note.files || null, note.closed || null])).digest("hex");

/** A punch list's notes: [{ n, text, at, from, files: [confirmed], proposed: [..], closed, hash }] (a note edited by hand keeps its number) */
function notesOf(item) {
  return (item.log || []).filter((entry) => entry.type === "note").map((entry, at) => {
    const given = Array.isArray(entry.files) ? entry.files.map((one) => (typeof one === "string" ? { path: one } : one)).filter((one) => one?.path) : null;
    const guess = given ? [] : [fileIn(entry.text)].filter(Boolean);
    return { n: at + 1, text: String(entry.text ?? ""), at: entry.at, from: entry.from, closed: entry.closed?.by,
      files: [...(given || []).filter((one) => !one.proposed).map((one) => one.path), ...guess], proposed: (given || []).filter((one) => one.proposed).map((one) => one.path), hash: stamp(entry) };
  });
}
const openNotes = (item) => notesOf(item).filter((note) => !note.closed);
/** The shared finder, called under the store lock: lowest open id in the track, else unplaced, else a new accepted story. */
function punchList(list, fields, options, { track, tracks = [], skip = () => false } = {}) {
  const placed = new Set(tracks.flatMap((one) => one.stories));
  const open = list.items.filter((item) => item.title === fields.title && item.stage !== "done" && !skip(item)).sort((a, b) => a.id - b.id);
  const item = (track && open.find((one) => track.stories.includes(one.id))) || open.find((one) => !placed.has(one.id));
  return item ? { list, item } : S.addStory(list, fields, options);
}

/** A shell note's target, resolved only for note commands; foreign refs never name a local punch list. */
function punchTarget(ref, cwd) {
  const parsed = require("./clone").parseRef(String(ref).replace(/^#/, ""));
  if (!parsed) return false;
  try {
    const store = require("./store").openStore(cwd);
    return (!parsed.clone || parsed.clone === store.clone()) && isPunch(S.find(store.read(), parsed.id).item);
  } catch { return false; }
}
const bodyOf = (note) => (note.files.length && note.text.startsWith(`${note.files[0]}: `) ? note.text.slice(note.files[0].length + 2) : note.text);
const days = (note, now) => Math.max(0, Math.floor((now - Date.parse(note.at)) / DAY));

/** `story show` of a punch list: how many notes are open and how old, then the notes by file */
function showText(item, now = Date.now()) {
  const open = openNotes(item), groups = new Map();
  for (const note of open) {
    const name = note.files[0] || (note.proposed[0] ? `${note.proposed[0]} (proposed)` : "(no file)");
    groups.set(name, [...(groups.get(name) || []), note]);
  }
  const oldest = open.length ? Math.max(...open.map((note) => days(note, now))) : 0;
  const names = [...groups.keys()].sort((a, b) => (a === "(no file)") - (b === "(no file)"));
  return [`#${item.id} ${item.title}  · ${item.stage}`, `  ${open.length} open note${open.length === 1 ? "" : "s"}, oldest ${oldest} days`,
    ...names.flatMap((name) => [`  ${name}`, ...groups.get(name).map((note) => `    ${note.n}. ${bodyOf(note)}${note.from ? ` (from #${note.from})` : ""}`)])].join("\n");
}

/** What `story log <list> --kind note` stores: one line, its file; null when the text has a line break */
function filed(item, text, from) {
  if (!isPunch(item)) return {};
  if (/[\r\n]/.test(text)) return refused(400, "A note on a punch list is one line: <file>: <what is wrong>");
  const file = fileIn(text);
  return { fields: { ...(file ? { files: [file] } : {}), ...(from === undefined ? {} : { from }) } };
}

/** The open notes whose files are among `files`, oldest first → [{ list, note }] */
const related = (list, files) => list.items.filter(isPunch).flatMap((item) => openNotes(item).filter((note) => note.files.some((file) => files.includes(file))).map((note) => ({ list: item.id, note })))
  .sort((a, b) => Date.parse(a.note.at) - Date.parse(b.note.at) || a.list - b.list || a.note.n - b.note.n);

/** A note closed, by the story or the pass; the last open note closed makes the list Done */
function close(list, id, numbers, by, { now, who = "you" }) {
  let done = S.withItem(list, id, (item) => {
    let at = 0;
    return { item: { ...item, log: (item.log || []).map((entry) => (entry.type === "note" && numbers.includes(++at) ? { ...entry, closed: { at: new Date(now).toISOString(), by } } : entry)) } };
  }, { now });
  if (!done.error && !openNotes(done.item).length && done.item.stage !== "done") done = S.doneStory(done.list, id, { by: who, now });
  return done;
}

/** `story notes --for <id> [--take <list>.<n>,…]` */
function run(rest, { store, env = process.env, out, err, local, caller }) {
  const fail = (text) => { err(text); return 1; };
  const at = rest.indexOf("--for"), ref = at < 0 ? { error: "Usage: trickster story notes --for <id> [--take <list>.<n>,…]" } : local(rest[at + 1]);
  if (ref.error) return fail(ref.error);
  const list = store.read(), found = S.find(list, ref.id);
  if (found.error) return fail(found.error);
  const id = found.item.id, files = require("./specs").specSources(store, [found.item]).get(id)?.files || [];
  const all = related(list, files), taking = rest.indexOf("--take");
  if (taking < 0) {
    all.slice(0, 5).forEach((one, k) => out(`${k + 1}. #${one.list} note ${one.note.n}: ${one.note.text}`));
    if (!all.length) out(`No open notes on the files of #${id}`);
    return 0;
  }
  const barred = require("./triage-pass").ownerRefusal(store, { env, cwd: process.cwd(), caller }, { agent: "Agents propose notes to take: the owner picks and the main conversation records it", away: "no note is taken" });
  if (barred) return fail(barred);
  const picks = String(rest[taking + 1] || "").split(",").map((pick) => pick.trim());
  const bad = picks.find((pick) => !/^\d+\.\d+$/.test(pick) || !all.some((one) => `${one.list}.${one.note.n}` === pick));
  if (bad !== undefined) {
    const [listId, n] = bad.split(".").map(Number), item = list.items.find((one) => one.id === listId), gone = item && notesOf(item).find((one) => one.n === n);
    if (gone?.closed) return fail(`${bad} is already closed: ${gone.closed}`); // a late loser of a race is told who took it
  }
  if (bad !== undefined) return fail(`${bad} is not offered for #${id}: take only what story notes --for ${id} prints`);
  let problem = "";
  const done = store.change((current) => {
    let running = current;
    for (const pick of picks) {
      const [listId, n] = pick.split(".").map(Number);
      const item = running.items.find((one) => one.id === listId), note = item && notesOf(item).find((one) => one.n === n);
      if (!note || note.closed) { problem = `${pick} is already closed: ${note?.closed || "gone"}`; return refused(409, problem); }
      const closed = close(running, listId, [n], `taken by #${id}`, { now: store.now() });
      if (closed.error) return closed;
      running = closed.list;
    }
    return { status: 200, list: running };
  });
  if (done.error) return fail(done.error);
  picks.forEach((pick) => { const [listId, n] = pick.split(".").map(Number); out(`${pick}: ${notesOf(done.list.items.find((one) => one.id === listId)).find((one) => one.n === n).text}`); });
  return 0;
}

// --- the pass of part 1 (triage-pass.js, triage-proofs.js, triage-state.js) ---------------------------------------

/** The notes the pass would pack: open, older than the batch's start (the open batch, else the last one) → [{ item, note }] */
function dueNotes(list) {
  const start = Date.parse(list.batch?.at || list.lastBatch?.at);
  return Number.isFinite(start) ? list.items.filter((item) => isPunch(item) && item.stage !== "done").flatMap((item) => openNotes(item).filter((note) => Date.parse(note.at) < start).map((note) => ({ item, note }))) : [];
}
/** The pack's lines, `#<list> note <n> (<file>[, missing]): <text>` */
const packLines = (due, tracked) => due.map(({ item, note }) => {
  const file = note.files[0];
  return `#${item.id} note ${note.n} (${file ? `${file}${Array.isArray(tracked) && !tracked.includes(file) ? ", missing" : ""}` : "no file"}): ${note.text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ")}`;
});
/** The packed state of the lists with due notes: [{ id, notes: { n: hash } }] */
const packed = (due) => [...new Set(due.map(({ item }) => item.id))].map((id) => ({ id, notes: Object.fromEntries(due.filter(({ item }) => item.id === id).map(({ note }) => [note.n, note.hash])) }));

/** An answer line about notes → { id, exit, notes, title?, doneWhen? } or a thrown reason; `lines` all lines of one list */
function validate(lines, entry, list) {
  const item = list.items.find((one) => one.id === entry.id), notes = notesOf(item);
  const parsed = lines.map((raw) => {
    if (raw.exit === "keep") return null;
    if (!["fix", "outdated"].includes(raw.exit)) throw new Error(`#${entry.id}: a punch list's exit is fix, outdated or keep`);
    if (!Array.isArray(raw.notes) || !raw.notes.every((n) => Number.isSafeInteger(n) && n > 0)) throw new Error(`#${entry.id}: notes needs the note numbers`);
    return { id: entry.id, exit: raw.exit, notes: [...raw.notes], ...(raw.exit === "fix" ? { title: raw.title, doneWhen: raw.doneWhen } : {}) };
  }).filter(Boolean);
  const fix = parsed.filter((one) => one.exit === "fix");
  if (fix.length > MAX_GROUPS) throw new Error(`#${entry.id}: at most ${MAX_GROUPS} fix groups in one answer`);
  const used = new Set();
  for (const one of parsed) {
    for (const n of one.notes) {
      if (used.has(n)) throw new Error(`#${entry.id} note ${n} is in more than one group: a note goes once`);
      used.add(n);
      if (!(n in entry.notes)) throw new Error(`#${entry.id} note ${n}: not packed, so not older than the batch and open`);
    }
    if (one.exit !== "fix") continue;
    if (one.notes.length < MIN_NOTES || one.notes.length > MAX_NOTES) throw new Error(`#${entry.id}: a fix group is ${MIN_NOTES} to ${MAX_NOTES} notes`);
    const files = new Set(one.notes.map((n) => notes.find((note) => note.n === n)?.files[0] || null));
    if (files.size !== 1 || files.has(null)) throw new Error(`#${entry.id}: the notes of a fix group are on the same file`);
    if (typeof one.title !== "string" || !one.title.trim() || one.title.length > 120) throw new Error(`#${entry.id}: a fix group needs a title of at most 120 characters`);
    if (!Array.isArray(one.doneWhen) || !one.doneWhen.length || one.doneWhen.length > 5 || one.doneWhen.some((line) => typeof line !== "string" || !line.trim() || line.length > 120)) throw new Error(`#${entry.id}: a fix group needs a Done when: 1 to 5 lines of at most 120 characters`);
    one.stamps = Object.fromEntries(one.notes.map((n) => [n, entry.notes[n]]));
  }
  for (const one of parsed.filter((it) => it.exit === "outdated")) one.stamps = Object.fromEntries(one.notes.map((n) => [n, entry.notes[n]]));
  return parsed;
}

/** Outdated is confirmed only when each note's file is no longer tracked; else a keep. Notes changed since the pack: null */
function prove(answer, item, tracked) {
  const notes = notesOf(item).filter((note) => answer.notes.includes(note.n));
  if (notes.length !== answer.notes.length || notes.some((note) => note.closed || note.hash !== answer.stamps[note.n])) return null;
  if (answer.exit === "outdated" && !(Array.isArray(tracked) && notes.every((note) => note.files[0] && !tracked.includes(note.files[0])))) return { ...answer, exit: "keep", unconfirmed: true, strength: 0 };
  return { ...answer, strength: 1 };
}
const labelOf = (answer, item) => {
  const notes = notesOf(item).filter((note) => answer.notes.includes(note.n)), file = notes[0]?.files[0] || "no file";
  return `${answer.exit}: ${answer.exit === "fix" ? `${answer.title} ` : ""}(${answer.notes.length} notes on ${file})`.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ");
};

/** The group applied inside the list change → { list, made } or a refusal; the story is made, its notes close as taken by it */
function apply(list, answer, { now, kinds, config }) {
  const item = list.items.find((one) => one.id === answer.id);
  if (answer.exit === "outdated") return { ...close(list, answer.id, answer.notes, "outdated", { now }), made: null };
  const text = notesOf(item).filter((note) => answer.notes.includes(note.n)).map((note) => `- #${item.id} note ${note.n}: ${note.text}`).join("\n").slice(0, 1800);
  const added = S.addStory(list, { title: answer.title, details: text, kind: "fix", doneWhen: answer.doneWhen }, { by: "you", now, kinds, config });
  if (added.error) return added;
  const closed = close(added.list, answer.id, answer.notes, `taken by #${added.item.id}`, { now });
  return closed.error ? closed : { ...closed, made: added.item.id };
}

/** One group taken back: the made story leaves the board (unchanged since), its notes reopen; → { list, restored, skipped } */
function undo(list, entry, stampOf, now) {
  const made = entry.made && list.items.find((one) => one.id === entry.made);
  if (entry.made && (!made || stampOf(made) !== entry.after)) return { list, skipped: `#${entry.made}: changed since apply` };
  let current = { ...list, items: list.items.filter((one) => one.id !== entry.made) };
  if (current.items.find((one) => one.id === entry.list)?.stage === "done") current = S.undoStory(current, entry.list, { now }).list;
  let at = 0;
  const reopen = (item) => ({ item: { ...item, log: item.log.map((one) => (one.type === "note" && entry.notes.includes(++at) && one.closed?.by === entry.by ? (({ closed, ...rest }) => rest)(one) : one)) } });
  return { list: S.withItem(current, entry.list, reopen, { now }).list, restored: `#${entry.list} notes ${entry.notes.join(", ")}` };
}

module.exports = { isPunch, notesOf, openNotes, punchList, punchTarget, showText, filed, related, close, run, dueNotes, packLines, packed, validate, prove, labelOf, apply, undo };
