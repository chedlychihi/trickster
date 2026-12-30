// `trickster setup` (spec Flow 1-3; #42): what the plugin skill /trickster:setup runs. `--detect` prints, as JSON, what
// it proposes from the repository (files, git refs and PATH only: nothing runs, nothing is written); Claude shows the
// owner one summary through the question tool. `--answers <file>` then writes, after that OK: .claude/settings.json
// (the plugin pin, the `ask` rule for `trickster approve`, and trickster's allow list when `extras.allow` is true;
// `--allow` writes every rule of it not yet allowed, on the owner's yes later or to update's offer), .gitignore (the state folder, once), trickster.config.json,
// the CLAUDE.md Workflow block (once) and the clone letter. Invalid settings or answers are named before anything is
// written. No lane command runs at setup: the first `trickster check` runs the lanes the owner approved
// (`trickster approve <lane>`). The pinned copy (`trickster update`) and the git hooks (`trickster doctor --git-hooks`)
// are the skill's next steps.
// Tests: test/install/setup.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { gitPaths } = require("../../hooks/pinned");
const { CONFIG_FILE, FORMAT, validateConfig, withDefaults } = require("../lib/config");
const { stateDir, trustDir } = require("../lib/main-checkout");
const { readJson, writeJson, writeText, withLock } = require("../lib/artifacts");
const { NAMES } = require("../lib/config-ci");
const CI = require("./ci-file");
const { cloneIdOf, setCloneId } = require("../story/clone");
const { ownHooks } = require("../lib/git-hooks");
const { analyse, sweep } = require("./analyse");
const { NAMES: PROFILES } = require("../lib/config-profiles");
const { profileLine } = require("../lib/ci-systems");
const { isDeepStrictEqual } = require("node:util");
const { prepareSettings, SETTINGS, ALLOW } = require("./plugin-settings");
const { resolve } = require("../lib/overrides");
const { playbooks } = require("../lib/playbooks");
const { isRelease } = require("../lib/dev-version");
const VERSION = require("../../package.json").version;
const REFERENCES = "docs/references/*"; // reference pictures: docs/references/<name>/ (screen targets), never committed
const REFERENCES_PROBE = "docs/references/x/p.png";
const SUGGESTED =withDefaults({}).tools.suggested.map((one) => one.name);
const gitName = (cwd) => { try { return execFileSync("git", ["config", "user.name"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// The answers' extras.ui keys; the look step, ux reviewer, browser and lane are never an answer (the merge gate reads them)
const UI_ANSWERS = ["command", "url", "files", "tokens", "reference"];

/** The ui block these answers make over the current one: a key given replaces, null removes, not given is kept; the lane needs command and url */
function uiOf(given, current = {}) {
  const ui = { lookStep: true, uxReviewer: true, ...current };
  for (const key of ["files", "tokens", "reference"]) {
    if (given[key] === null) delete ui[key]; else if (given[key] !== undefined) ui[key] = given[key];
  }
  if (given.command === null || given.url === null) delete ui.screenshotLane;
  else if (given.command !== undefined && given.url !== undefined) ui.screenshotLane = { ...current.screenshotLane, command: given.command, url: given.url };
  return ui;
}

/** The config these answers make, over the current one (its other keys kept) */
function configOf(answers, current = {}) {
  const { project: p, branches: b, lanes, extras } = answers;
  // docs/specs/update-no-chore-pr.md: channel and floor, never an exact version (the clone's is current.json); a format-13 pin becomes the floor
  const { trickster, ...rest } = current, dev = current.channel === "dev";
  const floor = rest.minVersion ?? (/^\d/.test(trickster) ? trickster : Object.keys(current).length ? undefined : VERSION);
  const config = { ...rest, version: FORMAT, channel: dev ? "dev" : "stable", ...(dev || !floor ? {} : { minVersion: floor }), project: { ...current.project, name: p.name } };
  for (const key of ["owner", "brief"]) { if (p[key]) config.project[key] = p[key]; else delete config.project[key]; }
  if (extras.goals !== undefined) {
    const goals = typeof extras.goals === "string" ? extras.goals.trim() : extras.goals;
    if (goals === "") delete config.project.goals; else config.project.goals = goals;
  }
  // custom protected entries stay (setup-sweep value 9); only an old base or live that moved leaves the list
  const old = [current.branches?.base, current.branches?.live];
  const kept = (current.branches?.protected || []).filter((name) => name === b.live || name === b.base || !old.includes(name));
  config.branches = { ...current.branches, base: b.base, live: b.live, protected: [...new Set([...kept, b.live, b.base])] };
  config.lanes = lanes;
  if (lanes.length) config.fallbackLane = lanes.some((lane) => lane.name === current.fallbackLane) ? current.fallbackLane : lanes[0].name;
  else delete config.fallbackLane;
  if (extras.ui === false) delete config.ui;
  else if (object(extras.ui)) config.ui = uiOf(extras.ui, current.ui);
  config.codex = { ...current.codex, enabled: Boolean(extras.codex) };
  if (extras.ci !== undefined) config.prGate = { ...config.prGate, ci: extras.ci };
  if (extras.profile !== undefined) config.prGate = { ...config.prGate, profiles: { ...config.prGate?.profiles, default: extras.profile } };
  if (config.ui?.screenshotLane) for (const name of ["standard", "strict"]) { // #870: no parallel lane jobs with a screenshot lane unless stated
    const profiles = config.prGate?.profiles; config.prGate = { ...config.prGate, profiles: { ...profiles, [name]: { ...profiles?.[name], ci: { parallel: false, ...profiles?.[name]?.ci } } } };
  }
  // required-ci-run.md A2: the pick is the list; Ubuntu is added only when no generated name is listed, never the second
  const listed = config.prGate?.requiredChecks || [];
  if (config.prGate?.ci === "github" && !NAMES.some((name) => listed.includes(name))) config.prGate = { ...config.prGate, requiredChecks: [...listed, NAMES[0]] };
  return config;
}

/** A2 and A8: which CI run is required, and the names outside the generated two to move out in the switch PR */
function ciLines(config) {
  if (config.prGate?.ci !== "github") {
    const waits = config.prGate?.requiredChecks || [];
    return waits.length ? [`Checks run on this PC, and a merge still waits for ${waits.join(", ")} (prGate.requiredChecks)`] : [];
  }
  const listed = config.prGate.requiredChecks || [], picked = NAMES.filter((name) => listed.includes(name)), other = listed.filter((name) => !NAMES.includes(name));
  return [picked.length === 1 ? `Required CI run: ${picked[0]}; the other never blocks (prGate.requiredChecks)`
    : "Required CI runs: both block; remove one name from prGate.requiredChecks to make it non-blocking",
  ...(other.length ? [`Remove ${other.join(", ")} from prGate.requiredChecks in this PR and keep their workflow file; delete the file in the next PR`] : [])];
}

/** true when a .gitignore of this checkout ignores `name/` (git decides; a global or info/exclude rule does not count:
 * the other clone would not have it) */
function ignoredHere(top, target) {
  const ran = spawnSync("git", ["check-ignore", "-v", "--no-index", "--", target], { cwd: top, encoding: "utf8", windowsHide: true });
  const found = /^(.*):\d+:(.*)\t/.exec(ran.stdout || "");
  if (ran.status !== 0 || !found || found[2].startsWith("!")) return false;
  const source = path.resolve(top, found[1]);
  return path.basename(source) === ".gitignore" && !path.relative(top, source).startsWith("..");
}

/** Adds `<dir>/` to .gitignore (one atomic write) unless git already ignores it there or it lies outside the project; `probe`: a path the line must ignore; `line`: a line other than `<dir>/` */
function gitignore(top, dir, probe, line) {
  const name = path.relative(top, path.resolve(top, dir)).replace(/\\/g, "/");
  if (!name || /^\.\.(\/|$)/.test(name) || path.isAbsolute(name) || ignoredHere(top, probe || `${name}/`)) return false;
  const file = path.join(top, ".gitignore");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  writeText(file, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line || `${name}/`}\n`);
  return true;
}

/** Adds the workflow block once; an existing Workflow section belongs to the owner */
function workflowBlock(top, config) {
  const file = path.join(top, "CLAUDE.md");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (/^## Workflow\s*$/m.test(text)) return false;
  const block = fs.readFileSync(resolve(top, config, "rule", "workflow-block"), "utf8")
    .replace(/^# [^\r\n]*(?:\r?\n|$)/, "").trim();
  const gap = !text || /\r?\n\r?\n$/.test(text) ? "" : text.endsWith("\n") ? "\n" : "\n\n";
  writeText(file, `${text}${gap}## Workflow\n\n${block}\n`);
  return true;
}

function topOf(root) {
  const where = gitPaths(root);
  if (!where) throw new Error(`not in a git checkout: ${root}`);
  return where.top;
}

/** { configured, answers, found, hooks }: what setup proposes (the current config first); throws on invalid settings */
function detect(root, { env = process.env, home = os.homedir() } = {}) {
  const top = gitPaths(root)?.top || path.resolve(root); // no git yet (#697): the folder itself, its state is "no-git"
  const configFile = path.join(top, CONFIG_FILE);
  const configured = fs.existsSync(configFile);
  const current = configured ? readJson(configFile, {}, { warn: () => {} }) || {} : {};
  const settings = prepareSettings(top, VERSION, current.channel); // an invalid .claude/settings.json is named before anything
  const { branches: onOrigin, ...repo } = require("./fresh-repo").summary(top, env); // origin's list: analyse guards a main never fetched
  const facts = analyse(top, { env, home, suggested: SUGGESTED, onOrigin });
  const known = withDefaults(validateConfig(current).length ? {} : current);
  const saved = { ci: current.prGate?.ci, profile: current.prGate?.profiles?.default, goals: current.project?.goals };
  const answers = {
    project: { name: current.project?.name || facts.name, owner: current.project?.owner || gitName(top), brief: current.project?.brief || "", clone: cloneIdOf(stateDir(top, { config: known })) || "a" },
    branches: { base: current.branches?.base || facts.base, live: current.branches?.live || facts.live },
    lanes: current.lanes || facts.lanes,
    extras: { ui: current.ui ? { command: current.ui.screenshotLane?.command, url: current.ui.screenshotLane?.url, files: current.ui.files, tokens: current.ui.tokens, reference: current.ui.reference } : facts.ui || false, codex: current.codex?.enabled ?? facts.codex, need: "", ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== undefined)) },
  };
  const teammate = configured && !cloneIdOf(stateDir(top, { config: known })); // the config is committed, this clone never ran setup
  const profiles = Object.fromEntries(PROFILES.map((name) => [name, profileLine(name, known)]));
  return { configured, teammate, repo, answers, allow: settings.unallowed, found: { version: VERSION, languages: facts.languages, codexFound: facts.codex, suggestedTools: facts.tools.missing, profiles, sweep: sweep(top) }, hooks: ownHooks(top, path.join(top, known.state.dir, "githooks")) };
}

/** The answers' own shape (the config check below covers the rest) */
function shapeProblems(answers) {
  if (!object(answers)) return ["the answers are not an object"];
  const problems = [];
  if (!object(answers.project) || typeof answers.project.name !== "string") problems.push("project.name");
  if (!object(answers.branches) || typeof answers.branches.base !== "string" || typeof answers.branches.live !== "string") problems.push("branches.base and branches.live");
  if (!Array.isArray(answers.lanes) || !answers.lanes.every(object)) problems.push("lanes (a list)");
  if (!object(answers.extras)) problems.push("extras");
  else if (answers.extras.ui !== undefined && answers.extras.ui !== null && answers.extras.ui !== false && !object(answers.extras.ui)) problems.push("extras.ui (an object or false)");
  const wrong = problems.map((one) => `answers: ${one} missing or wrong`);
  if (typeof (answers.extras?.goals ?? "") !== "string") wrong.push("answers: extras.goals must be one text in quotes, not a list or an object"); // #1345: both wrong forms name the key that works
  if (answers.project?.goals !== undefined) wrong.push("answers: project.goals is not read: put the goals in extras.goals");
  if (object(answers.extras?.ui)) for (const key of Object.keys(answers.extras.ui)) if (!UI_ANSWERS.includes(key)) wrong.push(`answers: extras.ui.${key} is not an answer (only ${UI_ANSWERS.join(", ")})`);
  return wrong;
}

/** Writes everything from the confirmed answers; 0, or 1 with nothing written */
function apply(root, answers, { out = console.log, err = (line) => process.stderr.write(`${line}\n`), locked = false } = {}) {
  let top, saveSettings, config, devChannel, same, changed = false;
  const note = (line) => { changed = true; out(line); };
  try {
    top = topOf(root);
    const configFile = path.join(top, CONFIG_FILE);
    const current = fs.existsSync(configFile) ? readJson(configFile, {}, { warn: () => {} }) || {} : {};
    // #762: `update` refuses a dev version without the dev channel, so a config holding none gets it
    devChannel = current.channel === undefined && !isRelease(VERSION);
    const channelled = devChannel ? { ...current, channel: "dev" } : current;
    saveSettings = prepareSettings(top, VERSION, channelled.channel, answers?.extras?.allow === true ? ALLOW : []);
    const problems = shapeProblems(answers);
    if (!problems.length) { config = configOf(answers, Object.keys(current).length ? require("../lib/migrations").convert(channelled) : channelled); problems.push(...validateConfig(config)); }
    if (problems.length) throw new Error(`nothing written: ${problems.join("; ")}`);
    // an unchanged config is not rewritten: the file's own line ends and key order stay
    same = fs.existsSync(configFile) && !validateConfig(current).length && isDeepStrictEqual({ ...withDefaults(config), version: 0 }, { ...withDefaults(current), version: 0 }); // #1253: never for the number alone
    // Share update's clone lock on github only; re-read all inputs after acquiring it.
    if (config.prGate?.ci === "github" && !locked) return withLock(path.join(trustDir(top), "update"),
      () => apply(root, answers, { out, err, locked: true }), { timeoutMs: 0 });
    playbooks(top, withDefaults(config)); // refuse unsafe paths before writing the workflow
    const saveWorkflow = CI.setup(top, withDefaults(config), note);
    saveWorkflow();
    for (const { file } of playbooks(top, withDefaults(config), { create: true })) note(`Created ${file}: commit this project's playbook`);
  } catch (error) { err(`trickster setup: ${error.message}`); return 1; }
  const state = withDefaults(config).state.dir;
  if (saveSettings()) note(`${SETTINGS}: the plugin follows the ${config.channel === "dev" ? "dev tags (branch main)" : "branch stable"}; Claude Code asks you before each trickster approve`);
  if (saveSettings.added.length) out(`${SETTINGS}: allowed ${saveSettings.added.length} of trickster's own commands (permissions.allow)`);
  for (const dir of [state, withDefaults(config).devEnv.worktreeRoot]) if (gitignore(top, dir)) note(`Added ${dir}/ to .gitignore`);
  if (gitignore(top, REFERENCES, REFERENCES_PROBE)) note(`Added ${REFERENCES}/ to .gitignore`);
  if (!same) {
    writeJson(path.join(top, CONFIG_FILE), config);
    note(`Wrote ${CONFIG_FILE}: commit it and ${SETTINGS} in a PR`);
    if (devChannel) out(`${CONFIG_FILE}: "channel": "dev" written, because the plugin ${VERSION} is a dev version`);
    for (const line of ciLines(config)) out(line);
    out(profileLine(withDefaults(config).prGate.profiles.default, withDefaults(config)));
  }
  if (workflowBlock(top, config)) note("Added the ## Workflow block to CLAUDE.md");
  const folder = stateDir(top, { config: withDefaults(config) });
  const known = cloneIdOf(folder);
  const letter = setCloneId(folder, answers.project.clone || "a");
  if (letter.error) err(letter.error); else if (!known) changed = true;
  const need = String(answers.extras.need || "").trim();
  const title = `Skill: ${need}`;
  if (need && !require("../story/store").openStore(top, { config: withDefaults(config), importing: true }).read().items.some((item) => item.title === title)) {
    changed = true;
    require("../story/cli").main(["add", title, "--details", `Run skill extend for: ${need} (named at setup)`], { cwd: top, out, err });
  }
  out(changed ? "Next: trickster update (saves the pinned copy), then trickster doctor --git-hooks, then trickster approve <lane> per lane." : "Unchanged: setup wrote nothing.");
  return 0;
}

/** `setup --allow`, on the owner's yes (later, or to update's offer): writes every allow rule not yet allowed. The old
 * form `--allow <from>` (#294) is still accepted: `<from>` must be a version, nothing else reads it. */
function allowFrom(root, from, out) {
  if (from !== undefined && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(from)) throw new Error(`--allow takes no argument (the old form takes a version, not ${from})`);
  const top = topOf(root);
  const configFile = path.join(top, CONFIG_FILE);
  const current = fs.existsSync(configFile) ? readJson(configFile, {}, { warn: () => {} }) || {} : {};
  const save = prepareSettings(top, VERSION, current.channel, ALLOW);
  save();
  out(save.added.length ? `${SETTINGS}: allowed ${save.added.join(", ")}` : `${SETTINGS}: nothing new to allow`);
  if (save.overridden.length) out(`${SETTINGS}: your own ask or deny rules override ${save.overridden.join(", ")} (left as they are)`);
  return 0;
}

/** `trickster setup --detect | --answers <file> | --allow | --statusline [--replace] | --shim | --remove-shim` (the shim: on the user's yes, scripts/install/shim.js) */
function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  try {
    if (args.length === 1 && args[0] === "--detect") { out(JSON.stringify(detect(cwd), null, 2)); return 0; }
    if (args[0] === "--allow" && args.length <= 2) return allowFrom(cwd, args[1], out); else if (args[0] === "--ship" && args.length === 2) return require("./ship-ask").main(cwd, args[1], out);
    if (args.length === 1 && /^--(shim|remove-shim|rtk|remove-rtk)$/.test(args[0])) return require(args[0].endsWith("rtk") ? "./rtk" : "./shim").main(args, { out });
    if (args[0] === "--statusline" && (args.length === 1 || (args.length === 2 && args[1] === "--replace"))) {
      const { write, LOCAL } = require("./statusline");
      const done = write(cwd, { replace: args.length === 2, out });
      if (done.wrote && gitignore(done.main, LOCAL, LOCAL, LOCAL)) out(`Added ${LOCAL} to .gitignore`);
      return 0;
    }
    if (args.length === 2 && args[0] === "--answers") {
      let answers;
      try { answers = JSON.parse(fs.readFileSync(args[1], "utf8").replace(/^﻿/, "")); } catch (error) { err(`trickster setup: the answers file ${args[1]} is not readable JSON (${error.message})`); return 1; }
      return require("./fresh-repo").run(cwd, answers, () => apply(cwd, answers, { out, err }), { out, err, env: process.env });
    }
  } catch (error) { err(`trickster setup: ${error.message}`); return 1; }
  err("trickster setup --detect | --answers <file> | --allow | --ship ask|free | --statusline [--replace] | --shim | --remove-shim (type /trickster:setup in Claude Code)");
  return 1;
}

module.exports = { detect, apply, main, configOf, gitignore };
