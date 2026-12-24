// Shared model rules for story management. Reads fill defaults without advancing the stale clock.
const { clean, iso, refused } = require("./text");
const { typedEntry, reportEntry, reportFields } = require("./log-types");
const defaults = (item) => ({ level: "story", milestone: null, doneWhen: [], log: [], touchedAt: item.updatedAt || item.addedAt || null, ...item });
const touch = (item, now) => ({ ...item, updatedAt: iso(now), touchedAt: iso(now) });

function applyFields(item, fields, config = {}) {
  if ("doneWhen" in fields) {
    const lines = Array.isArray(fields.doneWhen) ? fields.doneWhen : [fields.doneWhen];
    const max = config.stories?.doneWhenMax ?? 5;
    if (lines.length > max || lines.some((line) => typeof line !== "string" || !clean(line) || clean(line).length > 120)) {
      return refused(400, `Done when needs at most ${max} nonempty lines, each at most 120 characters`);
    }
    item.doneWhen = lines.map(clean);
  }
  if ("milestone" in fields) item.milestone = [null, "", "none"].includes(fields.milestone) ? null : clean(fields.milestone);
  return null;
}

function doneWhenGate(item, previous, stage) {
  if (previous.stage === "todo" && !["todo", "inbox", "done", "hold"].includes(stage) && !item.doneWhen?.length) {
    return refused(400, `#${item.id} needs Done when before leaving To do: trickster story set ${item.id} --done-when "…"`);
  }
  return null;
}

function openSteps(item) {
  const { isOpenStep, isFolded } = require("./steps");
  const open = (item.steps || []).filter(isOpenStep);
  const command = (step) => {
    const at = `${item.id}.${step.id}`;
    if (step.type === "question") return `trickster story answer ${at} "<answer>"`;
    if (isFolded(step)) return `trickster story step move ${at} --to <story>`;
    return `trickster story tick ${at} <commit>, or trickster story step move|drop ${at}`;
  };
  return open.length ? `#${item.id} has ${open.length} open steps (${open.map((step) => step.id).join(", ")}): ${open.map(command).join("; ")}` : null;
}

/** A merge's open steps when each is a report (#276): they stay as resolved steps, their text joins the log; else the item as it is */
function moveReports(item, by, now) {
  const { AGENT_REPORT, movedText } = require("./migrate-steps");
  const open = (item.steps || []).filter((step) => !step.done);
  if (!open.length || !open.every((step) => AGENT_REPORT.test(String(step.text).trim()))) return item;
  const log = open.flatMap((step) => (movedText(step).match(/[\s\S]{1,2000}/g) || []).map((text) => reportEntry(text, by, iso(now))));
  const moved = resolution("moved", { reason: "a report: moved to the story's log" }, by || "trickster", now);
  const steps = item.steps.map((step) => open.includes(step) ? { ...step, done: true, doneBy: moved.by, doneAt: moved.at, resolution: moved } : step);
  return { ...item, steps, log: [...(item.log || []), ...log] };
}

/** One typed entry on the story's log (log-types.js: its fields, its writers) → { item } or a refusal */
function logEntry(item, type, text, { by = "claude", now, fields = {}, cli = false, agent = false, kind } = {}) {
  const typed = typedEntry(type, text, fields, { by, now, cli, agent, kind });
  return typed.error ? typed : { item: touch({ ...item, log: [...(item.log || []), typed.entry] }, now) };
}

/** A tool's report on the log: `report` with the agent's role and verdict when its text names them, else a `note` */
const logReport = (item, text, options) => logEntry(item, reportFields(text) ? "report" : "note", text, { ...options, fields: { ...reportFields(text), plain: options?.plain }, kind: "report" });

const resolution = (kind, fields, by, now) => ({ kind, ...Object.fromEntries(["to", "pr", "reason", "until"].filter((key) => fields[key] !== undefined).map((key) => [key, fields[key]])), by, at: iso(now) });
const reports = (notes, by, at) => notes.flatMap((text) => String(text).match(/[\s\S]{1,2000}/g) || []).filter((text) => text.trim()).map((text) => reportEntry(text, by, at));
const event = (list, item, kind, data, { by = "you", now } = {}) => ({ status: 200, list, item, facts: [{ story: String(item.id), kind, by, ts: iso(now), data }] });
const validDate = (date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

function milestones(items) {
  const names = [...new Set(items.filter((item) => item.milestone).map((item) => item.milestone))];
  return names.map((name) => {
    const all = items.filter((item) => item.milestone === name);
    const done = all.filter((item) => item.stage === "done").length;
    return `${name}: ${done}/${all.length}${done === all.length ? " done" : ""}`;
  }).join("\n") || "No milestones";
}

module.exports = { defaults, touch, applyFields, doneWhenGate, openSteps, moveReports, logEntry, logReport, resolution, reports, event, validDate, milestones };
