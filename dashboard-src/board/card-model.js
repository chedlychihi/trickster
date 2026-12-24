// What a card says of its story (docs/specs/board-cards.md, "The card, top to bottom" and "States"; #965), read from the server's
// record (`meta.views`) and the row; Quick look says the same words. Pure, plain data: nothing is counted a second way, and what
// cannot be known is left out.
import { titleOf } from "../shared/title.js";
import { ago, plural, quietFor, span } from "../shared/words.js";

const MINUTE = 60000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const upper = (word) => word.charAt(0).toUpperCase() + word.slice(1);
export const toneOfRole = (role) => (/reviewer$/.test(role) ? "violet" : role === "builder" ? "blue" : role === "codex" ? "green" : "grey");

export const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;

/** "2026-12-28" → "28 Dec" */
const dayOf = (day) => { const [, month, date] = /^\d{4}-(\d\d)-(\d\d)/.exec(String(day)) || []; return month ? `${Number(date)} ${MONTHS[month - 1]}` : ""; };

/** The entry of the one needs list that waits for the owner; a check and a drift are none */
export const needOf = (meta, id) => (meta.status?.needsList || []).find((one) => one.id === id && !["check", "drift"].includes(one.kind));

/** { title, text }: what is asked, in full; `askOf` is the Needs-you texts' own, handed in by Board.jsx */
export function askedOf(need, row, askOf) {
  return { title: ["question", "blocker", "round cap"].includes(need.kind) ? "Waits for your answer" : need.kind === "merge" ? "Waits for your merge" : need.kind === "look" ? "Waits for your look" : "Waits for you", text: askOf({ need, row }) };
}

/** Who works on the story: agents, then Codex */
export function workersOf(meta, id, now = Date.now()) {
  const list = [...(meta.agents || []), ...(meta.codex || []).map((job) => ({ role: "codex", story: job.story, since: job.since }))];
  return list.filter((one) => one.story === id).map((one) => {
    const quiet = quietFor(one.doingAt, meta.quietMinutes, now), ran = now - Date.parse(one.since);
    const time = quiet !== null ? `quiet for ${quiet} min` : !Number.isFinite(ran) ? "" : one.usual ? `${Math.floor(ran / MINUTE)} of ~${Math.round(one.usual / 60)} min` : span(ran);
    return { role: upper(String(one.role)), tone: toneOfRole(one.role), time, quiet: quiet !== null };
  });
}

/** The one check line of a story: { lines, pieces, passed }, or null when there is nothing true to say. `busy`: somebody works on it */
export function checkOf(record, column, busy) {
  const check = record.check, merging = Boolean(record.merging);
  const queued = (lines) => (merging ? [...lines, "Merge is queued"] : lines);
  const waits = [record.open && `${plural(record.open, "step")} still open`, record.lows && `${plural(record.lows, "low")} unanswered`].filter(Boolean).join(", ");
  if (!check) return merging || waits ? { lines: queued(waits ? [waits] : []), pieces: [] } : null;
  const { state, done, all, failed, part } = check;
  if (state === "passed") {
    const line = merging ? "Passed, merge is queued" : column !== "merge" ? "Passed" : waits ? `Passed, ${waits}` : busy ? "Passed" : "Passed, waits for your merge";
    return { lines: [line], pieces: ["green"], passed: true };
  }
  // one piece a part, at most 10: passed green, then the failed red or the one running blue
  const size = Math.min(all || 1, 10), share = (n) => (all ? Math.round((n / all) * size) : 0);
  const green = share(done || 0), red = state === "failed" ? Math.max(1, share(failed || 0)) : 0;
  const pieces = Array.from({ length: size }, (_, at) => (at < green ? "green" : at < green + red ? "red" : state === "running" && at === green ? "blue" : null));
  const line = state === "failed"
    ? `${all && failed ? `${failed} of ${all} failed` : "Failed"}${part ? `: ${part}` : ""}`
    : `${all ? `${done} of ${all} passed` : "Running"}${part ? `, now: ${part}` : ""}`;
  return { lines: queued(waits ? [line, waits] : [line]), pieces, failed: state === "failed" };
}

/** Why it is on hold: the open story it waits for, else the reason; the day apart, it is never cut */
export function reasonOf(row, rows) {
  const open = (row.after || []).map((one) => rows[one.id]).find((one) => one && one.stage !== "done");
  const text = open ? `Waits for #${open.id}: ${titleOf(open)}` : row.hold?.reason || "On hold, no reason given";
  const until = dayOf(row.hold?.until), ask = dayOf(row.hold?.ask);
  return { text, day: until ? `until ${until}` : ask ? `ask again ${ask}` : "" };
}

/** The newest picture first; one without a time: the last added first */
export const picturesOf = (row) => [...(row.pictures || [])].reverse().sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0))
  .map((one) => ({ name: one.label || one.name, src: `/api/pictures/${encodeURIComponent(one.name)}` }));

const pieces = (done, all, tone) => {
  const size = Math.min(all, 10), filled = Math.round((done / all) * size);
  return Array.from({ length: size }, (_, at) => (at < filled ? "green" : tone && at === filled ? tone : null));
};

/** Everything a card shows of `row` in `column`; `tone`: "red", "quiet", "work" or null (data.js) */
export function cardOf({ meta, rows, askOf }, row, column, tone, clock) {
  const record = meta.views?.[row.id] || {}, held = row.stage === "hold";
  const workers = workersOf(meta, row.id), busy = workers.length > 0, moving = Boolean(tone);
  const need = needOf(meta, row.id), asked = need && askedOf(need, row, askOf);
  // passed in Merge with nobody on it and nothing to tick: the steps are done with
  const settled = column === "merge" && record.check?.state === "passed" && !busy && !record.open;
  const steps = record.steps, parts = record.parts || [], openPart = parts.some((part) => !part.done);
  const onlyParts = Boolean(steps && openPart && parts.length === steps.all);
  const stepsShown = steps && !settled && !(held && !busy);
  const bar = stepsShown ? { pieces: pieces(steps.done, steps.all, tone === "quiet" ? "amber" : tone === "work" ? "blue" : null), count: `${steps.done} of ${steps.all} ${steps.all === 1 ? "step" : "steps"}`, next: steps.next || "" } : null;
  const facts = [
    row.link?.pr && (moving || ["checks", "look", "merge"].includes(column)) && { text: `PR ${row.link.pr}` },
    row.route?.path === "risky" && { text: "security", tip: [].concat(row.route.why || []).join(", ") },
    column === "spec" && !row.agreed && { text: "Spec not agreed yet", sign: "spec" },
    record.testsAt && column === "tests" && { text: `Tests written ${ago(record.testsAt, clock)}`, sign: "tests" },
  ].filter(Boolean);
  const pictures = picturesOf(row), place = record.place;
  return {
    edge: column !== "todo" ? column : record.place ? "plan" : undefined, // the left edge's colour while nobody is on it (card.css)
    id: row.id, title: row.short || row.title, full: row.title, /* the style cuts it at two lines */ tone, hold: held && !moving,
    need: asked ? `${asked.title}: ${asked.text}` : "",
    track: record.track?.name || "",
    place: place && !moving && !held && column !== "inbox" ? { n: place, word: place === 1 ? "Next" : ordinal(place) } : null,
    held: held && !moving && steps ? plural(steps.all, "step") : "",
    facts,
    picture: pictures.length ? { ...pictures[0], count: `1 of ${pictures.length}` } : null,
    workers,
    check: checkOf(record, column, busy),
    reason: held ? reasonOf(row, rows) : null,
    steps: onlyParts ? null : bar,
    partsBar: onlyParts && bar ? { ...bar, count: "", next: (parts.find((part) => !part.done)).text } : null,
    parts: openPart ? { list: parts, done: parts.filter((part) => part.done).length } : null,
  };
}
