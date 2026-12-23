// A spec's parts (story #1164): `story spec-ready <id> --agreed|--unattended` on a spec whose `## Parts` table has 2+ rows adds one task step
// per row (`steps`: one branch, one PR); with `--split` (the owner's yes) `create` (story #993) files one child story per row after the first
// (row A is the story's own PR) in one atomic save, the parent made main. The marker is the line `Part: <spec path> <letter>` in the child's text; a rerun matches by parent plus
// letter, so a renamed spec makes nothing twice. `stageWithParts`: the parent's stage once part A merged. Tests: test/story/parts-as-stories.test.js.
const S = require("./stories");
const Links = require("./links");
const { event } = require("./management");
const { shortOf } = require("./short");
const { iso } = require("./text");

const letterOf = (child) => /^Part: \S+ (\S+)[^\S\n]*$/m.exec(String(child.details || ""))?.[1];

/** A parent's stage: its own until part A (its own PR) merged, then its children's (Done only when all are) */
function stageWithParts(item, items) {
  const own = item.stage; // a reopened parent keeps its own stage (story #1164 R8): its old PR no longer closes it
  if (item.level !== "main" || own !== "done" ||(item.resolution && !item.resolution.merged)) return own;
  // an Inbox part keeps it open (story-pipeline R3), without showing the parent as an Inbox idea
  return Links.groupStage(Links.childrenOf(items, item.id).map((one) => (one.stage === "inbox" ? { ...one, stage: one.resolution ? "done" : "todo" } : one))) || own;
}

/** Whether a parent takes its own card, brief and agent: it has work of its own or a part child, and its PR (part A) is not merged, or it was reopened over that PR */
const ownCard = (children, item, view) => (require("./mains").ownWork(item) || children.some((one) => letterOf(one))) && !item.resolution && (view?.prs?.[item.link?.pr]?.state !== "MERGED" || item.reopenedPr === item.link.pr);

/** What `ship --story <parent>` says once part A is out: `parts 1/3 merged, open: #2, #3` (part A counts, as shipped), or null without an open child */
function shipLine(items, id) {
  const kids = Links.childrenOf(items, id), open = kids.filter((one) => one.stage !== "done");
  return open.length ? `parts ${kids.length + 1 - open.length}/${kids.length + 1} merged, open: ${open.map((one) => `#${one.id}`).join(", ")}` : null;
}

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
  const parent = list.items.find((one) => one.id === item.parent);
  const line = item.doneWhen?.length || parent?.doneWhen?.length ? "" : doneWhenFromSpec(text);
  if (!line) return { status: 200, list, item };
  const saved = S.setStory(list, String(id), { doneWhen: [line] }, { by: "claude", now: store.now(), kinds: store.kinds, config: store.config });
  return saved.error ? saved : { ...saved, doneWhen: saved.item.doneWhen[0] };
}

/** The parts of `item` for the spec { key, text } → { created: [ids], removed: [letters] } or { error } (nothing written then) */
function create(store, item, { key, text }) {
  const { sectionOf } = require("./spec-ready");
  const rows = require("./ready-check").partsOf(sectionOf(text, "Parts")) || [];
  if (rows.length >= 2 && item.parent) return { error: `#${item.id} is a sub-story of #${item.parent}: one level only, a part spec belongs on the main story` };
  const touches = (sectionOf(text, "Touches") || "").trim();
  const targets = /^Targets:[^\n]*(?:\n[ \t]+[^\n]+)*/m.exec(text)?.[0];
  const created = [];
  const letter = (child) => letterOf(store.whole(child)); // a reopened story's done parts may stand archived (#1175)
  const letters = () => store.read().items.filter((one) => one.parent === item.id).map(letter);
  const done = store.change((list) => {
    created.length = 0;
    const filled = fillDoneWhen(store, list, item.id, text);
    if (filled.error) return filled;
    const have = new Map(list.items.filter((one) => one.parent === item.id).map((one) => [letter(one), one]));
    let next = filled.list;
    for (const row of rows.slice(1).filter((one) => !have.has(one.part))) {
      const details = [`Part: ${key} ${row.part}`, `Part ${row.part} of ${key}: ${row.concern}`, ...(touches ? ["", "Touches:", touches] : []), ...(targets ? ["", targets] : [])].join("\n");
      const added = S.addStory(next, { title: `${shortOf(item)}, part ${row.part}: ${row.concern}`, details, kind: item.kind, parent: item.id }, { by: "claude", now: store.now(), kinds: store.kinds, config: store.config });
      if (added.error) return added;
      next = added.list; created.push(added.item.id);
    }
    const parent = next.items.find((one) => one.id === item.id);
    const result = created.length && parent.level !== "main" ? event(next, parent, "main-added", { title: parent.title }, { by: "claude", now: store.now() }) : { status: 200, list: next };
    return { ...result, doneWhen: filled.doneWhen };
  }, { why: `spec ${key}` });
  if (done.error) return { error: `#${item.id}: the parts were not made, the list is as it was: ${done.error}` };
  return { created, removed: letters().filter((letter) => letter && !rows.some((row) => row.part === letter)), quiet: rows.length < 2, doneWhen: done.doneWhen };
}

/** The step text prefix of a part: `Part A:` */
const PART = /^Part ([^\s:]+):/;
const partLetter = (step) => PART.exec(String(step.text))?.[1];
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
    return { ...open, text, done: false };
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
    const lines = own.doneWhen?.length ? own.doneWhen : list.items.find((one) => one.id === own.parent)?.doneWhen || [];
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
    if (open + missing.length > MAX_OPEN) return { status: 400, error: `${open} open steps plus ${missing.length} new part rows is over ${MAX_OPEN}, the most a story keeps: split the spec into main stories` };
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

module.exports = { heldBig, create, steps, stageWithParts, shipLine, ownCard, partsLine, partSteps };
