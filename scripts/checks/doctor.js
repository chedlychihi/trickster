// `trickster doctor` flag checks (--secrets, --packages, --specs, --docs-impact) run on their own.
const { loadConfig, withDefaults } = require("../lib/config");
const FLAGS = ["--secrets", "--packages", "--specs", "--docs-impact"];

/** A refused path is a problem line. Missing playbooks are advisory; the owner's file is named only for a matching git name or GitHub login. */
function playbookNotes(root, config) {
  const { playbookStatus, fullPlaybooks, missingLine } = require("../lib/playbooks");
  const { isOwner } = require("../lib/workflow-mode");
  const missing = playbookStatus(root, config);
  const probe = (command, args) => {
    const result = require("node:child_process").spawnSync(command, args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 4000, stdio: ["ignore", "pipe", "ignore"] });
    return result.status === 0 ? result.stdout.trim() : "";
  };
  const full = fullPlaybooks(root, config);
  const owner = Boolean(config.project.owner) && (full.some((one) => one.kind === "owner") || missing.some((one) => one.kind === "owner" && !one.refused)) &&
    (isOwner({ config, user: probe("git", ["config", "user.name"]) }) || isOwner({ config, user: probe("gh", ["api", "user", "-q", ".login"]) }));
  return [...missing.filter((one) => one.refused || one.kind === "team" || owner).map(({ file, refused }) => (refused ? `problem: ${refused}` : `note: ${missingLine(file)}`)),
    ...full.filter((one) => one.kind === "team" || owner).map((one) => `note: ${one.text}`)];
}

/** The project's own stages, agents and skills the workflow map cannot say a line of (#874, docs/specs/workflow-map.md value 5), one note each: a stage needs `line`, an agent or skill a `description:` */
function mapNotes(root, config) {
  const fs = require("node:fs");
  const path = require("node:path");
  const notes = (config.extensions || []).filter((one) => one.kind === "stage" && !String(one.line ?? "").trim())
    .map((one) => `note: stage ${one.name}: no line for the workflow map (add "line" to its entry in trickster.config.json)`);
  if (Object.keys(config.tracks || {}).length) {
    const dir = require("../lib/main-checkout").stateDir(root, { config });
    const plan = dir && require("../story/tracks").readPlan(dir);
    if (plan && !plan.unreadable) for (const id of Object.keys(config.tracks)) {
      if (!require("../story/tracks").activeOf(plan).some((one) => one.id === id)) notes.push(`note: tracks.${id}: missing or retired track; map entry ignored`);
    }
  }
  const described = (file) => { try { return /^description:\s*\S/m.test(fs.readFileSync(file, "utf8").split(/\r?\n---/)[0]); } catch { return true; } }; // an unreadable file is not this note's problem
  for (const one of (config.extensions || []).filter((entry) => ["agents", "skills"].includes(entry.kind))) {
    const folder = path.join(root, one.dir);
    let names = [];
    try { names = fs.readdirSync(folder, { withFileTypes: true }); } catch { continue; }
    for (const entry of names) {
      const file = one.kind === "agents" ? entry.isFile() && entry.name.endsWith(".md") && path.join(folder, entry.name) : entry.isDirectory() && path.join(folder, entry.name, "SKILL.md");
      if (file && fs.existsSync(file) && !described(file)) notes.push(`note: ${one.kind === "agents" ? "agent" : "skill"} ${entry.name.replace(/\.md$/, "")}: no description line for the workflow map (${path.relative(root, file).replace(/\\/g, "/")})`);
    }
  }
  return [...notes, ...require("../lib/own-gates").doctorNotes(root, config), ...roleNotes(root, config)];
}

/** #1190 value 3: one note for the step and due roles and the step skills with no run here in 14 days (state.retentionDays when shorter); nothing in a younger clone, or with no merge in those days */
function roleNotes(root, config) {
  try {
    const path = require("node:path");
    const state = require("../lib/main-checkout").stateDir(root, { config });
    const { facts } = require("../story/facts").readFacts(path.join(state, "facts.jsonl"));
    const days = Math.min(14, config.state.retentionDays);
    const since = Date.now() - days * 864e5;
    if (!(Date.parse(facts[0]?.ts) <= since) || !facts.some((one) => one.kind === "merged" && Date.parse(one.ts) > since)) return [];
    const ran = new Set(require("../lib/agent-runs").readAgentRuns(state, Date.now(), Infinity).filter((row) => Date.parse(row.at) > since).map((row) => row.role));
    const off = (role) => (role === "prompt-reader" && !config.learn.enabled) || (role === "retro" && !require("../story/roles-due").ownerClone({ config, root }));
    const names = Object.entries(require("../story/workflow-map-others").STARTS)
      .filter(([role, kind]) => ["step", "due"].includes(kind) && !ran.has(role) && !off(role)).map(([role, kind]) => `${role} (${kind})`);
    names.push(...unrunSkills(root, config, state, facts, since));
    return names.length ? [`note: should run and did not in the last ${days} days: ${names.join(", ")}`] : [];
  } catch { return []; } // a note only: unreadable state says nothing
}

/** #1274: each `files: []` group without a green run here of its present command, and one too long for GitHub */
function releaseNotes(root) {
  try {
    const config = loadConfig(root);
    if (!config) return [];
    const state = require("../lib/main-checkout").stateDir(root, { config });
    const { fullOnly } = require("../lanes/plan");
    return require("../lanes/heartbeat").releaseNotes({ config, state }, [...fullOnly(config, config)]);
  } catch (error) { return [`note: release groups not read: ${String(error.message).split("\n")[0]}`]; }
}

/** short-menu value 5: the step skills with no run since `since`, once the record is that old; feature-build only when a feature was merged since then. A due skill is its role's line. */
function unrunSkills(root, config, state, facts, since) {
  const rows = require("../lib/skill-runs").runs(state);
  if (!(rows[0]?.at <= since)) return [];
  const ran = new Set(rows.filter((row) => row.at > since).map((row) => row.skill));
  const merged = new Set(facts.filter((one) => one.kind === "merged" && Date.parse(one.ts) > since).map((one) => String(one.story).replace(/^[a-z]-/, "")));
  const feature = () => require("../story/store").openStore(root, { config }).read().items.some((item) => item.kind === "feature" && merged.has(String(item.id)));
  return Object.entries(require("../story/workflow-map-others").SKILL_STARTS)
    .filter(([name, start]) => start.kind === "step" && !ran.has(name) && (name !== "feature-build" || feature())).map(([name]) => `${name} (step)`);
}

/** doctor's switch lines (and the lost worktrees, #919): each switch's line once, a warning per switch left off its default over 24 h, and a problem for a table that fails its own audit */
function switchNotes(root) {
  const Switches = require("../lib/switches");
  return [...Switches.SWITCHES.map((row) => Switches.switchLine(root, row.name)), ...Switches.notes(root), ...Switches.auditTable(Switches.SWITCHES).map((problem) => `problem: ${problem}`), ...require("../hooks/lost-worktree").notes(root), ...require("../ship/drawings").notes(root), ...releaseNotes(root)]; // #919: worktrees that lost their .git file (doctor's own caller stays as it is)
}

/** The active profile's message limit (#339, rule chat-messages) and the overdue next steps (#1256 value 9) */
function workNotes(root, config) {
  const lines = [];
  try { const profile = require("../lib/workflow-mode").profileOf(root, config); lines.push(`work: profile ${profile.name}, messageLines ${profile.messageLines}`, ...require("../lib/settings").notes(root)); } catch { lines.length = 0; /* a note only */ }
  let store;
  try { store = require("../story/store").openStore(root, { config }); store.read(); } catch { return lines; } // the issue intake's note names an unreadable store
  try { lines.push(...require("../story/steps-plan").doctorLines(store)); } catch (error) { lines.push(`note: next steps not read: ${String(error.message).split("\n")[0]}`); }
  return lines;
}

function run(args) {
  const root = require("../../hooks/pinned").gitPaths(process.cwd())?.top || process.cwd();
  if (args.filter((arg) => FLAGS.includes(arg)).length !== 1) throw new Error("choose one doctor check at a time");
  let problems = [];
  let note = false;
  let label;
  if (args.includes("--secrets")) {
    const { scanSecrets, hitLine, skippedLine } = require("./secrets");
    const paths = args.filter((arg) => !["--secrets", "--staged"].includes(arg));
    const hits = scanSecrets(root, { paths, staged: args.includes("--staged") || paths.length === 0 });
    for (const file of hits.skipped) console.log(skippedLine(file));
    problems = hits.map(hitLine);
    label = "Secrets";
  } else if (args.includes("--packages")) {
    const result = require("./packages").checkPackages(root);
    problems = result.problems;
    label = result.skipped ? "Packages skipped (no package.json)" : "Packages";
  } else if (args.includes("--specs")) {
    const store = require("../story/store").openStore(root);
    problems = require("./specs-done").inspectSpecs(root, store);
    label = "Specs";
  } else {
    const config = loadConfig(root) || withDefaults({});
    const at = args.indexOf("--base");
    if (at >= 0 && (!args[at + 1] || args[at + 1].startsWith("-"))) throw new Error("--base needs a branch");
    problems = require("./docs-impact").inspectDocsImpact(root, config, at >= 0 ? args[at + 1] : undefined);
    label = "Docs impact";
    note = true;
  }
  for (const line of problems) console.log(`${note ? "note: " : ""}${line}`);
  if (!problems.length) console.log(`${label}: clean`);
  return problems.length && !note ? 1 : 0;
}

/** Advisory reference upkeep: UTC calendar days make day 180 fine, day 181 stale. Never writes or deletes. */
function referenceNotes(root, config) {
  const fs = require("node:fs");
  const path = require("node:path");
  const picks = config.references;
  const folder = path.join(root, "docs", "references");
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const notes = [];
  let areas = new Set();
  if (picks.some((one) => one.areas.some((area) => area !== "*"))) {
    try {
      const store = require("../story/store").openStore(root, { config });
      // An area is a track's name; before the first story list exists, there is nothing to check against.
      areas = fs.existsSync(store.file) ? new Set((store.read().tracks || []).filter((one) => !one.retiredAt).map((one) => one.name)) : null;
    } catch (error) {
      notes.push(`note: references: cannot check areas (${String(error.message).replace(/\s+/g, " ")})`);
      areas = null;
    }
  }
  for (const one of picks) {
    const file = path.join(folder, `${one.name}.md`);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) notes.push(`note: reference ${one.name}: missing docs/references/${one.name}.md`);
    if (one.researched && (today - Date.parse(one.researched)) / 864e5 > config.referenceMaxAgeDays) notes.push(`note: reference ${one.name}: research ${one.researched} is past referenceMaxAgeDays (${config.referenceMaxAgeDays}); research again`);
    for (const area of one.areas) if (area !== "*" && areas && !areas.has(area)) notes.push(`note: reference ${one.name}: area ${JSON.stringify(area)} is no track`);
  }
  if (fs.existsSync(folder)) for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".md") && !picks.some((one) => `${one.name}.md` === entry.name)) notes.push(`note: reference ${entry.name.slice(0, -3)}: docs/references/${entry.name} has no picked entry (orphan)`);
  }
  return notes;
}

/** Test files no lane's command names (docs/specs/merge-train.md, "Lanes and ship"), once a lane names test files at all */
function laneNotes(root, config) {
  const lanes = require("../lanes/no-lanes");
  if (lanes.noLanes(config)) return [`warning: ${lanes.noLaneLine(root)}`, ...asideNotes(root, config).note]; // #1193
  const files = require("../ship/context").git(root, "ls-files", "-z").split("\0")
    .filter(require("../takeover/survey").isTestFile);
  const commands = require("../lanes/plan").allLanes(config).map((lane) => lane.testGlob ? require("../lanes/globs").expandLane(root, lane).command : lane.command).join("\n");
  const { paths, note } = asideNotes(root, config);
  if (!files.some((file) => commands.includes(file))) return note; // lanes like `npm test` name no file: nothing to keep split
  const unnamed = files.filter((file) => !commands.includes(file) && !require("../takeover/survey").isAside([...paths].map((one) => ({ file: one })), file));
  return [...note, ...(unnamed.length ? [`note: test files no lane names (they run in no split lane): ${unnamed.join(", ")}`] : [])];
}

/** { paths (the set-aside test files), note (doctor's lines about them) } (#1212), with or without a lane */
function asideNotes(root, config) {
  const aside = setAside(root); // #1212: files a take over left out of a lane, with their stories
  const paths = new Set(aside.map((one) => one.file));
  const oldest = aside.map((one) => String(one.since)).sort()[0];
  // another clone's story numbers mean nothing here: its files are named, and no Done check runs
  const state = aside.length && require("../lib/main-checkout").stateDir(root, { config });
  const letter = state && require("../story/clone").cloneIdOf(state);
  const foreign = (one) => Boolean(letter) && !one.story.startsWith(`${letter}-`);
  const note = aside.length ? [`note: ${aside.length} test files set aside since ${oldest.slice(5).split("-").reverse().join("-")} (${aside.map((one) => (foreign(one) ? one.file : `#${one.story}`)).join(", ")}): no lane runs them`] : [];
  if (aside.length) {
    let items = [];
    try { items = require("../story/store").openStore(root, { config }).read().items; } catch (error) { note.push(`note: set-aside stories not read: ${String(error.message).split("\n")[0]}`); }
    for (const one of aside.filter((entry) => !foreign(entry))) {
      const story = items.find((item) => String(item.id) === one.story.replace(/^[a-z]-/, ""));
      if (story?.stage === "done") note.push(`note: story #${one.story} is Done, but ${one.file} is still set aside`);
    }
  }
  return { paths, note };
}

/** The take over's set-aside test files that still exist (.trickster-baselines/takeover.json), as printable values */
function setAside(root) {
  const fs = require("node:fs");
  const path = require("node:path");
  const { clean, parse, read, PLAN_FILE } = require("../takeover/survey");
  const broken = parse(read(root, PLAN_FILE) ?? "{}").broken;
  return (Array.isArray(broken) ? broken : []).filter((one) => one?.file && fs.existsSync(path.join(root, one.file)))
    .map((one) => ({ file: one.file, since: clean(one.since), story: clean(one.story).replace(/^#/, "") }));
}

/** Advisory only: tags matching the base's short names can shadow branch lookups. */
function tagNotes(root, config) {
  let tags;
  try { tags = new Set(require("../ship/context").git(root, "tag", "--list").split(/\r?\n/)); } catch { return []; } // a warning only: never fail doctor
  const base = config.branches.base;
  return [base, `origin/${base}`].filter((name) => tags.has(name))
    .map((name) => `warning: tag ${name}: a tag shadows the base branch; delete or rename it`);
}

/** GitHub's fork approval setting, advisory only. */
function ciNotes(config) {
  return config.prGate.ci === "github" ? [
    "hint: GitHub Actions fork-PR approval: require approval for all outside collaborators.",
  ] : [];
}

module.exports = { FLAGS, run, playbookNotes, referenceNotes, laneNotes, tagNotes, ciNotes, switchNotes, mapNotes, workNotes };
