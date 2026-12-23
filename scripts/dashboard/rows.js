// Compact story rows for /api/state and numbered live deltas. Browser apply and age rules share this file.
(function () {
  // The fields a row may hold: a new field of a story stays out until it is listed here (security review of #911). The long texts: GET /api/state/story/<id>
  const FIELDS = ["id", "title", "kind", "level", "stage", "needs", "agent", "link", "merge", "route", "hold", "after", "parent", "from", "inbox", "exit", "tag", "size", "milestone", "order", "by",
    "short", "mainState", "snoozeOn", "snoozeUntil", "expiresAt", "addedAt", "updatedAt", "touchedAt", "doneAt", "agreed", "resolution", "changedByYou", "pictures"];
  const MAX_TEXT = 300;
  const CHECKS = 10; // the newest runs only: the Board shows no more
  /** Any text over 300 characters cut, inside a small object (a resolution's reason) too */
  function clip(value) {
    if (typeof value === "string") return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT - 1)}…` : value;
    if (Array.isArray(value)) return value.map(clip);
    return value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, clip(one)])) : value;
  }
  const sameJson = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  function sorted(value) {
    if (Array.isArray(value)) return value.map(sorted);
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]));
    return value;
  }

  /** A picture without its folder: the page asks for it by story and name */
  function pictureOf({ path, by, at, label }) {
    const out = { name: path.split(/[\\/]/).pop() };
    for (const [key, value] of Object.entries({ by, at, label })) if (value !== null && value !== undefined) out[key] = value;
    return out;
  }

  /** Allowlisted compact fields; long text belongs to the story read. */
  /** The details' first sentence, cut at a word with "…" over 80 characters (#947 value 1) */
  function aboutOf(details) {
    const first = /^(.*?[.!?])(?:\s|$)/s.exec(String(details ?? "").trim())?.[1] ?? String(details ?? "").trim().split("\n")[0];
    const text = first.replace(/\s+/g, " ").trim();
    if (text.length <= 80) return text;
    const space = text.lastIndexOf(" ", 80);
    return `${text.slice(0, space > 20 ? space : 80).trimEnd()}…`;
  }
  function rowOf(item) {
    const row = {};
    for (const key of FIELDS) if (item[key] !== null && item[key] !== undefined) row[key] = clip(item[key]);
    if (typeof row.short === "string") row.short = row.short.slice(0, 60); // a longer one in the file is cut when shown (#947)
    const about = aboutOf(item.details || item.about || item.gist); // an archived story keeps `gist`, its details' first sentence (#1175)
    if (about) row.about = about;
    if (Array.isArray(item.steps) && item.steps.length) row.progress = { done: item.steps.filter((step) => step.done).length, all: item.steps.length }; // the card's small bar (#939)
    else if (item.progress) row.progress = item.progress; // an archived story keeps its count (#1175)
    if (row.pictures) row.pictures = [].concat(item.pictures).filter((one) => typeof one?.path === "string").map(pictureOf);
    return row;
  }
  /** The rows a page gets (#1175): the stories not done, the done ones a stage after Merge still draws (`state.waits`), and the
   * bigger stories of both with those between. Every other finished story is read on request (done.js). */
  function rowsOf(state) {
    const byId = new Map(state.list.items.map((item) => [item.id, item])), drawn = new Set();
    for (const item of state.list.items) {
      if (item.stage === "done" && !state.waits?.(item)) continue;
      for (let one = item; one && !drawn.has(one); one = byId.get(one.parent)) drawn.add(one);
    }
    return [...drawn].map(rowOf).sort((a, b) => a.id - b.id);
  }
  /** When a story finished, or null: it then stands last */
  const finishedAt = (item) => item.doneAt || item.resolution?.at || null;

  /** The data of GET /api/state (the server adds boot and seq) */
  function stateData(state, at, { allChecks = false, since = 0 } = {}) {
    const stages = {};
    for (const item of state.list.items) stages[item.stage] = (stages[item.stage] || 0) + 1;
    return {
      at, status: { stages, needs: state.list.items.filter((item) => item.needs).length }, stories: rowsOf(state),
      ...(since ? { doneSince: state.list.items.filter((item) => item.stage === "done" && !state.waits?.(item) && Date.parse(finishedAt(item)) > since).length } : {}),
      agents: state.agents.map(({ role, story, since }) => ({ role, story, since })),
      checks: state.checks.slice(0, allChecks ? undefined : CHECKS).map(({ at: ran, lanes }) => ({ at: ran, lanes: lanes.map(({ name, status, seconds }) => ({ name, status, seconds })) })),
    };
  }

  /** Content changes only; object key order is immaterial. */
  function diffRows(prev, next) {
    const was = new Map(prev.map((row) => [row.id, row]));
    const upsert = next.filter((row) => !was.has(row.id) || !sameJson(was.get(row.id), row));
    const ids = new Set(next.map((row) => row.id));
    return { upsert, gone: prev.filter((row) => !ids.has(row.id)).map((row) => row.id) };
  }

  /** What a page holds after GET /api/state: { boot, seq, rows: { [id]: row } } */
  const fromState = (body) => ({ boot: body.boot, seq: body.seq, rows: Object.fromEntries((body.stories || []).map((row) => [row.id, row])) });

  /** Takes a `hello` or `rows` message → { held, resync }: resync when the start differs or a number was missed */
  function apply(held, event, data) {
    if (data.boot !== held.boot) return { held, resync: true };
    if (event === "hello") return { held, resync: data.seq !== held.seq };
    if (data.seq !== held.seq + 1) return { held, resync: true };
    const rows = { ...held.rows };
    for (const row of data.upsert || []) rows[row.id] = row;
    for (const id of data.gone || []) delete rows[id];
    return { held: { boot: held.boot, seq: data.seq, rows }, resync: false };
  }

  /** "" while live and for 15 s of silence, then "as of HH:MM" (local time of the last message) */
  function stateAge({ lastAt, goneSince, now }) {
    if (goneSince == null || now - goneSince <= 15000) return "";
    const at = new Date(lastAt);
    return `as of ${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
  }

  const api = { rowOf, rowsOf, finishedAt, stateData, diffRows, fromState, apply, stateAge };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.tricksterRows = api;
})();
