// The story list as pure functions (spec Flow 4: a story is added, then moves through its stages): a list is
// { version, next, items, foreign }, a story { id, title, details, kind, needs, agent, link, steps, … } (its stage is derived by
// stageOf and only read: store.js adds it, never saves it); every change returns { status, list, item } or a refusal { status, error } and nothing is written here (store.js saves).
// A field this version does not know is kept as it was. Tests: test/story/phase3-stories.test.js.
const { KINDS, kindOf, groupOf, sortedGroup, isTag, storedStage } = require("./stages");
const { MAX_TITLE, MAX_STEP, MAX_DETAILS, clean, iso, titleFromText, refused } = require("./text");
const links = require("./links");
const extras = require("./extras");
const { ruleFor } = require("./rules");
const management = require("./management");
const criteria = require("./criteria");
const { changeStep, tooLong, tooMany, MAX_OPEN } = require("./steps");

const FORMAT = 3; // the newest list format this package writes (3: typed steps and log entries, #313)
const { SIZES } = criteria;
const MAX_AGENT = 40, BY = ["claude", "you"];
const SETTABLE = ["inbox", "todo", "hold", "done"]; // the stages a typed change can reach: flags and a resolution; the rest follow the branch and the PR

const emptyList = () => ({ version: FORMAT, next: 1, items: [], foreign: [] });
const flag = (value, max) => { const text = clean(value); return text && text.toLowerCase() !== "none" ? text.slice(0, max) : null; }; // a Needs you text or an agent's role: null, "" and "none" clear it
const cleanDetails = (text) => String(text ?? "").replace(/\r\n/g, "\n").trim();

/** A list as stored, checked: stories with an id, their steps and next step number, the next id past every id */
function normalize(raw, { kinds = [] } = {}) {
  if (!raw || !Array.isArray(raw.items)) return emptyList();
  const items = raw.items.filter((item) => item && Number.isInteger(item.id)).map(({ stage: stored, ...item }) => {
    const old = storedStage(stored, item); // a list the format-8 migration has not seen: read, never saved (store.js strips it)
    const steps = (Array.isArray(item.steps) ? item.steps : []).filter((step) => step && Number.isInteger(step.id) && typeof step.text === "string").map((step) => ({ ...step, done: Boolean(step.done) }));
    return {
      ...management.defaults(item), ...old, title: String(item.title || `#${item.id}`), details: String(item.details || ""), kind: typeof item.kind === "string" && item.kind ? item.kind : kindOf(item, kinds),
      needs: item.needs || null, agent: item.agent || null, link: item.link && (item.link.pr || item.link.branch || item.link.storyBranch) ? item.link : null, steps,
      nextStep: Math.max(Number.isInteger(item.nextStep) ? item.nextStep : 1, ...steps.map((step) => step.id + 1)), order: Number.isFinite(item.order) ? item.order : item.id,
    };
  });
  return { ...raw, version: raw.version ?? FORMAT, next: Math.max(Number.isInteger(raw.next) ? raw.next : 1, ...items.map((item) => item.id + 1)), items, foreign: Array.isArray(raw.foreign) ? raw.foreign : [] };
}

/** The story a ref names: its number ("7", "#7", 7) → { item } or a refusal; an archived one with its texts */
function find(list, ref) {
  const text = String(ref ?? "").trim();
  if (!/^#?\d+$/.test(text)) return refused(400, `A story is its number, not "${text}"`);
  const item = list.items.find((entry) => entry.id === Number(text.replace("#", "")));
  return item ? { item: require("./archive").whole(item) } : refused(404, `No story #${text.replace("#", "")}`);
}

const { moveTo } = require("./moves"); // a move logged with its from and before (moves.js)

const lastOrder = (list) => Math.max(0, ...list.items.map((item) => item.order || 0));

// A link from { pr, branch }: { link } or a refusal; neither given: the current one
function linkFrom(fields, current = null) {
  if (!("pr" in fields) && !("branch" in fields)) return { link: current };
  const none = (value) => value === null || value === undefined || value === "" || value === "none";
  const pr = "pr" in fields ? (none(fields.pr) ? null : Number(String(fields.pr).replace("#", ""))) : current?.pr ?? null;
  if (pr !== null && (!Number.isInteger(pr) || pr <= 0)) return refused(400, "A PR is its number");
  const branch = "branch" in fields ? (none(fields.branch) ? null : clean(fields.branch)) : current?.branch ?? null;
  if (branch !== null && !/^[\w./-]+$/.test(branch)) return refused(400, "A branch name only");
  return { link: pr === null && !branch && !current?.storyBranch ? null : { ...(current?.storyBranch ? { storyBranch: current.storyBranch } : {}), pr, branch } };
}

/** The fields add and set share, put on `item` (a copy); a refusal, else null (kinds: the project's own) */
function applyFields(list, item, fields, kinds = [], config = {}, move = false) {
  const managementError = management.applyFields(item, fields, config) || criteria.applyFields(item, fields) || require("./short").applyShort(item, fields); if (managementError) return managementError;
  if ("title" in fields) {
    const title = clean(fields.title);
    if (!title) return refused(400, "Write the story first");
    if (title.length > MAX_TITLE) return refused(400, `A title is ${MAX_TITLE} characters at most (the rest goes in its details)`);
    item.title = title;
  }
  if ("details" in fields) {
    const details = cleanDetails(fields.details);
    if (details.length > MAX_DETAILS) return refused(400, `Details are ${MAX_DETAILS} characters at most`);
    item.details = details;
  }
  if ("kind" in fields) {
    const known = [...KINDS, ...kinds.map((one) => one.name)];
    if (!known.includes(fields.kind)) return refused(400, `A kind is one of: ${known.join(", ")}`);
    item.kind = fields.kind;
  }
  if ("needs" in fields) {
    // its lines kept (the panel's Edit Undo puts a needs text back byte for byte)
    const needs = cleanDetails(fields.needs);
    if (needs.length > MAX_STEP) return refused(400, `A needs text is ${MAX_STEP} characters at most`);
    item.needs = needs && needs.toLowerCase() !== "none" ? needs : null;
  }
  if ("agent" in fields) {
    const agent = flag(fields.agent, MAX_AGENT);
    if (agent !== item.agent) item.agentAt = agent ? item.updatedAt : null;
    item.agent = agent;
  }
  if ("tag" in fields) {
    const tag = String(fields.tag ?? "").trim();
    if (!tag || tag === "none") delete item.tag;
    else if (isTag(tag)) item.tag = tag;
    else return refused(400, "A work tag is one word: lowercase letters, digits and - (research, ui-tests), or none");
  }
  if ("storyBranch" in fields) {
    if (!["on", "off", "auto"].includes(fields.storyBranch)) return refused(400, "--story-branch is on, off or auto");
    if (fields.storyBranch === "auto") delete item.storyBranch; else item.storyBranch = fields.storyBranch;
  }
  if ("release" in fields) {
    if (fields.release === "none" || fields.release === null) delete item.release;
    else if (extras.PRIORITIES.includes(fields.release)) item.release = fields.release;
    else return refused(400, `A release priority is one of: ${extras.PRIORITIES.join(", ")} (or none)`);
  }
  const linked = linkFrom(fields, item.link); if (linked.error) return linked;
  const conflict = links.samePr(item, linked.link || { pr: null, branch: null }, list.view, { asked: "pr" in fields, items: list.items });
  if (conflict && !move) return refused(409, conflict); // move: typed-set allowed an unpushed branch to move (#887)
  if (JSON.stringify(linked.link) !== JSON.stringify(item.link)) item.linkedAt = linked.link ? item.updatedAt : null;
  const fresh = item.reopenedPr && item.reopenedPr === item.link?.pr && linked.link && linked.link.pr !== item.link.pr && !("branch" in fields); // a new PR on a reopened story leaves the old merged branch
  item.link = fresh ? { ...linked.link, branch: null } : linked.link;
  if ("parent" in fields) {
    const parent = links.parentFrom(list.items, item.id, fields.parent);
    if (parent.error) return parent;
    if (parent.parent) item.parent = parent.parent; else delete item.parent;
  }
  if ("after" in fields) {
    const after = links.parseAfter(list, item.id, fields.after, item.after);
    if (after.error) return after;
    item.after = after.after;
  }
  return extras.applyBrief(item, fields);
}

/** The list with `item` put in (or replaced), its waits settled and the story rules checked against `previous` */
function saved(list, item, previous, now) {
  item = management.touch(item, now);
  const items = previous ? list.items.map((entry) => (entry.id === item.id ? item : entry)) : [...list.items, item];
  const next = links.settle({ ...list, items }, now);
  const rule = ruleFor(item, previous, next);
  if (rule) return refused(409, rule.startsWith(`#${item.id} has `) ? rule : `#${item.id}: ${rule}`);
  return { status: 200, list: next, item: next.items.find((entry) => entry.id === item.id) };
}

/** A new story from { title | text, details, kind, stage, needs, agent, pr, branch, steps, parent, after, tag, … } */
function addStory(list, fields = {}, { by = "claude", now, kinds = [], config = {} } = {}) {
  const given = typeof fields === "string" ? { title: fields } : { ...fields };
  if (given.title === undefined && given.text !== undefined) {
    const title = titleFromText(given.text);
    if (title.error) return refused(400, title.error);
    Object.assign(given, { title: title.title, details: given.details ?? given.text });
  }
  if (!BY.includes(by) && given.stage !== "inbox") return refused(400, "Added by: claude or you");
  const stage = given.stage ?? "todo";
  if (!["inbox", "todo"].includes(stage)) return refused(400, "A new story is in the Inbox or To do: its stage follows its branch and PR");
  const steps = (given.steps || []).map((text) => String(text).trim()).filter(Boolean);
  const long = steps.map(tooLong).find(Boolean);
  if (long) return refused(400, long);
  if (steps.length > MAX_OPEN) return refused(400, tooMany(list.next));
  const at = iso(now);
  const item = {
    id: list.next, title: "", details: "", kind: null, stage, ...(stage === "inbox" ? { inbox: true } : {}), needs: null, agent: null, agentAt: null, link: null, linkedAt: null,
    level: "story", milestone: null, doneWhen: [], log: [], touchedAt: at,
    steps: [], nextStep: 1,
    order: lastOrder(list) + 1, by, addedAt: at, updatedAt: at, doneAt: null,
  };
  const rest = Object.fromEntries(Object.entries(given).filter(([key, value]) => value !== undefined && !["stage", "steps", "text"].includes(key)));
  const bad = applyFields(list, item, { title: "", ...rest, ...(stage === "inbox" ? { forceSplit: true } : {}) }, kinds, config);
  if (bad) return bad;
  item.kind = kindOf(item, kinds);
  for (const text of steps) {
    const added = changeStep(item, { add: text, type: "task", serves: given.serves ?? (given.doneWhen?.length ? 1 : undefined) }, { now, by, lines: stepLines(list, item) });
    if (added.error) return added;
    Object.assign(item, added.item);
  }
  const result = saved({ ...list, next: list.next + 1 }, item, null, now);
  return result;
}

/**
 * A story changed: the fields of addStory, plus stage (inbox, todo, hold with a reason, done: flags and a resolution; the
 * others are derived); expect: its updatedAt when the reader read it (changed since: refused); a new group puts it last there
 */
function setStory(list, ref, fields = {}, { by = "claude", now, expect, why, kinds = [], config = {}, move = false } = {}) {
  const found = find(list, ref);
  if (!found.item) return found;
  const previous = found.item;
  if (expect !== undefined && expect !== previous.updatedAt) return { ...refused(409, `#${previous.id} changed since you read it: read it again`), code: "changed" };
  // The timestamp is also an optimistic concurrency token, even within the same millisecond.
  now = Math.max(Date.parse(iso(now)), (Date.parse(previous.updatedAt) || 0) + 1);
  let item = { ...previous, updatedAt: iso(now) };
  const bad = applyFields(list, item, fields, kinds, config, move);
  if (bad) return bad;
  if ("parent" in fields && item.parent !== previous.parent) { // an attach and its undo stay on the record (story-pipeline R7)
    item = management.logEntry(item, "note", item.parent ? `attached to #${item.parent}` : `detached from #${previous.parent}`, { by, now }).item;
  }
  const stage = fields.stage;
  if (stage !== undefined) {
    const open = stage === "done" ? links.openMainLines(list, item) : [];
    if (open.length) return refused(409, `#${item.id} has open Done-when lines: ${open.join("; ")}`);
    if (!SETTABLE.includes(stage)) return refused(400, `A stage is one of: ${SETTABLE.join(", ")}; the others follow the branch and the PR`);
    const group = groupOf(item);
    item = moveTo(item, stage, { now, by, why });
    if (groupOf(item) !== group || item.stage !== previous.stage) { item.order = lastOrder(list) + 1; }
  }
  if ("seen" in fields) delete item.changedByYou;
  if (by === "you" && ("title" in fields || "details" in fields) && !["todo", "hold", "done"].includes(item.stage)) item.changedByYou = true;
  return { ...saved(list, item, previous, now), from: previous.stage };
}

/** A step added (open), or step n ticked / unticked */
function stepStory(list, ref, change, options = {}) {
  return withItem(list, ref, (item) => changeStep(item, change, { ...options, lines: stepLines(list, item) }), options);
}

const stepLines = (list, item) => item.doneWhen?.length ? item.doneWhen : list.items.find((one) => one.id === item.parent)?.doneWhen || [];

/** A story changed by one of the pure functions of extras.js (apply(item) → { item } or a refusal) */
function withItem(list, ref, apply, { now } = {}) {
  const found = find(list, ref);
  if (!found.item) return found;
  const result = apply(found.item);
  return result.error ? result : saved(list, { ...result.item, updatedAt: iso(now) }, found.item, now);
}

const doneStory = (list, ref, { by = "claude", now } = {}) => setStory(list, ref, { stage: "done" }, { by, now });

/** A Done story opened again (To do), counted (the retro reads how often) */
function undoStory(list, ref, { now } = {}) {
  const found = find(list, ref);
  if (!found.item) return found;
  if (found.item.stage !== "done") return refused(400, `#${found.item.id} is not Done`);
  const result = setStory(list, ref, { stage: "todo" }, { now });
  if (!result.list) return result;
  const { resolution, ...open } = result.item;
  return saved(result.list, { ...open, ...(open.link?.pr ? { reopenedPr: open.link.pr } : {}), reopened: (found.item.reopened || 0) + 1, reopenedAt: iso(now) }, result.item, now);
}

/** A story deleted; its sub-stories stay, without a main story */
function removeStory(list, ref) {
  const found = find(list, ref);
  if (!found.item) return found;
  const unlinked = list.items.filter((entry) => entry.parent === found.item.id).map((entry) => entry.id);
  return { status: 200, list: { ...list, items: links.repoint(list.items.filter((entry) => entry.id !== found.item.id), found.item.id) }, item: found.item, unlinked };
}

/** A story placed before another of its group (null: last); the group's own order numbers dealt again */
function moveStory(list, ref, before, { now } = {}) {
  const found = find(list, ref);
  if (!found.item) return found;
  const item = found.item, state = groupOf(item);
  const group = sortedGroup(list.items, state).filter((entry) => entry.id !== item.id);
  let at = group.length;
  if (before !== null && before !== undefined && before !== "") {
    const target = find(list, before);
    if (!target.item) return target;
    if (groupOf(target.item) !== state) return refused(400, `#${target.item.id} is in another group: move #${item.id} within its own`);
    at = group.findIndex((entry) => entry.id === target.item.id);
  }
  const slots = [...group, item].map((entry) => entry.order || 0).sort((a, b) => a - b);
  for (let index = 1; index < slots.length; index += 1) slots[index] = Math.max(slots[index], slots[index - 1] + 1);
  group.splice(at, 0, item);
  const orders = new Map(group.map((entry, index) => [entry.id, slots[index]]));
  const items = list.items.map((entry) => (orders.has(entry.id) ? { ...entry, order: orders.get(entry.id), ...(entry.id === item.id ? { updatedAt: iso(now), touchedAt: iso(now) } : {}) } : entry));
  return { status: 200, list: { ...list, items }, item: items.find((entry) => entry.id === item.id) };
}

module.exports = { FORMAT, SIZES, emptyList, normalize, find, moveTo, linkFrom, addStory, setStory, stepStory, withItem, doneStory, undoStory, removeStory, moveStory };
