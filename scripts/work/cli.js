// `trickster work [--checks github|pc|default]` (#813, #1491): print where agents check and whether Away is on, or
// choose the place. Away is started and ended by the user's chat message alone (lib/workflow-mode). Only bin/trickster.js
// calls main; the owner's proof is Claude Code's Allow prompt on the verb, and a subagent only prints.
const { execFileSync } = require("node:child_process");
const WM = require("../lib/workflow-mode");

const USAGE = "trickster work [--checks github|pc|default]";
const fail = (text) => Object.assign(new Error(`trickster work: ${text}`), { plain: true });

function parse(args) {
  if (!args.length) return {};
  const [flag, value, ...more] = args;
  if (flag !== "--checks" || more.length) throw fail(`unexpected argument "${flag !== "--checks" ? flag : more[0]}"\nusage: ${USAGE}`);
  if (!["github", "pc", "default"].includes(value)) throw fail("--checks: choose github, pc or default");
  return { checks: value };
}

const clock = (at) => at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function main(args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  const started = Date.now();
  try {
    const options = parse(args);
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
    let config = require("../lib/config").loadConfig(root) || require("../lib/config").withDefaults({});
    const previous = WM.checksOf(root, config);
    if (options.checks) {
      const { stateDir } = require("../lib/main-checkout");
      const agent = process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(stateDir(root, { config }), started, ["work", ...args], undefined, true);
      if (agent) throw fail("a subagent may only print: the owner chooses where agents check");
      WM.setChecks(root, options.checks, { args: ["work", ...args] });
      config = require("../lib/config").loadConfig(root) || config;
    }
    const checks = WM.checksOf(root, config);
    out(`checks: ${checks.set} (${checks.from === "profile" ? "project" : checks.from})`);
    if (checks.note) out(checks.note);
    out(require("../story/builder-check").placeOf(root, config).line);
    if (options.checks === "github" && previous.set !== "github") out("GitHub checks take 3 to 8 minutes; private repositories may pay for Actions minutes. The draft branch is public in a public repository.");
    const state = WM.away(root), why = WM.awayWhy(root);
    out(`away: ${state ? `on, ${state.over ? "time was up at" : "until"} ${clock(state.until)}` : "off"}${why ? ` (away.json unreadable: ${why})` : ""}`);
    return 0;
  } catch (error) { err(error.plain ? error.message : `trickster work: ${error.message}`); return 1; }
}

module.exports = { main };
