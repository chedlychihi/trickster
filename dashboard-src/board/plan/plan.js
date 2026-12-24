import { WAITS } from "../../shared/pipeline.js";

export const segmentsOf = (done, all, next = false, size = Math.min(all, 24)) => Array.from({ length: size }, (_, at) => {
  const filled = all ? Math.round(done / all * size) : 0;
  return at < filled ? "green" : next && at === filled ? "blue" : null;
});

/** Local calendar days, including across daylight-saving changes. The original timestamp stays on hover. */
export function planDate(value, now = Date.now()) {
  const date = new Date(value), today = new Date(now);
  if (!value || !Number.isFinite(date.getTime())) return null;
  const day = (one) => Date.UTC(one.getFullYear(), one.getMonth(), one.getDate());
  const days = Math.floor((day(today) - day(date)) / 86400000);
  const relative = days === 0 ? `today ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : days === 1 ? "yesterday" : days > 1 && days < 7 ? `${days} days ago` : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return { relative, exact: date.toISOString() };
}

const NO_STAGE = ["todo", "inbox", "hold", "done"];
const NAMES = { look: "Look", merge: "Merge" }; // the columns' own names, shorter here

/** The bar's pieces: every column after To do, a project's own stages too */
export const stagesOf = (meta) => (meta.columns || []).filter((column) => !NO_STAGE.includes(column.id)).map(({ id, label }) => ({ id, label: NAMES[id] || label }));

/** The stories of Now, from the one record a story (`views`): somebody works on it, or its stage is past To do and it is not on hold.
 * Waiting for the owner first, then at work, then the rest; the newest change first in each */
export function nowRows(meta, rows) {
  const runs = new Map(); // the first agent of a story names its row, else its Codex job
  const run = (story, role, since, doingAt) => { if (story != null && !runs.has(story)) runs.set(story, { role, since, doingAt }); };
  for (const one of meta.agents || []) run(one.story, one.role, one.since, one.doingAt);
  for (const one of meta.codex || []) run(one.story, "codex", one.since);
  const asked = new Map((meta.status?.needsList || []).filter((one) => WAITS.includes(one.kind)).map((one) => [one.id, one.kind]));
  return rows.flatMap((row) => {
    const own = meta.views?.[row.id], fresh = own?.from === row.stage; // a row ahead of its record stands in its own stage
    const record = fresh ? own : {}, stage = fresh ? own.stage : row.stage, on = runs.get(row.id);
    if (!on && (record.hold || !stage || NO_STAGE.includes(stage))) return [];
    const asks = asked.get(row.id);
    return [{ row, record, stage, run: on, asks, rank: asks ? 0 : on || record.check?.state === "running" ? 1 : 2 }];
  }).sort((a, b) => a.rank - b.rank || String(b.row.updatedAt || "").localeCompare(String(a.row.updatedAt || "")));
}

/** Next: every story with a place, in its order, that stands in no other list of the Plan. "after #n" only while #n is open */
export function nextRows(meta, rows, now, drift = []) {
  const taken = new Set([...now.map((item) => item.row.id), ...drift.filter((item) => item.need.gap === "merged-not-done").map((item) => item.need.id)]);
  const open = new Set(rows.filter((row) => row.stage !== "done").map((row) => row.id));
  return rows.flatMap((row) => {
    const record = meta.views?.[row.id];
    if (!record?.place || record.stage !== "todo" || record.hold || taken.has(row.id)) return [];
    return [{ row, record, after: (row.after || []).map((entry) => entry.id).filter((id) => open.has(id)) }];
  }).sort((a, b) => a.record.place - b.record.place);
}
