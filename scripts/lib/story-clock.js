// Story time (#1178): one clock and one set of words for the window and the merge line.
const MINUTE = 60000;
const measured = (value) => Number.isFinite(value) && value >= 0;
const date = (value) => Date.parse(value);
const duration = (value, unit) => {
  if (unit === 1000) return `${value} s`;
  const hours = Math.floor(value / 60), minutes = value % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(" ") || "0 min";
};

function waits(facts, end, kind) {
  const sorted = facts.map((fact) => ({ kind: fact.kind, at: date(fact.ts) }))
    .filter((fact) => Number.isFinite(fact.at) && fact.at <= end).sort((a, b) => a.at - b.at);
  const intervals = [];
  let yes = null, built = null, merged = end;
  for (const fact of sorted.reverse()) {
    if (fact.kind === "spec-agreed") yes = fact.at;
    if (["tests-written", "built"].includes(fact.kind)) built = fact.at;
    if (fact.kind === "merged") merged = fact.at;
    if (fact.kind === "shipped") intervals.push([fact.at, merged, 2]);
    if (fact.kind === "critiqued" && (yes !== null || kind === "since")) intervals.push([fact.at, yes ?? built ?? end, 1]);
  }
  return intervals;
}

function partition(intervals, start, end) {
  const events = [[start, 3, 0], [end, 3, 0]], active = [0, 0, 0], amounts = [0, 0, 0, 0];
  for (const [from, to, kind] of intervals) {
    const left = Math.max(start, from), right = Math.min(end, to);
    if (right <= left) continue;
    events.push([left, kind, 1], [right, kind, -1]);
  }
  events.sort((a, b) => a[0] - b[0]);
  let previous = start;
  for (const [at, kind, change] of events) {
    const first = active.findIndex((count) => count > 0);
    amounts[first < 0 ? 3 : first] += at - previous;
    if (kind < 3) active[kind] += change;
    previous = at;
  }
  for (const kind of [1, 2]) if (amounts[kind] < MINUTE) {
    amounts[3] += amounts[kind];
    amounts[kind] = 0;
  }
  return amounts;
}

function wording(amounts) {
  const elapsed = amounts.reduce((sum, one) => sum + one, 0), unit = elapsed < MINUTE ? 1000 : MINUTE;
  const rounded = amounts.map((one) => Math.floor(one / unit));
  // Give the rounding remainder to the largest fractions so the printed parts still add up.
  const order = amounts.map((one, kind) => ({ kind, fraction: one / unit - rounded[kind] })).sort((a, b) => b.fraction - a.fraction);
  const remaining = Math.round(elapsed / unit) - rounded.reduce((sum, one) => sum + one, 0);
  for (let i = 0; i < remaining; i += 1) rounded[order[i].kind] += 1;
  const show = (value) => duration(value, unit), parts = [];
  if (rounded[0]) parts.push(`worked ${show(rounded[0])}`);
  const waiting = [1, 2].filter((kind) => rounded[kind]).sort((a, b) => amounts[b] - amounts[a]);
  const reasons = waiting.map((kind) => `${show(rounded[kind])} ${kind === 1 ? "for a yes on its spec" : "for its merge"}`);
  if (waiting.length) parts.push(`waited ${waiting.length === 1 ? reasons[0] : `${show(rounded[1] + rounded[2])}: ${reasons.join(", ")}`}`);
  return { total: show(Math.round(elapsed / unit)), parts: `${parts.join(", ")}${rounded[3] ? `${parts.length ? "; " : ""}${show(rounded[3])} no agent at work` : ""}` };
}

function clockWords({ done = [], running = [], facts = [], end = Date.now(), kind = "since" } = {}) {
  const work = [];
  let untimed = 0;
  for (const row of done) {
    if (!["agent", "codex"].includes(row.kind)) continue;
    const to = date(row.at), from = Number.isFinite(date(row.startedAt)) ? date(row.startedAt) : to - row.seconds * 1000;
    if (!measured(row.seconds) || !Number.isFinite(from) || !Number.isFinite(to) || to < from) { untimed += 1; continue; }
    if (from <= end) work.push([from, to, 0]);
  }
  for (const row of running) {
    const from = date(row.startedAt ?? row.since);
    if (!Number.isFinite(from)) { untimed += 1; continue; }
    if (from <= end) work.push([from, end, 0]);
  }
  if (!work.length || !Number.isFinite(end)) return { seconds: null, total: null, parts: "", sentence: "", untimed };
  const start = Math.min(...work.map(([from]) => from));
  const amounts = partition([...work, ...waits(facts, end, kind)], start, end);
  const closed = kind === "closed", words = wording(closed ? [amounts[0], 0, 0, 0] : amounts);
  const sentence = closed ? words.parts : `${words.total} ${kind === "merged" ? "from start to merge" : "since the start"}${words.parts ? `: ${words.parts}` : ""}`;
  return { seconds: closed ? null : Math.max(0, Math.round((end - start) / 1000)), ...words, sentence: sentence ? `${sentence}.` : "", untimed };
}

module.exports = { clockWords };
