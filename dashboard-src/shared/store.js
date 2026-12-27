// What the pages share and none draws (docs/specs/new-dashboard.md, values 10 and 12; from the trial of #929): reading /api/state and
// /api/events, the skipped number, the restarted server, the state's age and the lost connection. The rules are the page's own rows.js
// (window.tricksterRows). A store with get() and subscribe(fn), which calls fn at once and returns the way to stop. The store only reads;
// a page writes through write.js. `meta` is the rest of /api/state (the needs list, the plan, the checks, the agents, the
// columns): it is read again soon after a message that can change it (a story that asks, looks or leaves; a change of the parts).
const MINUTE = 60000;
const TRY_EVERY = 5000; // while the connection is lost the page asks for the state again this often
const rules = () => globalThis.tricksterRows;
const asks = (was, row) => (was?.needs ?? null) !== (row.needs ?? null) || was?.stage !== row.stage; // a change the needs list may follow

export function createStore({ since = 0 } = {}) {
  let state = { ready: false, boot: null, seq: 0, rows: {}, meta: {}, age: "", lastAt: null, retryIn: 0, now: Date.now() };
  const subs = new Set();
  const set = (patch) => {
    state = { ...state, ...patch };
    globalThis.document?.dispatchEvent(new Event("trickster-update")); // the page is still the old one here (stay.js)
    for (const fn of subs) fn(state);
  };
  const startedAt = Date.now();
  let lastAt = null, goneSince = null, current = null, loadedAt = 0, nextTry = 0, queue = [], soonTimer = null;

  // the whole state again: the first read, a skipped number, another start of the server, a minute, a try while lost
  async function run() {
    const asked = since ? `since=${since}` : ""; // since: you last looked, for the Done head
    try {
      const answer = await fetch(asked ? `/api/state?${asked}` : "/api/state");
      if (!answer.ok) throw new Error(String(answer.status));
      const { stories, ...meta } = await answer.json();
      loadedAt = lastAt = Date.now();
      goneSince = null; // an answer proves the server is there
      set({ ...rules().fromState({ ...meta, stories }), meta, ready: true, age: "", lastAt, retryIn: 0 });
    } catch { /* the page keeps the last rows and says how old they are; the next message or try asks again */ } finally {
      current = null;
      const waiting = queue;
      queue = [];
      for (const [type, data] of waiting) take(type, data);
    }
  }
  const load = () => (current ??= run());
  /** The state read again after the one in flight (a write has landed: its answer must be in what is read) */
  const reload = async () => { await current; return load(); };
  /** One read soon, never more than one waiting: a burst of messages is one read */
  const soon = (ms) => { soonTimer ??= setTimeout(() => { soonTimer = null; load(); }, ms); };

  function take(type, data) {
    if (current || !state.ready) { queue.push([type, data]); return; }
    if (type === "rows" && data.boot === state.boot && data.seq <= state.seq) return; // already in what was read
    const { held, resync } = rules().apply(state, type, data);
    if (resync) load();
    else if (held !== state) {
      const before = state.rows, relevant = (data.gone || []).length > 0 || (data.upsert || []).some((row) => asks(before[row.id], row));
      set({ seq: held.seq, rows: held.rows });
      if (relevant) soon(400);
    }
  }

  function listen(type) {
    return (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      lastAt = Date.now();
      goneSince = null;
      if (type === "changed") soon(1500); // the server's parts changed (a check moved, an agent came): the numbers beside the rows follow
      else take(type, data);
    };
  }

  function tick() {
    const now = Date.now();
    // before any answer the page counts from its start: a first read that fails ends in the same lost line, and is tried again
    const seen = lastAt ?? startedAt;
    const age = rules().stateAge({ lastAt: seen, goneSince: goneSince ?? (state.ready ? null : startedAt), now });
    if (age && now >= nextTry) { nextTry = now + TRY_EVERY; load(); }
    if (!age) nextTry = 0;
    const retryIn = age ? Math.max(1, Math.ceil((nextTry - now) / 1000)) : 0;
    const minute = Math.floor(now / MINUTE) * MINUTE;
    if (age !== state.age || retryIn !== state.retryIn || minute !== state.now) set({ age, lastAt: seen, retryIn, now: minute });
    if (goneSince === null && state.ready && now - loadedAt >= MINUTE) load();
  }

  return {
    get: () => state,
    subscribe(fn) { subs.add(fn); fn(state); return () => subs.delete(fn); },
    retry: load, // "Try now": one more read of the state, whatever the clock says
    reload,
    /** A new visit: the state is read again as of `next` */
    visit(next) { since = next; return reload(); },
    start() {
      const source = new EventSource("/api/events");
      source.addEventListener("hello", listen("hello"));
      source.addEventListener("rows", listen("rows"));
      source.addEventListener("changed", listen("changed"));
      source.addEventListener("error", () => { goneSince ??= Date.now(); });
      setInterval(tick, 1000);
      return load();
    },
  };
}
