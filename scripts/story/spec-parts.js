// A spec's parts (story #1164): the Parts table of an agreed spec with 2+ rows adds one task step per row (`steps`: one branch,
// one PR; no part stories, #1192). Tests: test/story/parts-as-stories.test.js.
const S = require("./stories");
const { iso } = require("./text");

/** One head paragraph, Done when before Goal; a Goal supplies only its first sentence, cut at a word. */
function doneWhenFromSpec(text) {
  const head = text.split(/^##(?:\s|$)/m)[0].split(/\r?\n/);
  const paragraph = (label) => {
    const at = head.findIndex((line) => line.startsWith(`${label}:`));
    if (at < 0) return "";
    const lines = [head[at].slice(label.length + 1)];
    for (const line of head.slice(at + 1)) {
      if (!line.trim() || /^[\w][\w -]*:/.test(line)) break;
      lines.push(line);
    }
    return require("./text").clean(lines.join(" "));
  };
  const explicit = paragraph("Done when");
  if (explicit) return explicit;
  const goal = paragraph("Goal");
  const sentence = /^.*?[.!?](?=\s|$)/.exec(goal)?.[0] || goal;
  if (sentence.length <= 120) return sentence;
  const space = sentence.lastIndexOf(" ", 119);
  return `${sentence.slice(0, space > 0 ? space : 119).trimEnd()}…`;
}

/** Read the current story under the list lock: typed or inherited lines win; the normal set checks validate a new one. */
function fillDoneWhen(store, list, id, text) {
  const item = list.items.find((one) => one.id === id);
  const line = item.doneWhen?.length ? "" : doneWhenFromSpec(text);
  if (!line) return { status: 200, list, item };
  const saved = S.setStory(list, String(id), { doneWhen: [line] }, { by: "claude", now: store.now(), kinds: store.kinds, config: store.config });
  return saved.error ? saved : { ...saved, doneWhen: saved.item.doneWhen[0] };
}

/** The step text prefix of a part: `Part A:` */
const PART = /^Part ([^\s:]+):/;
const partLetter = (step) => PART.exec(String(step.text))?.[1];
/** The one reading of named parts, letters or numbers (`A,B`, `1 2`): upper case, so compare with upper case */
const partNames = (text) => String(text ?? "").toUpperCase().match(/[A-Z0-9]+/g) || [];
const partSteps = (item) => (item.steps || []).filter((step) => !require("./steps").isFolded(step) && step.type === "task" && partLetter(step));

/** `parts n/m done` from the part steps of `item`, or null without any (story #1164 R5) */
function partsLine(item) {
  const steps = partSteps(item).filter((step) => !require("./steps").noTick(step));
  return steps.length ? `parts ${steps.filter((step) => step.done).length}/${steps.length} done` : null;
}

const CHANGED = "spec changed";
function reconciled(item, rows, now) {
  const { resolution } = require("./management");
  const mine = new Set(partSteps(item));
  return { ...item, steps: item.steps.map((step) => {
    const gone = step.resolution?.reason === CHANGED;
    if (!mine.has(step) || (step.resolution && step.resolution.kind !== "done" && !gone)) return step; // moved or dropped by hand
    const row = rows.find((one) => one.part === partLetter(step));
    if (!row) return gone ? step : { ...step, done: true, doneBy: "claude", doneAt: iso(now), resolution: resolution("dropped", { reason: CHANGED }, "claude", now) };
    const text = require("./text").clean(`Part ${row.part}: ${row.concern}`);
    if (!gone && text === step.text) return step;
    const { doneAt, doneBy, commit, resolution: old, ...open } = step;
    return { ...open, text, done: false, openedAt: iso(now) };
  }) };
}

/** The steps of `item` for the spec `{ text }`: one `Part <letter>: <concern>` task step per row, serving Done-when line 1,
 *  all or nothing (story #1164 R1, R2). A later yes reconciles them (#1192): a changed line is open again, a removed one ends
 *  as "spec changed" → { created: [letters], removed: [letters], steps: true } or { error } */
function steps(store, item, { text }) {
  const { sectionOf } = require("./spec-ready");
  const { MAX_OPEN, openSteps, changeStep } = require("./steps");
  const rows = require("./ready-check").partsOf(sectionOf(text, "Parts")) || [];
  const created = [];
  const done = store.change((list) => {
    created.length = 0;
    const filled = fillDoneWhen(store, list, item.id, text);
    if (filled.error) return filled;
    let own = filled.item;
    const lines = own.doneWhen || [];
    let saved = filled;
    if (rows.length && partSteps(own).length) {
      own = reconciled(own, rows, store.now());
      saved = { ...filled, list: { ...filled.list, items: filled.list.items.map((one) => (one.id === item.id ? own : one)) } };
    }
    if (rows.length < 2) return saved;
    if (!lines.length) return { error: `#${item.id}: set a Done-when line first (trickster story set ${item.id} --done-when "…"): each part step serves line 1` };
    const have = new Set(partSteps(own).map(partLetter));
    const missing = rows.filter((row) => !have.has(row.part));
    if (!missing.length) return saved;
    const open = openSteps(own.steps || []);
    if (open + missing.length > MAX_OPEN) return { status: 400, error: `${open} open steps plus ${missing.length} new part rows is over ${MAX_OPEN}, the most a story keeps: split the spec into more stories` };
    for (const row of missing) {
      const added = changeStep(own, { add: `Part ${row.part}: ${row.concern}`, serves: 1 }, { now: store.now(), by: "claude", lines });
      if (added.error) return added;
      own = added.item; created.push(row.part);
    }
    return { ...filled, list: { ...filled.list, items: filled.list.items.map((one) => (one.id === item.id ? own : one)) } };
  }, { why: `spec parts as steps ${item.id}` });
  if (done.error) return { error: `#${item.id}: the part steps were not added, the list is as it was: ${done.error}` };
  const kept = partSteps(store.read().items.find((one) => one.id === item.id)).map(partLetter);
  return { created, removed: kept.filter((letter) => !rows.some((row) => row.part === letter)), steps: true, quiet: rows.length < 2, doneWhen: done.doneWhen };
}

/** A night run holds a story as too big by its card's items, but never one with part steps: its parts are built one after the other (story #1164 R5) */
const heldBig = (item) => Boolean(item.route?.tooBig) && !partSteps(item).length;

module.exports = { heldBig, steps, partsLine, partSteps, partLetter, partNames };
