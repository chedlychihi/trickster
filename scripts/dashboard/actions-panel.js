// The story panel's POST routes (docs/specs/dashboard-part4-routes.md): add a step, tick one, save or clear the note,
// Edit, add a picture; and the picture GET. Every write acts as `you`; `expect` is checked inside the store lock (Edit:
// typedSet's own check). Part 3's actions.js keeps the Answer, triage and stop routes. Tests:
// test/dashboard-part4-actions.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withItem } = require("../story/stories");
const { changeStep } = require("../story/steps");
const extras = require("../story/extras");
const { savePicture, FOLDER } = require("../story/pictures");
const { typedSet } = require("../story/typed-set");
const { resolve } = require("../story/resolve");

const PICTURE_MAX = 14 * 1024 * 1024;
const PICTURE_NAME = /^\d{14}-[0-9a-f]{8}\.(png|jpg|gif|webp)$/;
const IMAGE = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
const EDIT = { title: "string", details: "string", doneWhen: "lines", needs: "string", kind: "string", size: "string", milestone: "string", parent: "number", pr: "number", branch: "string" };
const SHAPE = { string: "a string", lines: "a list of lines", number: "a number or null" };
const NO_STEP = { inbox: "Inbox", done: "Done" };

const refused = (status, error, code) => ({ status, error, ...(code ? { code } : {}) });
const stale = (item, expect) => (item.updatedAt !== expect ? refused(409, `#${item.id} changed since you read it: read it again`, "changed") : null);
const fits = (value, kind) => (kind === "string" ? typeof value === "string" : kind === "lines" ? Array.isArray(value) && value.every((line) => typeof line === "string")
  : value === null || Number.isInteger(value));

/** One story changed under the lock: the story found, `expect` held, then apply(item, at) through withItem */
function changeOne(store, id, expect, now, apply) {
  return store.change((list) => {
    const item = list.items.find((one) => one.id === id);
    if (!item) return refused(404, `No story #${id}`);
    const old = stale(item, expect);
    if (old) return old;
    const at = Math.max(now, (Date.parse(item.updatedAt) || 0) + 1);
    return withItem(list, id, (one) => apply(one, at), { now: at });
  });
}

function addStep(store, id, body, now) {
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || [...text].length > 2000) return refused(400, "A step is 1 to 2000 characters (Unicode code points): longer words go in the story's details");
  const result = changeOne(store, id, body.expect, now, (item, at) => {
    if (NO_STEP[item.stage]) return refused(409, `#${id} is ${NO_STEP[item.stage]}: a new step goes to the Inbox`);
    const changed = changeStep(item, { add: text, type: body.type || "task", serves: body.serves ?? 1 }, { now: at, by: "you", lines: item.doneWhen?.length ? item.doneWhen : store.read().items.find((one) => one.id === item.parent)?.doneWhen || [] });
    // The dashboard numbers a newly added step as n; id remains the story tools' canonical number.
    if (changed.item) changed.item.steps = changed.item.steps.map((step) => step.id === changed.item.nextStep - 1 ? { ...step, n: step.id } : step);
    return changed;
  });
  return result.error ? result : { ...result, step: result.item.nextStep - 1 };
}

function tickStep(store, id, n, body, now) {
  if (typeof body.done !== "boolean") return refused(400, "done is true or false");
  const result = changeOne(store, id, body.expect, now, (item, at) => changeStep(item, { step: n, done: body.done }, { now: at, by: "you" }));
  return result.error ? result : { ...result, step: n, done: body.done };
}

function note(store, id, body, now) {
  const clear = body.clear === true;
  if (clear === ("text" in body) || (!clear && typeof body.text !== "string")) return refused(400, "A note is { text } or { clear: true }");
  let was = null;
  const result = changeOne(store, id, body.expect, now, (item, at) => {
    was = item.note?.text ?? null;
    return clear ? extras.clearNote(item, { by: "you", now: at }) : extras.saveNote(item, body.text, { by: "you", now: at });
  });
  return result.error ? result : { ...result, was };
}

/** Each sent key's old value in the Edit's own encoding, so its Undo passes the shape check */
function before(item, keys) {
  const old = { needs: item.needs ?? "", size: item.size ?? "none", milestone: item.milestone ?? "", parent: item.parent ?? null, pr: item.link?.pr ?? null,
    branch: item.link?.branch ?? "", doneWhen: item.doneWhen || [], title: item.title, details: item.details ?? "", kind: item.kind };
  return Object.fromEntries(keys.map((key) => [key, old[key]]));
}

function edit(store, id, body, now) {
  const fields = body.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields) || !Object.keys(fields).length) return refused(400, "Edit: nothing changed");
  for (const key of Object.keys(fields)) {
    if (!Object.hasOwn(EDIT, key)) return refused(400, `Edit: ${key} is not an Edit field`);
    if (!fits(fields[key], EDIT[key])) return refused(400, `Edit: ${key} must be ${SHAPE[EDIT[key]]}`);
  }
  // typedSet checks `expect` under its lock; an item read with that same updatedAt is the one it changes
  const item = store.read().items.find((one) => one.id === id);
  if (!item) return refused(404, `No story #${id}`);
  const old = stale(item, body.expect);
  if (old) return old;
  const result = typedSet(store, id, { ...fields }, { by: "you", agent: false, now, expect: body.expect });
  return result.error ? result : { ...result, before: before(item, Object.keys(fields)) };
}

function picture(store, id, body, now) {
  const data = typeof body.data === "string" ? body.data : "";
  if (!data || data.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return refused(400, "A picture is base64 data");
  const saved = savePicture(store.dir, { type: body.type, data: Buffer.from(data, "base64") });
  if (saved.error) return saved;
  const result = changeOne(store, id, body.expect, now, (item) => ({ item: { ...item, pictures: [...(item.pictures || []), { path: saved.path, by: "you", at: new Date(now).toISOString() }] } }));
  if (result.error) fs.rmSync(saved.path, { force: true });
  return result.error ? result : { ...result, picture: path.basename(saved.path) };
}

function notDoing(store, id, body, now) {
  return store.change((list) => {
    const item = list.items.find((one) => one.id === id);
    if (!item) return refused(404, `No story #${id}`);
    const old = stale(item, body.expect);
    if (old) return old;
    return resolve(list, id, "wont-do", { reason: "not doing (owner, at the dashboard)" }, { by: "you", now });
  });
}

/** The panel's POST routes: a result, or null when the route is not one of them */
function panelAction(store, parts, body, now) {
  const [api, kind, rawId, verb, n] = parts;
  if (api !== "api" || kind !== "stories" || !/^\d+$/.test(rawId || "") || parts.length < 4 || parts.length > 5) return null;
  const id = Number(rawId);
  let result;
  if (verb === "steps" && parts.length === 5) { if (!/^\d+$/.test(n)) return null; result = tickStep(store, id, Number(n), body, now); }
  else if (parts.length === 5) return null;
  else if (verb === "steps") result = addStep(store, id, body, now);
  else if (verb === "note") result = note(store, id, body, now);
  else if (verb === "edit") result = edit(store, id, body, now);
  else if (verb === "pictures") result = picture(store, id, body, now);
  else if (verb === "not-doing") result = notDoing(store, id, body, now);
  else return null;
  if (result.error) return { status: result.status, body: { error: result.error, ...(result.code ? { code: result.code } : {}) } };
  const extra = Object.fromEntries(["step", "done", "was", "before", "picture"].filter((key) => key in result).map((key) => [key, result[key]]));
  return { status: 200, body: { status: 200, id, updatedAt: result.item.updatedAt, ...extra } };
}

/** The picture route's body cap: its own (a 10 MB picture in base64 plus JSON), else null */
const bodyCap = (parts) => (parts.length === 4 && parts[0] === "api" && parts[1] === "stories" && parts[3] === "pictures" ? PICTURE_MAX : null);

/** GET /api/pictures/<name>: { type, bytes } for a picture a story lists, else null */
function pictureFile(store, name) {
  if (!PICTURE_NAME.test(name || "")) return null;
  const listed = store.read().items.some((item) => (item.pictures || []).some((one) => path.basename(String(one?.path || "")) === name));
  if (!listed) return null;
  try { return { type: IMAGE[name.split(".").pop()], bytes: fs.readFileSync(path.join(store.dir, FOLDER, name)) }; } catch { return null; }
}

module.exports = { panelAction, bodyCap, pictureFile, before, EDIT, PICTURE_NAME };
