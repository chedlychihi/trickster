// The suggested tools and their install commands (docs/specs/switch-part-c.md, Spec values 3). An install command is
// read only from the config at origin/<base> of the main checkout (a branch or worktree cannot plant one), only ever
// printed and never run: the owner runs installs. `trickster tools`: one line per tool, "✅ <name>" or
// "❌ <name>: <install>". Tests: test/switch-part-c-tools.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadConfig, parseConfig, withDefaults, CONFIG_FILE } = require("../lib/config");
const { mainCheckout } = require("../lib/main-checkout");
const { installedTools } = require("./analyse");
const { readRecord } = require("./rtk-hook");

const DEFAULTS = withDefaults({}).tools.suggested.map(({ name }) => ({ name }));

/** [{ name, install? }] from origin/<base>'s config; no readable base config: the default names without installs */
function suggestedTools(root, { base } = {}) {
  let main;
  try { main = mainCheckout(root); } catch { return DEFAULTS; }
  // no base given: the main checkout's base, else its live branch (a one-branch project keeps the default base "dev")
  let branches = [base];
  if (!base) { try { const { branches: known } = loadConfig(main) || withDefaults({}); branches = [known.base, known.live]; } catch { return DEFAULTS; } }
  for (const branch of branches) {
    try {
      execFileSync("git", ["check-ref-format", "--branch", branch], { cwd: main, windowsHide: true, timeout: 10000, stdio: "ignore" });
      const text = execFileSync("git", ["show", `refs/remotes/origin/${branch}:${CONFIG_FILE}`], { cwd: main, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "ignore"] });
      return parseConfig(text, `origin/${branch}:${CONFIG_FILE}`).tools.suggested;
    } catch { /* not on origin, or unreadable: the next one */ }
  }
  return DEFAULTS;
}

// wherever an install command can reach Claude (doctor --setup --json, trickster tools), it is labelled the owner's
const NOTE = "you run it; trickster never runs it";

/** The tools with whether this PC has them: [{ name, install, note, installed }] */
function toolStates(root, { env = process.env, home = env.USERPROFILE || env.HOME || os.homedir(), base } = {}) {
  const tools = suggestedTools(root, { base });
  const installed = installedTools(tools.map((one) => one.name), { home, env });
  // rtk: the one program trickster installs itself (docs/specs/only-rtk.md): there when its file is in ~/.trickster/bin, its version from the record
  const record = (() => { try { return readRecord(home); } catch { return null; } })();
  const own = fs.existsSync(path.join(home, ".trickster", "bin", process.platform === "win32" ? "rtk.exe" : "rtk"));
  return tools.map((one) => ({ ...one, ...(one.install ? { note: NOTE } : {}), installed: installed.includes(one.name) || (one.name === "rtk" && own),
    ...(one.name === "rtk" && record?.version && (own || installed.includes("rtk")) ? { version: record.version } : {}) }));
}

/** `trickster tools` */
function main() {
  for (const one of toolStates(process.cwd())) console.log(one.installed ? `✅ ${one.name}${one.version ? ` ${one.version}` : ""}` : `❌ ${one.name}${one.install ? `: ${one.install} (${NOTE})` : ""}`);
  return 0;
}

module.exports = { suggestedTools, toolStates, main };
