// Dependencies-installed stop (#1154): before any lane runs here, a checkout where no declared dependency resolves
// (Node's own lookup: this folder and every ancestor) gets one named line instead of a lane's "Cannot find module".
const fs = require("node:fs");
const path = require("node:path");

const TOOLS = /^(?:node|npm|npx|yarn|pnpm)$/;
const INSTALLS = /\b(?:npm\s+(?:ci|install|i)|yarn|pnpm\s+install)\b/;

/** The first program of a command: leading VAR=value words, quotes, path and .cmd/.exe taken off */
function tool(command) {
  const words = String(command).trim().replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)+/, "").match(/^(?:"[^"]*"|'[^']*'|\S+)/);
  return path.basename((words?.[0] || "").replace(/^["']|["']$/g, "").replace(/\\/g, "/")).replace(/\.(?:cmd|exe)$/i, "").toLowerCase();
}

/** The stop line, or null (resolves, PnP, NODE_PATH, no dependencies, no node lane, a lane installs, unreadable package.json) */
function stop(ctx, lanes) {
  const commands = lanes.map((lane) => lane.command);
  if (!commands.some((command) => TOOLS.test(tool(command))) || commands.some((command) => INSTALLS.test(command))) return null;
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(path.join(ctx.root, "package.json"), "utf8").replace(/^\uFEFF/, "")); } catch { return null; }
  const [name] = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }).sort();
  if (!name || process.env.NODE_PATH) return null;
  for (let dir = path.resolve(ctx.root), up = null; dir !== up; up = dir, dir = path.dirname(dir))
    if ([`node_modules/${name}/package.json`, ".pnp.cjs", ".pnp.js"].some((file) => fs.existsSync(path.join(dir, file)))) return null;
  const link = path.join(ctx.root, "node_modules");
  let broken = false;
  try { fs.lstatSync(link); broken = !fs.existsSync(link); } catch { /* no node_modules at all */ }
  const linked = (ctx.config.devEnv?.linkDirs || []).includes("node_modules");
  const why = broken
    ? linked ? "node_modules here is a broken link, its link target is missing: run npm install in the main checkout" : "node_modules here is a broken link, its target is gone"
    : `${name} and the other declared packages do not resolve from ${ctx.root}; run npm install here, or link the main checkout's node_modules (devEnv.linkDirs)`;
  return `dependencies missing in this checkout: ${why}`;
}

module.exports = { stop };
