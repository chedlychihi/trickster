// `trickster work [<profile>] [--away <hours|HH:MM|open|off>]` (#813, values 6-7, 11): print or choose the
// clone's work profile and away. Only bin/trickster.js calls main; the owner's proof is Claude Code's Allow prompt on the
// verb (as for `trickster profile`), and a subagent only prints. Every value is checked before anything is written.
const { execFileSync } = require("node:child_process");
const WM = require("../lib/workflow-mode");

const USAGE = "trickster work [<profile>] [--away <hours|HH:MM|open|off>] [--checks github|pc|default]";
const fail = (text) => Object.assign(new Error(`trickster work: ${text}`), { plain: true });

/** --away's value as { off } | { open } | { until: Date }; more than 24 h or unreadable throws */
function awayValue(text, now = new Date()) {
  const value = String(text ?? "").trim().toLowerCase();
  if (value === "off") return { off: true };
  if (value === "open") return { open: true };
  const clock = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (clock) {
    if (Number(clock[1]) > 23 || Number(clock[2]) > 59) throw fail(`--away ${text}: not a time of day`);
    return { until: WM.nextMorning(`${clock[1].padStart(2, "0")}:${clock[2]}`, now) };
  }
  const hours = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
  if (!(hours > 0 && hours <= 24)) throw fail(`--away ${text}: use hours (above 0, at most 24), HH:MM, open or off; away never lasts over 24 h`);
  return { until: new Date(now.getTime() + hours * 3600e3) };
}

function parse(args) {
  const out = {};
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (arg === "--away" && !("away" in out)) {
      if (args[at + 1] === undefined) throw fail(`--away needs a value\nusage: ${USAGE}`);
      out.away = awayValue(args[++at]);
    } else if (arg === "--checks" && out.checks === undefined) {
      const value = args[++at];
      if (!["github", "pc", "default"].includes(value)) throw fail("--checks: choose github, pc or default");
      out.checks = value;
    } else if (!arg.startsWith("--") && out.profile === undefined) {
      if (!WM.PROFILES.includes(arg.toLowerCase())) throw fail(`unknown profile "${arg}"; choose ${WM.PROFILES.join(", ")}`);
      out.profile = arg.toLowerCase();
    } else throw fail(`unexpected argument "${arg}"\nusage: ${USAGE}`);
  }
  return out;
}

const when = (at) => at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function main(args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  const started = Date.now();
  try {
    const options = parse(args);
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
    let config = require("../lib/config").loadConfig(root) || require("../lib/config").withDefaults({});
    const previous = WM.checksOf(root, config);
    if (options.profile || options.away || options.checks) {
      const { stateDir } = require("../lib/main-checkout");
      const agent = process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(stateDir(root, { config }), started, ["work", ...args], undefined, true);
      if (agent) throw fail("a subagent may only print: the owner chooses the profile and away");
      if (options.checks) { WM.setChecks(root, options.checks, { args: ["work", ...args] }); config = require("../lib/config").loadConfig(root) || config; }
      if (options.profile) WM.setProfile(root, options.profile);
      if (options.away?.off) WM.endAway(root);
      else if (options.away) WM.startAway(root, { until: options.away.until });
    }
    const mode = WM.currentMode(root, config); // after the writes: an old night or an ended away is settled here
    const name = WM.profileName(root, config);
    const ends = mode === "Away" ? WM.awayEndsAt(root) : null;
    out(`work: ${name}`);
    const checks = WM.checksOf(root, config);
    out(`checks: ${checks.set} (${checks.from === "profile" ? `profile ${name}` : checks.from})`);
    if (checks.note) out(checks.note);
    out(require("../story/builder-check").placeOf(root, config).line);
    if (options.checks === "github" && previous.set !== "github") out("GitHub checks take 3 to 8 minutes; private repositories may pay for Actions minutes. The draft branch is public in a public repository.");
    const Switches = require("../lib/switches");
    if (Switches.nightOn(root)) out(Switches.switchLine(root, "nightRun"));
    out(`away: ${mode === "Away" ? `on${ends ? `, until ${when(ends)}` : ""}` : "off"}`);
    if (options.away && !options.away.off) out(require("../story/ready-list").PREPARATION); // #1318
    if (options.profile) out(require("../settings/ready").worksAs(root, name)); // #1211
    return 0;
  } catch (error) { err(error.plain ? error.message : `trickster work: ${error.message}`); return 1; }
}

module.exports = { main, awayValue };
