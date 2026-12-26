// #1197 (docs/specs/menu-section.md, Contract): what the section above the message box asks for. Run by hooks/band as
// `node hooks/pinned.js menu-section`, so only the verified copy answers. JSON on stdin ({"do":"state"} or {"do":"github"}),
// one JSON line out; anything else is refused. It never reads the dashboard key, and no text of a request becomes an argument.
const fs = require("node:fs");
const path = require("node:path");

/** `fallback` when a part cannot be read: one unreadable part never takes the whole answer away */
const attempt = (read, fallback) => { try { return read(); } catch { return fallback; } };

function state(root) {
  const { get, nightOn } = require("../lib/switches");
  const { githubRepo } = require("../dashboard/prs");
  const { shortOf } = require("../story/short");
  const store = attempt(() => require("../story/store").openStore(root), null);
  const list = attempt(() => store.read(), null);
  const night = attempt(() => (nightOn(root) ? get(root, "nightRun").entry : null), null);
  return {
    dir: path.resolve(__dirname, "..", ".."),
    night: night ? night.value : null,
    nightSince: night ? night.at : null,
    nightTable: true, // #1270: this copy knows `story status --night`
    autoMerge: attempt(() => get(root, "autoMerge").value === "on", false),
    repo: attempt(() => githubRepo(root), null),
    titles: attempt(() => Object.fromEntries(list.items.map((item) => [item.id, shortOf(item)])), {}),
    prs: attempt(() => prsOf(list.items), {}),
    questions: attempt(() => questionsOf(store, list, attempt(() => get(root, "autoMerge").value === "on", false)), null),
  };
}

/** { "<pull request>": "<story id>" }; a pull request that more than one story has is left out */
function prsOf(items) {
  const found = new Map();
  for (const item of items) {
    const pr = item.link?.pr;
    if (pr) found.set(String(pr), found.has(String(pr)) ? null : String(item.id));
  }
  return Object.fromEntries([...found].filter(([, id]) => id));
}

/** How many are open (value 5): the lines of needsLines, the plan's open notes and the due holds; merge lines only with auto
 * merge off, because Claude does those itself. Throws on a part it cannot read */
function questionsOf(store, list, autoMerge) {
  const { needsLines } = require("../story/needs-you");
  const { localFacts } = require("../story/tracks");
  const { due, waitDaysOf } = require("../story/waits");
  const lines = needsLines(list, localFacts(store)).filter((line) => !(autoMerge && line.source === "merge"));
  return lines.length + (list.needs || []).length + due(list, { now: store.now(), waitDays: waitDaysOf(store) }).length;
}

async function answer(request, root) {
  if (request?.do === "state") return state(root);
  if (request?.do !== "github") return { ok: false, reason: "not a request of the section" };
  const repo = attempt(() => require("../dashboard/prs").githubRepo(root), null);
  if (!repo) return { ok: false, reason: "this project's origin is not on github.com" };
  const ok = await require("../dashboard/key-cli").openUrl(`https://github.com/${repo}`);
  return ok ? { ok } : { ok, reason: "the browser did not open" };
}

const request = attempt(() => JSON.parse(fs.readFileSync(0, "utf8")), null);
const root = attempt(() => require("../../hooks/pinned.js").gitPaths(process.cwd())?.top, null) || process.cwd();
answer(request, root).then((out) => process.stdout.write(`${JSON.stringify(out)}\n`), (error) => { process.stderr.write(`menu-section: ${require("../checks/secrets").errorLine(error)}\n`); process.exitCode = 1; });
