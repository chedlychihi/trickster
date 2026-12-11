// The same drawers serve full pages and live parts. Only parts used by a page are watched beyond the Board.
const crypto = require("node:crypto");
const { esc, part } = require("./html");
const { boardPage, boardParts } = require("./board");
const { storyPanel } = require("./panel");
const { navCounts } = require("./shell");
const { liveZone, needsZone } = require("./topbar");
const { needsYou } = require("./board");
const { todoPage } = require("./lists");
const { checksPage, runsPage, runPage } = require("./checks");
const { codexPage, changesPage } = require("./codex");
const { RUN_ID } = require("./data");

const CORE = { "/": ["Board", boardPage], "/todo": ["To-do list", todoPage], "/checks": ["Checks", checksPage],
  "/runs": ["Runs", runsPage], "/changes": ["What changed", require("./changes-page").whatChangedPage], "/codex": ["Codex inbox", codexPage], "/sweep": ["Sweep", require("./sweep").sweepPage] };
// A counted label (data-since) is left out of the hash: time passing alone changes no part, the page counts it itself
const hash = (text) => crypto.createHash("sha256").update(text.replace(/(<[^<>]*\sdata-since=[^<>]*>)[^<]*/g, "$1")).digest("hex");

/** What was drawn from this state (state.drawn, kept with the state by state-cache.js), drawn once per key */
const kept = (state, key, make) => {
  if (!state.drawn) return make();
  if (!state.drawn.has(key)) state.drawn.set(key, make());
  return state.drawn.get(key);
};

function createParts({ root, config, registry }) {
  const watched = new Set();
  const asked = (state) => String(state.query ?? "");
  const boardOf = (state) => kept(state, `board|${asked(state)}`, () => boardParts(state, registry));
  const pageOf = (state) => kept(state, `board-page|${asked(state)}`, () => boardPage(state, registry, boardOf(state)));

  function drawBody(path, state, watch = true) {
    let title, active, body;
    if (Object.hasOwn(CORE, path)) {
      const [name, draw] = CORE[path];
      title = name; active = path; body = path === "/" ? pageOf(state) : draw(state, registry);
    } else {
      const story = /^\/story\/([1-9]\d*)$/.exec(path);
      const changes = /^\/codex\/([1-9]\d*)\/changes$/.exec(path);
      const run = /^\/runs\/([^/]+)$/.exec(path);
      const extension = registry.pages.find((one) => path === `/x/${one.slug}` && !one.problem);
      if (story) {
        const panel = drawPart(`panel-${story[1]}`, state, "/", watch);
        // a link to a story that is gone: the Board and one line, still a 404 (the id is digits)
        if (!panel) return { status: 404, title: "Board", active: "/", body: `<p class="empty" data-story-missing>Story #${story[1]} was not found.</p>${pageOf(state)}` };
        return { title: "Board", active: "/", body: pageOf(state) + panel };
      }
      if (changes) { title = `Codex changes #${changes[1]}`; active = "/codex"; body = changesPage(state, Number(changes[1])); }
      else if (run && RUN_ID.test(run[1])) { title = `Run ${run[1]}`; active = "/runs"; body = runPage(state, run[1]); }
      else if (extension) {
        title = extension.name; active = path;
        body = String(extension.render({ state, stories: state.list.items, config, root, esc }) ?? "");
      } else return null;
      if (body === null) return null;
    }
    if (path !== "/") {
      if (watch) watched.add(`main?path=${path}`);
      body = part("main", body);
    }
    return { title, active, body };
  }

  function drawers(state, active = "/") {
    const getBoard = () => boardOf(state).parts;
    const draws = Object.create(null);
    for (const item of state.list.items) {
      draws[`card-${item.id}`] = () => getBoard()[`card-${item.id}`];
      draws[`panel-${item.id}`] = () => storyPanel(state, registry, item.id);
    }
    for (const stage of registry.stages) draws[`col-${stage.id}`] = () => getBoard()[`col-${stage.id}`];
    for (const id of ["head", "head-bare", "status", "inflight", "filters", "board-cols", "after-merge", "first-use"]) draws[id] = () => getBoard()[id];
    draws.done = () => kept(state, `done-whole|${asked(state)}`, () => boardOf(state).lazy.done()); // the part fetch gets the cards; the page holds the count only
    draws["nav-counts"] = () => navCounts(state, registry, active);
    draws["top-live"] = () => liveZone(state);
    draws["top-needs"] = () => needsZone(state, needsYou(state.list.items, state.prs, state));
    return draws;
  }

  function drawPart(id, state, active = "/", watch = true) {
    if (id.startsWith("main?path=")) {
      const path = id.slice(10);
      if (path === "/" || path.startsWith("/story/")) return null;
      return drawBody(path, state, watch)?.body ?? null;
    }
    const draws = kept(state, `drawers|${active}|${asked(state)}`, () => drawers(state, active));
    if (!Object.hasOwn(draws, id)) return null;
    if (watch && id.startsWith("panel-")) watched.add(id);
    return kept(state, `part|${id}|${active}|${asked(state)}`, draws[id]);
  }

  function snapshot(state, previous = new Map()) {
    const { members, parts: drawnParts } = boardOf(state);
    const parts = { ...drawnParts }; // the kept parts stay as drawn
    parts["nav-counts"] = navCounts(state, registry);
    parts["top-live"] = liveZone(state); // the header's live parts (topbar.js), on every page
    parts["top-needs"] = needsZone(state, needsYou(state.list.items, state.prs, state));
    const next = new Map(Object.entries(parts).map(([id, html]) => [id, hash(Object.hasOwn(members, id) ? JSON.stringify(members[id]) : html)]));
    for (const id of watched) {
      try {
        const html = drawPart(id, state, "/", false);
        if (html !== null) next.set(id, hash(html));
      } catch {
        // A failed extension keeps its old HTML and does not interrupt other parts or the stream.
        if (previous.has(id)) next.set(id, previous.get(id));
      }
    }
    return next;
  }

  return { drawBody, drawPart, snapshot };
}

module.exports = { createParts };
