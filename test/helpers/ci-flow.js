// The generated CI workflow in fixtures (docs/specs/ci-route.md, value 8): the trickster repository is a local source
// repository that git reaches through insteadOf (never the network), the saved pin is what `trickster update` leaves,
// and the workflow's text is whatever `trickster setup` writes for that pin.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, saveCopy, PIN, ROOT } = require("./project");
const { sourceRepo } = require("./source");
const { defaultSource } = require("../../scripts/install/source");
const { NAMES } = require("./ci-clock");

const FLOW = ".github/workflows/trickster-ci.yml";
let source;

/** The trickster repository, tagged v<PIN>; one per test process */
function trickster() {
  if (!source) { source = sourceRepo(); process.once("exit", source.cleanup); }
  return source;
}

/** git reads the public trickster URL from `dir` (a missing folder: a source nobody can read) */
const publicEnv = (dir = trickster().dir) => ({ GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `url.${dir}.insteadOf`, GIT_CONFIG_VALUE_0: defaultSource() });

/** What `trickster update` of PIN leaves in <main>/.trickster/pkg: the verified copy, the tag's commit and its source */
function savedPin(main) {
  const commit = trickster().commitOf(`v${PIN}`);
  saveCopy(main);
  const file = path.join(main, ".trickster", "pkg", `v${PIN}.json`);
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), commit, source: defaultSource() }));
  fs.writeFileSync(path.join(main, ".trickster", "pkg", "current.json"), JSON.stringify({ version: PIN }));
  return commit;
}

const cli = (cwd, args, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], {
  cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...publicEnv(), ...env },
});

/** `setup --detect`, then `setup --answers` with what it proposes: { status, text } */
function setup(p, env) {
  const found = cli(p.main, ["setup", "--detect"], env);
  if (found.status !== 0) throw new Error(`setup --detect: ${found.stderr}`);
  const file = path.join(p.dir, "answers é.json");
  fs.writeFileSync(file, JSON.stringify(JSON.parse(found.stdout).answers));
  const run = cli(p.main, ["setup", "--answers", file], env);
  return { status: run.status, text: `${run.stdout}\n${run.stderr}` };
}

/** A project with a saved pin whose config is on `prGate`; `extra`: other config keys */
function configured(t, prGate = { ci: "github", requiredChecks: NAMES }, { template, ...extra } = {}) { // template: a templateSet (#711)
  const p = (template || { copy: project }).copy(t, { config: minimalConfig({ branches: { base: "main", live: "main" }, prGate, ...extra }) });
  p.commit = savedPin(p.main);
  p.flow = path.join(p.main, FLOW);
  p.config = path.join(p.main, "trickster.config.json");
  return p;
}

let text;
/** The workflow setup writes for the saved pin, or null while it writes none */
function flowText() {
  if (text !== undefined) return text;
  const cleanups = [];
  try {
    const p = configured({ after: (fn) => cleanups.push(fn) });
    setup(p);
    text = fs.existsSync(p.flow) ? fs.readFileSync(p.flow, "utf8") : null;
  } finally { for (const fn of cleanups) fn(); }
  return text;
}

/** The generated workflow as base files ({} while setup writes none, so a base without it is what the test gets) */
const flowFiles = () => (flowText() === null ? {} : { [FLOW]: flowText() });

/** A PR with an older pinned file (old, unknown or legacy-current commit) and the fixed one (current): `head` selects a changed workflow or deletes it. */
function pinMerge(t, { dev = false, base = "old", head } = {}) {
  const { gating } = require("./merge-gate");
  const { gitIn } = require("./project");
  const { put, read } = require("./ship");
  const p = gating(t, { prGate: { ci: "github", requiredChecks: NAMES }, ...(dev ? { trickster: "dev", channel: "dev" } : {}) });
  const current = savedPin(p.main), old = "a".repeat(40), unknown = "b".repeat(40);
  fs.writeFileSync(path.join(p.main, ".trickster/pkg/v0.0.1.json"), JSON.stringify({ version: "0.0.1", commit: old }));
  assertFlow();
  const { legacy } = require("../../scripts/install/ci-workflow-legacy"), { limitsOf } = require("../../scripts/install/ci-workflow");
  const text = (which) => (which === "current" ? flowText() : legacy({ old, unknown, legacy: current }[which], limitsOf())); // #846: the fixed text holds no commit
  p.commit(FLOW, text(base), "base workflow");
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  if (head === null) { gitIn(p.wt, "rm", "-q", FLOW); gitIn(p.wt, "commit", "-qm", "delete workflow"); }
  else if (head) p.commit(FLOW, text(head), "pin workflow");
  else p.commit("A/input.txt", "two");
  const pr = { number: 1, baseRefName: "main", headRefOid: p.publish() };
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [] }));
  p.route = () => require("../../scripts/ship/ci-merge").route(require("../../scripts/ship/context").context(p.wt),
    { config: require("../../scripts/lib/config").withDefaults(read(path.join(p.main, "trickster.config.json"))) }, pr);
  return p;
}
function assertFlow() { if (!flowText()) throw new Error(`setup wrote no ${FLOW}`); }

/** `text` with the lane jobs' time limit per system (#699; the one fixed text of #870 has a lane job per system), or with the one number of the files before it */
const withLimits = (text, linux, windows) => [["ubuntu", linux], ["windows", windows]].reduce((out, [system, minutes]) =>
  out.replace(new RegExp(String.raw`(^  lanes-${system}:\n[\s\S]*?^    timeout-minutes: )\d+`, "m"), (_, head) => head + minutes), text);
const withLine = (text, value) => withLimits(text, value, value);

const PLAN_LINE = "          GH_TOKEN: ${{ github.token }}\n";
/** `text` as it was before #1269: the plan step of runs on main and at night without the token (fails when it has none) */
function beforeTimes(text) {
  const [head, main, ...more] = text.split(/(?=^        id: all$)/m);
  const end = main?.indexOf("\n\n  lanes-ubuntu:") ?? -1;
  if (end < 0 || more.length || !main.slice(0, end + 1).includes(PLAN_LINE)) throw new Error("the plan step of runs on main has no GH_TOKEN");
  return head + main.replace(PLAN_LINE, "");
}

/** A template filled with the steps written before #1326 (item 11 keeps them as trickster-ci-steps-1307.yml), as a release then wrote it */
function oldWorkflow(name) {
  const file = (one) => path.join(ROOT, "scripts", "install", one);
  const read = (one) => fs.readFileSync(file(one), "utf8").replace(/\r\n/g, "\n");
  const steps = read(fs.existsSync(file("trickster-ci-steps-1307.yml")) ? "trickster-ci-steps-1307.yml" : "trickster-ci-steps.yml")
    .split("__OWNER__").join(require("../../hooks/pinned").OWNER);
  const { linux, windows } = require("../../scripts/install/ci-workflow").limitsOf();
  return read(name).split("__STEPS__\n").join(steps).replace("__LINUX__", String(linux)).replace("__WINDOWS__", String(windows))
    .replace("__LIMIT__", `\${{ matrix.os == 'windows-latest' && ${windows} || ${linux} }}`);
}

module.exports = { FLOW, trickster, publicEnv, savedPin, cli, setup, configured, flowText, flowFiles, pinMerge, withLine, withLimits, beforeTimes, oldWorkflow };
