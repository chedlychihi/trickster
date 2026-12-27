// #1317 (docs/specs/allow-questions.md, "The one table"): the sentence of every question before a change, one row per
// asking verb, switch, profile and writing setup flag. Only hooks/ask-gate.js reads it. A call with no row gets null.
// Tests: test/unit/ask-gate.test.js.
const fs = require("node:fs");
const path = require("node:path");

const hhmm = (at) => `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
const undo = (what, how = "tell Claude") => ` Undo: ${how} "${what}".`;
const same = (value) => `It is already ${value}, so that does not change.`; // a call that names the value in force
const Switches = () => require("./switches");
const WM = () => require("./workflow-mode");
const configOf = (root) => { const C = require("./config"); return (root && C.loadConfig(root)) || C.withDefaults({}); };
const shownValue = (value) => (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length) ? null
  : typeof value === "object" ? JSON.stringify(value) : String(value));

const SWITCH_WORDS = { localGate: "check risky changes on this PC first", approvalCarry: "keep a review after a clean update", behindOk: "add work that is slightly behind", dashboardStart: "start the dashboard with a session" };
/** `<name> <to>`; before: the value the hook reads now */
const SWITCH = {
  nightRun: (to, before, root) => (to === "off"
    ? `Turn off the night run?${Switches().get(root, "riskyMerge").value === "off" ? " Risky work waits for you again." : ""}${Switches().nightOn(root) ? undo(`night run until ${before}`, "type") : ""}`
    : `Let trickster also add risky work to the main version without asking, until ${to}? It only does this while auto merge is on (now ${Switches().get(root, "autoMerge").value}). Checks still run.${undo("night run off", "type")}`),
  autoMerge: (to) => (to === "on"
    ? `Let trickster add checked and reviewed work to the main version without asking you? Risky work waits for you, unless you allowed that too.${undo("auto merge off", "type")}`
    : `Stop trickster adding work to the main version without asking? Work already added stays.${undo("auto merge on", "type")}`),
  autoLook: (to) => (to === "on"
    ? `Let trickster add screen work without waiting for your Look OK, when the picture check matched it to the drawing? You get the pictures afterwards.${undo("auto look off", "type")}`
    : `Make screen work wait for your Look OK again? Work already added stays.${undo("auto look on", "type")}`),
  riskyMerge: (to, before) => `Set "add risky work without asking" to ${to}? It only does this while auto merge is on. Checks still run.${undo(`switch riskyMerge ${before}`, "type")}`,
};

const PLACE = { github: "on GitHub", pc: "on this PC", default: "where the project says" };
function work(args, root) {
  const config = configOf(root), said = [];
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (arg === "--away") {
      const given = String(args[++at] ?? ""), away = require("../work/cli").awayValue(given);
      if (away.off) {
        const ends = WM().currentMode(root, config) === "Away" ? WM().awayEndsAt(root) : null;
        said.push(`End away? Trickster asks you questions again.${ends ? undo(`away until ${hhmm(ends)}`) : ""}`);
      } else {
        const until = away.open ? "you type back (24 hours at most)" : given.includes(":") ? given : hhmm(away.until);
        said.push(`Set trickster to away until ${until}? It works without asking you; some changes wait for you.${undo("back", "type")}`);
      }
    } else if (arg === "--checks") {
      const to = args[++at];
      if (!PLACE[to]) return null;
      const now = WM().checksOf(root, config), github = to === "github";
      const extra = !github ? "" : now.ci === "github" ? " Your branch is uploaded to GitHub (public in a public project) and it may cost GitHub minutes."
        : " This project does not check on GitHub, so they still run on this PC.";
      said.push(`Let agents test their finished work ${PLACE[to]}? The checks before a merge stay where they are.${extra}${undo(`let agents test ${PLACE[now.set]}`)}`);
    } else if (WM().PROFILES.includes(arg.toLowerCase())) {
      const before = WM().profileName(root, config);
      const to = arg.toLowerCase(), stays = "This sets how much runs at once, how plans are checked and which tests run while building. The required tests and reviews before a merge stay.";
      said.push(to === before ? `Change the work speed? ${same(before)} ${stays}` : `Change the work speed from ${before} to ${to}? ${stays}${undo(`work speed ${before}`)}`);
    } else return null;
  }
  return said.join(" ") || null;
}

function profile(args, root) {
  if (args[0] === "--ci") {
    return args.length < 2 ? null : `Change which systems GitHub tests on, for everyone in this project (${args.slice(1).join(", ")})? Code stays.`; // the earlier systems are GitHub's to say, so no undo names them
  }
  let name, story = null, clear = false;
  const knobs = [];
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (arg === "--story") story = args[++at];
    else if (arg === "--clear") clear = true;
    else if (arg === "--proof" || arg === "--ci-parallel") knobs.push({ key: arg === "--proof" ? "proof" : "parallel", to: clear ? null : args[++at] });
    else if (!arg.startsWith("-") && !name) name = arg;
    else return null;
  }
  const Profile = require("./profile");
  if (name && !require("./config-profiles").NAMES.includes(name)) return null;
  const table = require("../profile/ci").configOf(root, true).prGate.profiles;
  const { stateDir, trustDir } = require("./main-checkout");
  const state = Profile.readState(trustDir(root), stateDir(root, { config: configOf(root) }), () => {});
  const id = story === null ? null : Number(story);
  const now = Profile.current(table.default, state, id, () => {}).name;
  const task = id === null ? "" : `for task ${id}`, said = []; // one sentence for each part of the call
  if (name || (clear && !knobs.length)) {
    const cleared = id === null ? { ...state, clone: undefined } : { ...state, stories: { ...state.stories, [id]: undefined } };
    const to = name || Profile.current(table.default, cleared, id, () => {}).name;
    const what = `Change how strictly work is checked, ${task || "in this copy of the project"}`;
    const drops = clear ? " It also drops your own proof and parallel-run choices." : "";
    const only = drops && !knobs.length ? " The undo brings back the profile only, not your proof and parallel-run choices." : ""; // #1328 value 12
    said.push(to === now ? `${what}? ${same(now)}${drops} Your code stays.` : `${what}, from ${now} to ${to}?${drops} Your code stays.${undo(`check profile ${now}`)}${only}`);
  }
  if (knobs.length) {
    const held = Profile.overridesOf(state, id), onOff = (value) => (value ? "on" : "off");
    const words = knobs.map(({ key, to }) => `${key === "proof" ? "proof" : "parallel runs"}: ${to ?? "the profile's own"}`);
    const before = knobs.map(({ key }) => (key === "proof" ? `proof ${held.proof ?? table[now].proof}` : `parallel runs ${onOff(held.parallel ?? table[now].ci.parallel)}`));
    said.push(`Change how tests prove a change on this PC${task && ` ${task}`} (${words.join(", ")})? Your code stays.${undo(`set it back to ${before.join(", ")}`)}`);
  }
  return said.join(" ") || null;
}

/** `set --ready`: the rows of the change list `settings --ready` prints */
function ready(words, root) {
  const lines = [];
  require("../settings/ready").run(root, words, { write: false, out: (line) => lines.push(line) });
  const rows = lines.slice(1, -1).map((row) => row.replace(/: ([^:]*) -> /, " from $1 to "));
  return rows.length ? `Change these settings, only in this copy of the project: ${rows.join(", ")}? The team's settings stay.${undo("set them back")}` : null;
}

function cloneSetting(verb, args, root) {
  const Settings = require("./settings");
  if (verb === "set" && args[0] === "--ready") return ready(args.slice(1), root);
  if (verb === "set" && args[0] === "--reset") {
    const held = Object.entries(Settings.inspect(Settings.readState(root).entries).good).map(([key, one]) => `${key} ${shownValue(one.value) ?? "empty"}`);
    return `Remove every setting made with "trickster set" in this copy of the project${held.length ? ` (${held.join(", ")})` : ""}? This has no undo.`;
  }
  const clear = verb === "unset" || args[0] === "--unset";
  const [key, raw] = verb === "set" && clear ? [args[1]] : args;
  if (!key || key.startsWith("-") || (!clear && raw === undefined)) return null;
  const config = configOf(root), found = Settings.resolve(key, { profile: WM().profileName(root, config) });
  if (found.refusal) return null;
  const before = shownValue(Settings.valueOf(config, found.key));
  const to = shownValue(clear ? Settings.valueOf(Settings.teamOf(root).config, found.key) : Settings.parseValue(raw)) ?? (clear ? "the project's own" : "empty");
  const label = require("../settings/ready-table").QUESTIONS.find((one) => one.knobs.some((knob) => found.key === knob || found.key.endsWith(`.${knob}`)))?.label || key;
  if (before === to) return `Change ${label}, only in this copy of the project? ${same(before)} The team's settings stay.`;
  return `Change ${label}${before === null ? "" : ` from ${before}`} to ${to}, only in this copy of the project? The team's settings stay.${before === null ? "" : undo(`set it back to ${before}`)}`;
}

function approve([lane], root) {
  const config = configOf(root);
  const command = require("../lanes/unapproved").laneRows(config).find((one) => one.name === lane)?.command;
  const { HIDING, testParts } = require("../lanes/approval");
  if (!command || HIDING.test(command)) return null; // approve itself refuses these
  const pass = [...new Set(config.env.pass)];
  return `Allow trickster to run this command in this copy of the project whenever it tests: ${command}? Your project files stay. If the command changes, it asks again${testParts(command) ? ", except for the names of its test files" : ""}.${pass.length ? ` It also gets ${pass.join(", ")}.` : ""}`;
}

const pc = (what, undoing, tail) => `${what}? ${tail}${undo(undoing)}`;
const SETUP = {
  "--answers": ([file], root, cwd) => {
    let answers;
    try { answers = JSON.parse(fs.readFileSync(path.resolve(cwd, require("../hooks/own-paths").typed(file)), "utf8").replace(/^\uFEFF/, "")); } catch { throw Object.assign(new Error(`Cannot read ${file}`), { refuse: true }); }
    const repo = answers?.repo || {}, create = ["private", "public"].includes(repo.create) ? repo.create : null;
    const parts = ["It writes its settings, CLAUDE.md and workflow files", answers?.extras?.allow === true && "lets Claude run trickster, tests and everyday git steps without asking",
      repo.init && "starts git here", repo.commit && "makes a first commit", create && `creates a ${create} project on GitHub`].filter(Boolean);
    return `Set up trickster in this project? ${parts.join(", ")}. Undo: tell Claude "undo the trickster setup"${create ? "; the GitHub project stays until you delete it" : ""}.`;
  },
  "--allow": () => `Let Claude run trickster, tests and everyday git steps without asking, for everyone who uses this project's settings?${undo("remove the allow rules")}`,
  "--ship": ([value]) => (value === "ask" || value === "free"
    ? `Make trickster ${value === "ask" ? "ask before it sends or adds work" : "send and add work without asking"}, for everyone in the project? Code stays.${undo(`setup --ship ${value === "ask" ? "free" : "ask"}`)}`
    : null),
  "--statusline": ([replace]) => `Show trickster's agents in the status line, only in this copy of the project?${replace === "--replace" ? " It replaces your own status line." : ""}${undo("remove the status line")}`,
  "--rtk": () => pc("Add the rtk helper for Claude on this PC, for all your projects", "remove rtk", "Your project files stay."),
  "--remove-rtk": () => pc("Remove the rtk helper for Claude on this PC, for all your projects", "add rtk", "Your project files stay."),
  "--shim": () => pc("Add the trickster command in your own terminal on this PC", "remove the terminal command", "Projects stay."),
  "--remove-shim": () => pc("Remove the trickster command in your own terminal on this PC", "add the terminal command", "Projects stay."),
};

/** verb -> (args, root, cwd) => sentence or null */
const ROWS = {
  switch: ([name, given], root) => {
    const S = Switches(), row = S.SWITCHES.find((one) => one.name === name);
    if (!row || given === undefined) return null;
    const to = given === "--clear" ? row.default : String(S.parseValue(row, given));
    const before = S.get(root, name).value;
    return SWITCH[name] ? SWITCH[name](to, before, root) : `Set "${SWITCH_WORDS[name] || name}" to ${to}? Your files stay.${undo(`switch ${name} ${before}`, "type")}`;
  },
  work,
  profile,
  set: (args, root) => cloneSetting("set", args, root),
  unset: (args, root) => cloneSetting("unset", args, root),
  approve,
  // a second flag is a call setup refuses or ignores: no sentence may stand for only part of it
  setup: ([flag, ...rest], root, cwd) => (Object.hasOwn(SETUP, flag || "") && !rest.some((one) => one.startsWith("--") && !(flag === "--statusline" && one === "--replace"))
    ? SETUP[flag](rest, root, cwd) : null),
  "first-push": () => "Upload this project's main version to GitHub for the first time? Your files stay. This has no undo here.",
  audit: (args) => (args.includes("--stories") ? `Add the proposed tasks to trickster's to-do list? Your code stays.${undo("remove those tasks")}` : null),
  ship: () => `Send this work to GitHub for review? The main version stays.${undo("close the pull request")}`,
  merge: (args) => {
    const pr = args.find((one) => /^\d+$/.test(one)), max = args.includes("--max") && args[args.indexOf("--max") + 1];
    const what = args.includes("--train") ? (max ? `up to ${max} ready pull requests` : "every ready pull request") : pr ? `pull request ${pr}` : null;
    return what ? `Add ${what} to the project's main version?${undo("revert it")}` : null;
  },
};

/** The sentence of one change, on one line; null: no row. Throws with `refuse` set when the call must not run at all */
function sentence(verb, args, { root, cwd }) {
  return ROWS[verb](args, root, cwd)?.replace(/[\r\n]+/g, " ") ?? null;
}

module.exports = { sentence, VERBS: Object.keys(ROWS) };
