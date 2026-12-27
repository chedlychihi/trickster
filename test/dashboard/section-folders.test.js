// Journey section-folders-layout (docs/specs/dashboard-section-folders.md, story #1150): a page or a Board section of dashboard-src/ is one
// folder with its code and its sheet, main.jsx lists every sheet once, and a section imports only its own folder, the Board's own files and
// shared/. Pure reads of the sources. What class stands in which sheet is not judged here (the spec's Design probe: a review point).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path").posix;
const { sources } = require("../helpers/new-sources");

// the finished tree of the spec. A new section adds no row anyone has to edit: these are the folders the move makes (Spec value 1)
const TREE = {
  board: ["Board.jsx", "data.js", "route.js", "seen.js", "board.css"],
  "board/needs": ["Needs.jsx", "NeedRow.jsx", "needs.css"],
  "board/plan": ["PlanStrip.jsx", "PlanNow.jsx", "PlanNext.jsx", "PlanTracks.jsx", "plan.js", "plan.css"],
  "board/checks": ["ChecksStrip.jsx", "checks-strip.css"],
  "board/agents": ["Strips.jsx", "Reports.jsx", "agents.css"],
  "board/tools": ["Tools.jsx", "tools.css"],
  "board/columns": ["Columns.jsx", "Card.jsx", "StageLine.jsx", "Ideas.jsx", "columns.css", "card.css"],
  "board/done": ["Done.jsx", "done.css"],
  checks: ["Checks.jsx", "checks.css"],
  inbox: ["Idea.jsx", "idea.css"],
  story: ["Story.jsx", "story.css"],
  shared: ["Skeleton.jsx", "words.js", "queue.js", "Copy.jsx", "base.css", "parts.css", "skeleton.css", "frame.css", "story-parts.css"],
};

const ASSEMBLERS = ["main.jsx", "router.jsx", "board/Board.jsx"]; // they put sections together (Spec value 5)
const LINKS = [ // the links between sections that exist today and stay (Spec value 5)
  "shared/Frame.jsx -> inbox/Idea.jsx",
  "shared/menu.js -> checks/data.js",
  "board/checks/ChecksStrip.jsx -> checks/data.js",
  "story/Now.jsx -> board/needs/NeedRow.jsx",
  "board/agents/Reports.jsx -> board/plan/plan.js", // a report's date in the Plan's words (#1346)
  "board/plan/PlanTiles.jsx -> board/needs/say.js", // the Needs-you texts, one place for both (#965, board-sections "Touches")
];

/** every relative import of the sources, sheets' @import too: { from, to } as names under dashboard-src/ */
const imports = () => sources().flatMap(({ name, text }) =>
  [...text.matchAll(/(?:\bfrom\s*|^\s*import\s*|\bimport\(\s*|@import\s+(?:url\(\s*)?)["'](\.[^"']*)["']/gm)]
    .map((found) => ({ from: name, to: path.join(path.dirname(name), found[1]) })));
/** the imports that cross from one section into another, as "from -> to" */
const crossings = (list) => list
  .filter(({ from, to }) => !ASSEMBLERS.includes(from) && !to.startsWith("../")) // ../ leaves dashboard-src
  .filter(({ from, to }) => ![path.dirname(from), "board", "shared"].includes(path.dirname(to)))
  .map(({ from, to }) => `${from} -> ${to}`);

test("every page and every Board section has its own folder with its code and its sheet", { timeout: 120000 }, () => {
  const names = sources().map(({ name }) => name);
  const wanted = Object.entries(TREE).flatMap(([folder, files]) => files.map((file) => `${folder}/${file}`));
  assert.deepEqual(wanted.filter((name) => !names.includes(name)), [], "files of the finished tree that are not there");
  assert.deepEqual(names.filter((name) => name.endsWith(".css") && !name.includes("/")), [], "no sheet stands directly in dashboard-src/");
  assert.deepEqual(names.filter((name) => ["board/cards.css", "story/Copy.jsx", "board/words.js", "board/queue.js"].includes(name)), [], "moved or split files are gone from their old place");
});

test("every sheet is imported once, only by main.jsx, shared sheets first", { timeout: 120000 }, () => {
  const sheets = sources().map(({ name }) => name).filter((name) => name.endsWith(".css"));
  const imported = imports().filter(({ to }) => to.endsWith(".css"));
  assert.deepEqual(imported.filter(({ from }) => from !== "main.jsx").map(({ from, to }) => `${from} -> ${to}`), [], "only main.jsx imports a sheet");
  const order = imported.filter(({ from }) => from === "main.jsx").map(({ to }) => to);
  assert.deepEqual([...order].sort(), [...sheets].sort(), "each sheet once: left out, imported twice or not there");
  assert.deepEqual(order.slice(0, 3), ["shared/base.css", "shared/frame.css", "shared/parts.css"], "base, frame, parts come first");
  const needs = order.indexOf("board/needs/needs.css"), windows = order.indexOf("shared/story-parts.css");
  assert.ok(needs >= 0 && needs < windows, "board/needs/needs stands before shared/story-parts");
});

test("a section imports only its own folder, the Board's own files and shared/, but for the listed links", { timeout: 120000 }, () => {
  const made = { from: "board/done/Done.jsx", to: "board/columns/Card.jsx" }; // a fifth link nobody listed
  assert.deepEqual(crossings([made]).filter((link) => !LINKS.includes(link)), [`${made.from} -> ${made.to}`], "a new link between sections is named");
  assert.deepEqual(crossings(imports()).filter((link) => !LINKS.includes(link)), [], "imports between sections that are not listed");
});
