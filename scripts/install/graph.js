// The code graph rebuilt after a merge (docs/specs/switch-part-c.md, Spec values 5): opt-in (graph.afterMerge, read
// from the base's config by `trickster merge`), only when the main checkout already has graphify-out/graph.json, is
// not busy and sits on origin/<base>. It starts `graphify update .` (code-only, AST; nothing from the config) detached
// in the main checkout, without a shell, with the first graphify on PATH outside the repository that is no .cmd/.bat
// shim. One at a time (<git common dir>/trickster/graph.lock). Silent: no output, whatever it skips.
// Tests: test/switch-part-c-start.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, spawn: realSpawn } = require("node:child_process");
const { busyReason } = require("./latest");
const { trustDir } = require("../lib/main-checkout");
const { pidAlive } = require("../lib/parent-watch");
const { backgroundEnv, belowNormal } = require("../lib/background");

const real = (file) => { try { const found = fs.realpathSync.native(file); return process.platform === "win32" ? found.toLowerCase() : found; } catch { return null; } };
const inside = (file, dir) => { const [a, b] = [real(file), real(dir)]; return Boolean(a && b) && (a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep)); };

/** The graphify program to run: absolute, outside `main`, never a .cmd/.bat shim (Windows runs those through cmd); or null */
function graphifyProgram(main, env) {
  const exts = process.platform === "win32"
    ? String(env.PATHEXT || ".COM;.EXE").split(";").map((ext) => ext.toLowerCase()).filter((ext) => ext && ![".cmd", ".bat"].includes(ext))
    : [""];
  for (const dir of String(env.PATH ?? env.Path ?? "").split(path.delimiter).filter((one) => one && path.isAbsolute(one))) {
    for (const ext of exts) {
      const file = path.join(dir, `graphify${ext}`);
      if (fs.existsSync(file) && fs.statSync(file).isFile() && !inside(file, main)) return file;
    }
  }
  return null;
}

/** { started: { command, args, options } } or { skipped: <why> } */
function graphAfterMerge(main, { config, base, env = process.env, spawn = realSpawn }) {
  if (config?.graph?.afterMerge !== true) return { skipped: "graph.afterMerge is off" };
  if (!fs.existsSync(path.join(main, "graphify-out", "graph.json"))) return { skipped: "no graphify-out/graph.json yet" };
  const busy = busyReason(main, base);
  if (busy) return { skipped: busy };
  const head = (ref) => spawnSync("git", ["rev-parse", ref], { cwd: main, encoding: "utf8", windowsHide: true }).stdout?.trim();
  if (!head("HEAD") || head("HEAD") !== head(`refs/remotes/origin/${base}`)) return { skipped: `the main checkout is not on origin/${base}` };
  const command = graphifyProgram(main, env);
  if (!command) return { skipped: "no graphify on PATH" };
  const lock = path.join(trustDir(main), "graph.lock");
  // shortcut: a reused pid skips one rebuild (the next merge runs it); add the start time if that ever shows
  try { const { pid } = JSON.parse(fs.readFileSync(lock, "utf8")); if (Number.isInteger(pid) && pid > 0 && pidAlive(pid)) return { skipped: "a graph update is running" }; } catch { /* none running */ }
  const args = ["update", "."];
  const options = { cwd: main, env: backgroundEnv(env, { gh: false, trickster: false }), shell: false, detached: true, stdio: "ignore", windowsHide: true };
  const child = spawn(command, args, options);
  belowNormal(child);
  child.on?.("error", () => {});
  child.unref?.();
  try { fs.mkdirSync(path.dirname(lock), { recursive: true }); fs.writeFileSync(lock, JSON.stringify({ pid: child.pid || 0, at: new Date().toISOString() })); } catch { /* the next merge may start another */ }
  return { started: { command, args, options } };
}

module.exports = { graphAfterMerge, graphifyProgram };
