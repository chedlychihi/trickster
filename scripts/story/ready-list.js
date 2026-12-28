// `trickster story orchestrate --ready` (#1318, docs/specs/night-start.md, "The list"): one row per open story above the
// line, first match wins. No rule of its own: the reasons come from assess, readRefusal, startsOf, heldBig and needsTests.
// Reads only, no agent, no GitHub call. Tests: test/story/ready-list.test.js, test/story/ready-list-night.test.js.
const { aboveLine } = require("./one-list");
const { assess, readRefusal, riskyHeld, firstRound } = require("./spec-ready");
const { startsOf } = require("./next-start");
const { heldBig } = require("./spec-parts");
const { needsTests } = require("./cards");
const { openProposals } = require("./needs-you");
const { mergedOf, shortName } = require("./planner");
const { oneLine } = require("./text");
const Facts = require("./facts");
const { mergedStories } = require("./recap");
const { endOf } = require("./night-status");
const { get, nightOn } = require("../lib/switches");

/** The line an accepted night phrase and `work --away` add */
const PREPARATION = 'Preparation (read `trickster rule skill:orchestrate/preparation`). Before the night phrase: first questions of every planned story, then specs and critiques, then ONE answer session. After the phrase: 1. run `trickster story orchestrate --ready` and show it. 2. ask only what is still open, in one plain message (never the question tool), each with a recommendation; the night\'s four questions join that message. 3. start what is ready at once, and the spec and critic of the "spec first" rows. 4. start a 10-minute timer; when the answer session ends, the recommended answers are taken (in a night run screens too), never for a first round that was not answered and never for loosening a safety check. 5. a list already shown in this conversation: only take the new end time.';

const STARTED = ["tests", "building", "checks", "look", "merge"];
const GROUPS = ["ready", "needs your answer", "spec first", "running", "goes on", "left out"];
const plain = (line) => oneLine(String(line).split("\n")[0].replace(/^#\d+: (?:the spec is not ready: )?/, "")).slice(0, 160);

const WAITS = "questions wait for you"; // #1406: no first round yet

/** → [group, row text] for one story; `wait` is startsOf's reason, if any */
function rowOf(store, item, wait) {
  const hold = item.hold || item.stage === "hold";
  if (hold) return ["left out", "left out: on hold"];
  const started = item.agent || STARTED.includes(item.stage); // work under way is never left out
  const held = started ? null : riskyHeld(store, item, { always: true });
  const why = held === "risky route" ? held : heldBig(item) ? "too big" : ""; // #1289: in a night run its spec decides
  const out = !started && why ? `left out: ${why}` : "";
  // both reasons: an answer does not make a left-out story one to start
  const ask = (what) => ["needs your answer", `needs your answer: ${oneLine(what).slice(0, 160)}${out ? `; ${out}` : ""}`];
  if (item.needs) return ask(item.needs);
  const proposal = openProposals(item)[0];
  if (proposal) return ask(proposal.text);
  if (out) return ["left out", out];
  const unattended = require("./round-cap").unattendedSince(store.root, store.config) !== null;
  if (unattended && !started && firstRound(store, item, { night: true })) return ask(WAITS);
  let spec, unread;
  try {
    spec = assess(store, item, { readOnly: true });
    unread = spec.line ? null : readRefusal(store, item);
  } catch (error) { spec = { line: `the spec check failed (${error.message})` }; } // never `ready` on an error
  if (["no-owner", "values-changed"].includes(spec.reason)) return ask(spec.file);
  if (item.agent) return ["running", "running"];
  if (STARTED.includes(item.stage)) return ["goes on", `goes on: ${item.stage}`];
  if (["no-spec", "no-critic"].includes(spec.reason)) return !unattended && firstRound(store, item, { night: false }) ? ask(WAITS) : ["spec first", "trickster writes its spec first"];
  const finish = (line) => ["spec first", `trickster finishes its spec first: ${plain(line)}`];
  if (spec.line) return finish(spec.line);
  if (held) return ask(held);
  if (unread) return finish(unread);
  const after = /^(?:waits for|shares .* with) (#\d+(?:, #\d+)*)$/.exec(wait || "");
  if (after) return ["ready", `ready, starts after ${after[1]}`];
  if (wait === "all places taken") return ["ready", "ready, waits for a place"];
  return ["ready", needsTests(item, store.config) ? "ready" : "ready, no spec needed"];
}

/** The owner's words behind a marked, not-started story, so a wrong record is seen */
function wordsOf(item) {
  const mark = !item.agent && !STARTED.includes(item.stage) && (item.log || []).findLast((entry) => entry.type === "decision" && entry.firstRound);
  return mark ? `; your words: "${oneLine(mark.source).slice(0, 80)}"` : "";
}

/** The middle throughput of the last five measured nights, excluding today */
function usualNight(store, minutes, now) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const days = new Map();
  for (const { at } of mergedStories(store)) {
    const date = new Date(at);
    const time = date.getHours() * 60 + date.getMinutes();
    const day = date.setHours(0, 0, 0, 0);
    if (day >= today || time >= minutes) continue;
    days.set(day, (days.get(day) || 0) + 1);
  }
  const counts = [...days].sort(([a], [b]) => b - a).slice(0, 5).map(([, count]) => count).sort((a, b) => a - b);
  if (!counts.length) return { count: 12, measured: false };
  const middle = Math.floor(counts.length / 2);
  return { count: Math.floor((counts[middle] + counts[Math.floor((counts.length - 1) / 2)]) / 2), measured: true };
}

/** The rows in line order, the usual night, then the counts */
function lines(store) {
  const now = store.now();
  const night = nightOn(store.root, now) ? get(store.root, "nightRun").entry : null;
  const [hours, mins] = (night?.value || store.config.modes.morning).split(":").map(Number);
  const minutes = hours * 60 + mins || 24 * 60; // midnight ends a full day, never a zero-hour night
  const usual = usualNight(store, minutes, now);
  const end = night ? endOf(night.value, Date.parse(night.at)) : null;
  const list = store.read();
  const merged = new Set(mergedOf(list, Facts.readFacts(store.factsFile).facts, store.clone()).map((one) => one.id));
  // an empty `ready`: without it a list with no line has no blocked rows, and every row would read ready
  // all `agreed`: assess judges the specs, and startsOf says "no agreed spec" before it looks at files and places
  const judged = { ...list, items: list.items.map((item) => ({ ...item, agreed: true })) };
  const waits = new Map(startsOf(judged, { store, ready: new Set() }).blocked.map(({ item, reason }) => [item.id, reason]));
  const rows = aboveLine(list).filter((item) => item.stage !== "done" && !item.inbox && !merged.has(item.id))
    .map((item) => [item, rowOf(store, item, waits.get(item.id))]);
  const counts = GROUPS.map((group) => [group, rows.filter(([, row]) => row[0] === group).length]).filter(([group, count]) => count || group === "ready");
  const ready = counts.find(([group]) => group === "ready")[1];
  let position = 0;
  const timed = (row) => {
    if (!night || row[0] !== "ready") return row[1];
    const at = now + ++position * minutes * 60000 / usual.count;
    const plan = at > end - 30 * 60000 ? "spare" : `done about ${new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
    return row[1].replace(/^ready\b/, `ready, ${plan}`);
  };
  return [...rows.map(([item, row]) => `#${item.id} (${oneLine(shortName(item.title))}): ${timed(row)}${wordsOf(item)}`),
    `A usual night merges ${usual.count}${usual.measured ? "" : " (default: no night measured)"}: ${ready} ready, ${Math.max(0, usual.count - ready)} short`,
    `${rows.length} above the line: ${counts.map(([group, count]) => `${count} ${group}`).join(", ")}`];
}

module.exports = { lines, rowOf, PREPARATION };
