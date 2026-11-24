// `trickster init` (spec Flow 1-3): the setup Q&A in four rounds, in the user's own interactive terminal (a run without
// one is refused). Each round's answers are saved in the clone's trust folder (<git common dir>/trickster/), so Ctrl-C
// or a crash leaves no config and the re-run resumes. The summary shows every command; only the ones the user approves
// (typed, per clone, scripts/lanes/approval.js) are probed, a failing or unapproved one is named and asked again. Then
// .trickster/ goes into .gitignore once and the config is written in one atomic write, the clone gets its letter, the
// pinned copy is saved (update.js) and core.hooksPath is set only after the typed OK (git-hooks.js). It ends with the
// suggested tools, a skill-gap story when a need was named, the Playwright browser offered for a UI (never run),
// the setup check and the walkthrough (skill `where`). Tests: test/journeys/installer.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { gitPaths } = require("../../hooks/pinned");
const { CONFIG_FILE, FORMAT, validateConfig, withDefaults } = require("../lib/config");
const { trustDir, stateDir } = require("../lib/main-checkout");
const { readJson, writeJson, writeText } = require("../lib/artifacts");
const { approve } = require("../lanes/approval");
const { runLane } = require("../lanes/runner");
const { cloneIdOf, setCloneId } = require("../story/clone");
const { analyse } = require("./analyse");
const { update, VERSION } = require("./update");
const { prepareSettings, SETTINGS } = require("./plugin-settings");

const ROOT = path.join(__dirname, "..", "..");
const SUGGESTED = withDefaults({}).tools.suggested;
const PLAYWRIGHT = "npx playwright install chromium";

const gitName = (cwd) => { try { return execFileSync("git", ["config", "user.name"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const isYes = (answer) => /^y(es)?$/i.test(String(answer ?? "").trim());

/** The four rounds: each asks its questions (defaults from the current config, else what analyse found) */
const ROUNDS = [
  ["project", "the project", async (q, d) => ({
    name: await q("Project name", d.name),
    owner: await q("GitHub login of the owner (the playbook's owner part applies to their clone)", d.owner),
    brief: await q("One paragraph on what the project is (the job card's brief; empty for none)", d.brief),
    clone: await q("This clone's letter (a; b for a second clone)", d.clone),
  })],
  ["branches", "branches", async (q, d) => ({
    base: await q("Base branch (stories branch from it, PRs go to it)", d.base),
    live: await q("Live branch (a hotfix starts here)", d.live),
  })],
  ["lanes", "test lanes (only the lanes a change touches run)", async (q, d, out) => {
    const lanes = [];
    for (const lane of d.lanes) {
      const command = await q(`Lane ${lane.name}: its command, - to drop it`, lane.command);
      if (command !== "-") lanes.push({ ...lane, command });
    }
    for (;;) {
      const more = await q("Another lane as name=command (empty when done)", "");
      const found = /^([A-Za-z0-9][A-Za-z0-9._-]*)=(.+)$/.exec(more);
      if (!more) return lanes;
      if (found && !lanes.some((lane) => lane.name === found[1])) lanes.push({ name: found[1], command: found[2].trim(), files: ["**"] });
      else out(`Not a new lane: ${more} (name=command, a name not used yet)`);
    }
  }],
  ["extras", "UI, Codex and skills", async (q, d, out) => {
    const ui = isYes(await q("UI: does this project have screens (a screenshot lane, your Look OK before merge)? yes/no", d.ui ? "yes" : "no"))
      ? { command: await q("Screenshot lane: the dev server's command", d.ui?.command || "npm run dev"), url: await q("Screenshot lane: its URL", d.ui?.url || "http://localhost:3000") }
      : null;
    let codex = false;
    if (d.codexFound) codex = isYes(await q("Codex found: run Codex jobs too? yes/no", d.codex === false ? "no" : "yes"));
    else out("Codex not found: Codex jobs stay off (codex.enabled false, no Codex inbox).");
    const need = await q("Work here that no skill covers, e.g. writing a research paper (empty for none)", "");
    return { ui, codex, need };
  }],
];

/** The config these answers make, over the current one (its other keys kept) */
function configOf(answers, current = {}) {
  const { project: p, branches: b, lanes, extras } = answers;
  const config = { ...current, version: FORMAT, trickster: VERSION, project: { ...current.project, name: p.name } };
  for (const key of ["owner", "brief"]) { if (p[key]) config.project[key] = p[key]; else delete config.project[key]; }
  config.branches = { ...current.branches, base: b.base, live: b.live, protected: [...new Set([b.live, b.base])] };
  config.lanes = lanes;
  if (lanes.length) config.fallbackLane = lanes.some((lane) => lane.name === current.fallbackLane) ? current.fallbackLane : lanes[0].name;
  else delete config.fallbackLane;
  if (extras.ui) config.ui = { lookStep: true, uxReviewer: true, ...current.ui, screenshotLane: { ...current.ui?.screenshotLane, command: extras.ui.command, url: extras.ui.url } };
  else delete config.ui;
  config.codex = { ...current.codex, enabled: extras.codex };
  return config;
}

/** Probes each lane after its typed approval; a failing or unapproved one is named and asked again (or dropped) */
async function probe(top, trust, answers, { ask, out, err, save }) {
  const lanes = answers.lanes;
  for (let at = 0; at < lanes.length;) {
    const lane = lanes[at];
    let why = "not approved";
    if (await approve(trust, lane.command, { isTTY: true, ask, err })) {
      out(`Probing lane ${lane.name}: ${lane.command}`);
      const result = await runLane(top, lane, { trust });
      if (result.status === "green") { out(`  passed (${result.seconds.toFixed(1)} s)`); at += 1; continue; }
      why = result.reason === "timeout" ? "the probe timed out" : `the probe failed (${result.error || `exit ${result.code}`})`;
      out(`  ${lane.command}: ${why}`);
    }
    const next = String(await ask(`Lane ${lane.name}: ${why}. New command, - to drop it [${lane.command}]: `) ?? "").trim();
    if (next === "-") lanes.splice(at, 1);
    else if (next) lane.command = next;
    save();
  }
}

/** true when a .gitignore of this checkout ignores `name/` (git decides; a global or info/exclude rule does not count:
 * the other clone would not have it) */
function ignoredHere(top, name) {
  const ran = spawnSync("git", ["check-ignore", "-v", "--no-index", "--", `${name}/`], { cwd: top, encoding: "utf8", windowsHide: true });
  const found = /^(.*):\d+:(.*)\t/.exec(ran.stdout || "");
  if (ran.status !== 0 || !found || found[2].startsWith("!")) return false;
  const source = path.resolve(top, found[1]);
  return path.basename(source) === ".gitignore" && !path.relative(top, source).startsWith("..");
}

/** Adds `<state dir>/` to .gitignore (one atomic write) unless git already ignores it there */
function gitignore(top, dir) {
  const name = dir.replace(/\\/g, "/").replace(/\/$/, "");
  if (ignoredHere(top, name)) return false;
  const file = path.join(top, ".gitignore");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  writeText(file, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${name}/\n`);
  return true;
}

/** The walkthrough: skill `where`'s section of that name (one home for init, /where and /skills) */
function walkthrough() {
  const text = fs.readFileSync(path.join(ROOT, "skills", "where", "SKILL.md"), "utf8").replace(/\r\n/g, "\n");
  return /\n## Walkthrough\n([\s\S]*?)(?=\n## |$)/.exec(text)?.[1].trim() || "The walkthrough: type /where in a session.";
}

async function runInit(root, { isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY), ask, out = console.log, err = (line) => process.stderr.write(`${line}\n`), source, env = process.env, home = os.homedir() } = {}) {
  if (!isTTY) { err("trickster init: refused. Run it in your own interactive terminal: its answers and approvals are typed by you (never by an agent, a pipe or a flag)."); return 1; }
  const where = gitPaths(root);
  if (!where) { err(`trickster init: not in a git checkout: ${root}`); return 1; }
  const { top } = where;
  prepareSettings(top); // fail before any question; prepare again before the approved write
  const configFile = path.join(top, CONFIG_FILE);
  let current = {};
  if (fs.existsSync(configFile)) {
    if (!isYes(await ask(`${CONFIG_FILE} exists. Type yes to run the setup again (your answers replace it; stories and state stay): `))) { out("Nothing changed."); return 0; }
    current = readJson(configFile, {}, { warn: err }) || {};
  }
  const trust = trustDir(top);
  const answersFile = path.join(trust, "init-answers.json");
  const answers = readJson(answersFile, {}, { warn: err }) || {};
  const save = () => writeJson(answersFile, answers);
  const facts = analyse(top, { env, home, suggested: SUGGESTED });
  const known = withDefaults(validateConfig(current).length ? {} : current);
  const defaults = {
    name: current.project?.name || facts.name, owner: current.project?.owner || gitName(top), brief: current.project?.brief || "",
    clone: cloneIdOf(stateDir(top, { config: known })) || "a", base: current.branches?.base || facts.base, live: current.branches?.live || facts.live,
    lanes: current.lanes || facts.lanes, ui: current.ui ? current.ui.screenshotLane : facts.ui, codex: current.codex?.enabled, codexFound: facts.codex,
  };
  if (Object.keys(answers).length) out(`Resuming from your saved answers (${Object.keys(answers).join(", ")}).`);
  out(`trickster ${VERSION} setup for ${top}${facts.languages.length ? ` (${facts.languages.join(", ")})` : ""}`);
  const q = async (question, fallback) => { const answer = String(await ask(`${question} [${fallback}]: `) ?? "").trim(); return answer || fallback; };
  for (const [index, [key, title, round]] of ROUNDS.entries()) {
    out(`Round ${index + 1} of ${ROUNDS.length}: ${title}`);
    if (answers[key]) { out("  from your saved answers"); continue; }
    answers[key] = await round(q, defaults, out);
    save();
  }
  let config = configOf(answers, current);
  out("Summary");
  out(`  project ${config.project.name}; branches: base ${config.branches.base}, live ${config.branches.live}, protected ${config.branches.protected.join(", ")}`);
  out(`  lanes: ${config.lanes.map((lane) => `${lane.name} (${lane.files.join(", ")})`).join("; ") || "none"}`);
  out(config.codex.enabled ? "  Codex jobs: on; Codex inbox: on" : "  Codex jobs: off");
  if (facts.tools.missing.length) out(`  Suggested personal tools (optional, never required): ${facts.tools.missing.join(", ")}`);
  out("Commands it will run (each only after your typed approval in this clone):");
  for (const lane of config.lanes) out(`  lane ${lane.name}: ${lane.command} (probed now)`);
  if (config.ui) out(`  screenshot lane: ${config.ui.screenshotLane.command} (the dev server; not probed, it keeps running)`);
  await probe(top, trust, answers, { ask, out, err, save });
  config = configOf(answers, current);
  const problems = validateConfig(config);
  if (problems.length) { err(`trickster init: the config would not be valid: ${problems.join("; ")}. Your answers are saved: run init again.`); return 1; }
  const saveSettings = prepareSettings(top);
  out(`  ${SETTINGS}: marketplace ${require("../../hooks/pinned").OWNER}/trickster#v${VERSION}, enable trickster@trickster`);
  if (!isYes(await ask(`Type yes to write ${CONFIG_FILE}, merge ${SETTINGS} and add ${withDefaults(config).state.dir}/ to .gitignore: `))) { out("Nothing written; your answers are saved for the next run."); return 1; }
  saveSettings();
  if (gitignore(top, withDefaults(config).state.dir)) out(`Added ${withDefaults(config).state.dir}/ to .gitignore`);
  writeJson(configFile, config);
  fs.rmSync(answersFile, { force: true });
  out(`Wrote ${configFile}: commit it in a PR.`);
  out(`Commit ${SETTINGS} too. After trusting the folder, each teammate runs: claude plugin install trickster@trickster --scope project`);
  return after(top, config, answers, { ask, out, err, source });
}

/** Everything after the config: clone letter, skill-gap story, pinned copy, git hooks, browser offer, check, walkthrough */
async function after(top, config, answers, { ask, out, err, source }) {
  const state = stateDir(top, { config: withDefaults(config) });
  const letter = setCloneId(state, answers.project.clone);
  if (letter.error) err(letter.error);
  const need = answers.extras.need;
  if (need && isYes(await ask(`Suggested: a skill for "${need}", built as a story in .claude/skills/. Type yes to add a story: `))) {
    require("../story/cli").main(["add", `Skill: ${need}`, "--details", `Build a project skill in .claude/skills/ for: ${need} (named in the installer Q&A)`], { cwd: top, out, err });
  }
  let saved = false;
  try { saved = update(top, { source, out }) === 0; } catch (error) { err(`The pinned copy is not saved yet (${error.message}): run trickster update, then trickster doctor --git-hooks.`); }
  if (saved) await require("../lib/git-hooks").installGitHooks(top, { isTTY: true, ask, out, err });
  if (config.ui) out(`Optional, for the screenshot lane: Playwright's own browser. Run it yourself when you want it: ${PLAYWRIGHT}`);
  for (const line of require("../checks/setup").setupLines(top)) out(line);
  out(walkthrough());
  return 0;
}

/** The terminal's answer; Ctrl-C or a closed input stops init (the saved answers stay) */
function askTerminal(question) {
  return new Promise((resolve, reject) => {
    const prompt = require("node:readline").createInterface({ input: process.stdin, output: process.stdout });
    let answered = false;
    prompt.on("close", () => { if (!answered) reject(new Error("stopped")); });
    prompt.question(question, (answer) => { answered = true; prompt.close(); resolve(answer); });
  });
}

/** `trickster init [--source <repository>]` */
async function main(args) {
  const at = args.indexOf("--source");
  if (at >= 0) {
    try { require("./source").checkSource(args[at + 1]); } catch (error) { process.stderr.write(`trickster init: ${error.message}\n`); return 1; }
  }
  try { return await runInit(process.cwd(), { ask: askTerminal, source: at >= 0 ? args[at + 1] : undefined }); } catch (error) {
    process.stderr.write(`trickster init: ${error.message}. Your answers so far are saved: run init again to resume.\n`);
    return 1;
  }
}

module.exports = { runInit, main, configOf, gitignore };
