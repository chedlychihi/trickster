// Punch lists (#917 values 9 to 11): what a punch list is, its notes (a note's number is its
// place among the list's `note` log entries and never changes), `story show`, `story notes --for`. No new list is made (#1192):
// old ones are read and closed. Tests: test/*/list-notes*.test.js.
const S = require("./stories");
const { refused } = require("./text");

const DAY = 86400000;
const NOTE_FILE = /^(\S+): /;

/** The one rule: a story is a punch list by its kind or a title that starts with it, after an optional [tag] (a story that only mentions one is a story) */
const isPunch = (item) => item?.kind === "punch-list" || /^(?:\[[^\]]*\]\s*)?punch list\b/i.test(item?.title || "") || /^\[.*\]\s*.*slow and flaky/i.test(item?.title || "");

const fileIn = (text) => { const one = NOTE_FILE.exec(text)?.[1]; return one && /[/\\]|\.\w+$/.test(one) ? one : null; };

/** A punch list's notes: [{ n, text, at, from, files: [confirmed], proposed: [..], closed, hash }] (a note edited by hand keeps its number) */
function notesOf(item) {
  return (item.log || []).filter((entry) => entry.type === "note").map((entry, at) => {
    const given = Array.isArray(entry.files) ? entry.files.map((one) => (typeof one === "string" ? { path: one } : one)).filter((one) => one?.path) : null;
    const guess = given ? [] : [fileIn(entry.text)].filter(Boolean);
    return { n: at + 1, text: String(entry.text ?? ""), at: entry.at, from: entry.from, closed: entry.closed?.by,
      files: [...(given || []).filter((one) => !one.proposed).map((one) => one.path), ...guess], proposed: (given || []).filter((one) => one.proposed).map((one) => one.path) };
  });
}
const openNotes = (item) => notesOf(item).filter((note) => !note.closed);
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
  const barred = require("./waits").ownerRefusal(store, { env, cwd: process.cwd(), caller }, { agent: "Agents propose notes to take: the owner picks and the main conversation records it", away: "no note is taken" });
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

module.exports = { isPunch, notesOf, openNotes, punchTarget, showText, related, close, run };
