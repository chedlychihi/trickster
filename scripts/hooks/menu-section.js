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
  const night = attempt(() => (nightOn(root) ? get(root, "nightRun").entry : null), null);
  return {
    dir: path.resolve(__dirname, "..", ".."),
    night: night ? night.value : null,
    nightSince: night ? night.at : null,
    autoMerge: attempt(() => get(root, "autoMerge").value === "on", false),
    repo: attempt(() => githubRepo(root), null),
    titles: attempt(() => Object.fromEntries(require("../story/store").openStore(root).read().items.map((item) => [item.id, shortOf(item)])), {}),
  };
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
answer(request, root).then((out) => process.stdout.write(`${JSON.stringify(out)}\n`), (error) => { process.stderr.write(`menu-section: ${error.message}\n`); process.exitCode = 1; });
