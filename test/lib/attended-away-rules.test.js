// The rules of the attended block and Away mode (#22; docs/specs/attended-away.md): the "Needs you" counts and minutes,
// the config keys and the `night` -> `away` migration, two sessions sharing the mode, the spawn priority of lanes, and
// the skill texts. The journeys and guards: test/unit/attended-away.test.js. Every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig, saveCopy, gitIn } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: 1, trickster: PIN, ...extra });
const errorsOf = (raw) => lib("config").validateConfig(raw);
const owned = (t) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
const env = (p) => ({ ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") });
const cli = (p, args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, env: env(p), timeout: 30000 });
const text = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

// --- the counts and minutes ----------------------------------------------------------------------------------------

function needs(t, { prs = [], issues = [], stories = [], later = [], look = [] }) {
  const p = owned(t);
  saveCopy(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), JSON.stringify(prs));
  fs.writeFileSync(path.join(p.dir, "gh.json.issues"), JSON.stringify(issues));
  for (const args of stories) { const added = cli(p, ["story", "add", ...args]); assert.equal(added.status, 0, added.stderr); }
  // Your look is derived since #438 Fix 7 (an open PR and a look-asked fact): the story is put there as the old stage move did
  for (const id of look) require("../helpers/stage-moves").legacyMove(require("../../scripts/story/store").openStore(p.main), id, "look");
  // a `proposal` log entry (kind `later` before #313: a proposal waiting for the user) on the story with that number (stories are numbered from 1)
  for (const id of later) assert.equal(cli(p, ["story", "log", String(id), "--kind", "proposal", "--exit", "decline", "pick a name"]).status, 0);
  // #698 part 2: orchestrate no longer prints the counts line, so the rule is read from its function
  const store = require("../../scripts/story/store").openStore(p.main);
  const items = store.read().items;
  const { readOpenIssues, unlinkedIssues } = require("../../scripts/story/issue-intake");
  const open = readOpenIssues({ env: env(p), cwd: p.main });
  assert.equal(open.issuesRead, true);
  const { facts } = require("../../scripts/story/facts").readFacts(store.factsFile);
  return require("../../scripts/story/needs-you").needsYou({ prs, unlinked: unlinkedIssues(open.issues, items), stories: items, config: store.config, facts, clone: store.clone() }).line;
}

test("counts: a UI story waiting for Look OK is one look, 2 minutes; a `later` log entry is a morning step, a morning: / later: step text no longer is (story management PR 2)", (t) => {
  const look = needs(t, { stories: [["Pretty page", "--done-when", "The page looks right"]], look: [1] });
  assert.match(look, /Needs you: 1 look\b.*\(about 2 min\)/);
  const steps = needs(t, { stories: [["Fix a", "--kind", "fix", "--done-when", "x", "--serves", "1", "--step", "check the page"], ["Fix b", "--kind", "fix"], ["Fix c", "--kind", "fix"], ["Fix d", "--kind", "fix", "--done-when", "x", "--serves", "1", "--step", "write it"]], later: [2, 3] });
  assert.match(steps, /Needs you: .*2 morning/, "two later log entries; a plain step is not counted; a morning: step text is refused as an idea since #438 Fix 2");
});

test("counts: only an open issue without a story is a triage item, 3 minutes; Inbox ideas are in the `To triage:` line (#713), not here", (t) => {
  const line = needs(t, { issues: [{ number: 71, title: "Search is slow", state: "OPEN" }, { number: 72, title: "Closed", state: "CLOSED" }, { number: 73, title: "Odd", state: "OPEN" }],
    stories: [["Idea one", "--stage", "inbox"], ["Idea (#73)", "--stage", "inbox"]] });
  assert.match(line, /Needs you: 1 triage item\b.*\(about 3 min\)/, "issue 71 only: the 2 inbox ideas are not counted, the closed issue and the linked #73 neither");
});

test("counts: a merge needs green checks AND an approved review", (t) => {
  const open = (number, extra) => ({ number, state: "OPEN", headRefName: `feature/p-${number}`, baseRefName: "main", reviewDecision: "APPROVED", statusCheckRollup: [{ conclusion: "SUCCESS", state: "SUCCESS" }], ...extra });
  assert.match(needs(t, { prs: [open(1)] }), /Needs you: 1 merge\b(?!s).*\(about 2 min\)/);
  assert.equal(needs(t, { prs: [open(1, { reviewDecision: "REVIEW_REQUIRED" }), open(2, { statusCheckRollup: [{ conclusion: "FAILURE", state: "FAILURE" }] }), open(3, { state: "MERGED" })] }), "");
});

// --- config keys, modes, migration ---------------------------------------------------------------------------------

test("config: modes gains awayLengths and morning, with their defaults; bad values name their key; awayPriority is gone (#813 value 14)", () => {
  const { withDefaults, MODES } = lib("config");
  assert.deepEqual(MODES, ["Light", "Normal", "Turbo", "Away"]);
  const modes = withDefaults(valid()).modes;
  assert.equal(withDefaults(valid()).work?.default, "normal");
  assert.deepEqual(modes.awayLengths, [1, 3, 5]);
  assert.equal(modes.morning, "08:00");
  assert.equal(modes.awayPriority, undefined);
  assert.deepEqual(errorsOf(valid({ modes: { awayLengths: [2, 4],morning: "07:30" } })), []);
  assert.deepEqual(errorsOf(valid({ modes: { awayPriority: "normal" } })), ["modes.awayPriority: unknown key"]);
  for (const [key, value] of [["awayLengths", "3"], ["awayLengths", [0]], ["morning", "8am"], ["morning", "25:00"]]) {
    const errors = errorsOf(valid({ modes: { [key]: value } }));
    assert.equal(errors.length, 1, JSON.stringify(errors));
    assert.ok(errors[0].startsWith(`modes.${key}: `) && !/unknown key/.test(errors[0]), errors[0]);
  }
});

test("migration: a config whose modes.default is Night becomes work.default normal (Away is never a default), and a second run changes nothing", () => {
  const { MIGRATIONS, REPAIRS } = lib("migrations");
  const steps = [...MIGRATIONS, ...REPAIRS].filter((step) => typeof step.config === "function");
  const run = (raw) => steps.reduce((next, step) => step.config(next), structuredClone(raw));
  const old = valid({ modes: { default: "Night" } });
  const fixed = run(old);
  assert.deepEqual([fixed.work?.default, fixed.modes?.default], ["normal", undefined]);
  assert.deepEqual(errorsOf(fixed), []);
  assert.deepEqual(run(fixed), fixed);
  const kept = run(valid());
  delete kept.prGate?.profiles; // format 9 writes prGate.profiles (#641)
  if (kept.prGate && !Object.keys(kept.prGate).length) delete kept.prGate;
  assert.deepEqual(kept, { version: 1, channel: "stable", minVersion: valid().trickster }, "a config without modes keeps only the #846 pin move");
  assert.equal(run({ ...valid(), version: 11, modes: { default: "Light" } }).work?.default, "light");
});

test("modes: an old default of Away or Night reads as normal;with no awayUntil the mode is Normal and merge is not refused for Away", (t) => {
  const { currentMode } = lib("workflow-mode");
  for (const word of ["Away", "Night"]) {
    const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, modes: { default: word } }) });
    const config = lib("config").loadConfig(p.main);
    assert.equal(config.work?.default, "normal", `modes.default ${word}`);
    assert.equal(currentMode(p.main, config), "Normal");
    fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
    const run = cli(p, ["merge", "5"]);
    assert.doesNotMatch(run.stdout + run.stderr, /Away never merges/, "no awayUntil: not away, so the merge is not refused for Away");
  }
});

test("modes: night is an alias of away; an unknown mode names the four", (t) => {
  const { resolveMode, setMode } = lib("workflow-mode");
  const config = lib("config").withDefaults(valid());
  assert.equal(resolveMode({ config, configured: "night" }), "Away");
  assert.equal(resolveMode({ config, configured: "AWAY" }), "Away");
  assert.throws(() => setMode(project(t).wt, "Fast"), /Light \| Normal \| Turbo \| Away/);
});

test("modes: a bad or past awayUntil reads as the default and unsets the keys; two sessions sharing the setting never fail", (t) => {
  const p = project(t);
  const { currentMode } = lib("workflow-mode");
  const config = lib("config").withDefaults(valid());
  const get = (key) => { const run = spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }); return run.status === 0 ? run.stdout.trim() : null; };
  for (const until of ["tomorrow-ish", "", "2001-01-01T00:00:00Z"]) {
    p.git("config", "--local", "trickster.mode", "away");
    p.git("config", "--local", "trickster.awayUntil", until);
    assert.equal(currentMode(p.wt, config), "Normal", `awayUntil "${until}"`);
    assert.equal(currentMode(p.main, config), "Normal", "the other session finds the keys already unset");
    assert.equal(get("trickster.mode"), null);
    assert.equal(get("trickster.awayUntil"), null);
  }
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  assert.deepEqual([currentMode(p.wt, config), currentMode(p.main, config)], ["Away", "Away"], "worktrees share the clone's setting");
});

test("review fixes: fact-guard refuses agent Write and Edit of config and config.lock, literal and resolved", async (t) => {
  const p = owned(t);
  const guard = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
  const files = [".git/config", ".git/config.lock", ".git\\config", ".git\\config.lock", `${path.join(p.main, ".git")}/./config`, `${path.join(p.main, ".git")}/./config.lock`];
  for (const tool_name of ["Write", "Edit"]) for (const file_path of files) await t.test(`${tool_name}: ${file_path}`, () => {
    const input = { cwd: p.wt, agent_id: "builder", tool_name, tool_input: { file_path } };
    const run = spawnSync(process.execPath, [guard], { cwd: p.wt, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, timeout: 30000 });
    assert.equal(run.status, 2, run.stderr);
    assert.match(run.stderr, /Blocked: the git config/);
  });
});

// --- spawn priority ------------------------------------------------------------------------------------------------

const CHECK_HANG = 240000;
/**
 * A lane that reports its own priority once the worker is past its spawn step, proven by order, never a wait (#64): a
 * lowering would run in the runner before it sends the command, or in the worker right after spawn; the worker reads
 * the lane's output only after that step, and a blocking write larger than any pipe returns only once it was read.
 */
function priorityOf(t, mode, extra = {}) {
  const { fixture, seed, check, put } = require("../helpers/lanes");
  const p = fixture(t, extra);
  const out = path.join(p.dir, "prio.txt"); // outside the checkout: a file written inside it trips the check's "source changed" guard
  put(p.wt, "A.js", `const fs = require('node:fs');\nfs.writeSync(1, '.'.repeat(4 << 20));\nfs.writeFileSync(${JSON.stringify(out)}, String(require('node:os').getPriority()));\n`);
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "priority lane");
  seed(p);
  if (mode) { p.git("config", "--local", "trickster.mode", mode); p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString()); }
  // spawnSync waits for the check's own end; the limit only guards a hang (an Away lane runs below normal, so a busy
  // machine slows it most: 89 s seen with one parallel suite)
  const run = check(p, ["--lane", "A"], { timeout: CHECK_HANG });
  assert.equal(run.status, 0, `check --lane A (mode ${mode}): status ${run.status}, signal ${run.signal}, ${run.error?.code || "no spawn error"}\n${run.stdout}${run.stderr}`);
  return Number(fs.readFileSync(out, "utf8"));
}

// #281: a check lane below normal under a CPU cap timed out load-sensitive tests; Away lowers only agents' own work,
// never a check, ship or merge lane, whatever the profile's priority says
test("priority: a lane run in Away starts at normal priority, whatever the profile's priority knob", { timeout: CHECK_HANG + 60000 }, (t) => {
  // from normal ourselves: a host that starts us below normal (Windows CI, #452) would pass it down to the lane
  try { os.setPriority(os.constants.priority.PRIORITY_NORMAL ?? 0); } catch { /* raising needs a right on Unix, where we start at normal */ }
  assert.equal(priorityOf(t, "away"), os.constants.priority.PRIORITY_NORMAL ?? 0);
});

test("priority: the one helper lowers a child's priority right after spawn (scripts/lib/priority.js)", (t) => {
  const { lowerPriority } = lib("priority");
  const child = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 3000)"], { stdio: "ignore", windowsHide: true });
  t.after(() => { try { child.kill(); } catch { /* gone */ } });
  lowerPriority(child);
  assert.equal(os.getPriority(child.pid), os.constants.priority.PRIORITY_BELOW_NORMAL);
});

// --- the skills ----------------------------------------------------------------------------------------------------

test("skills: orchestrate offers the block at session start and when the user leaves, in the order of the spec", () => {
  const skill = text("skills", "orchestrate", "SKILL.md");
  assert.match(skill, /Do the block now \/ later \/ skip/);
  assert.match(skill, /Night run until [^/"]+\/\s+Away for 1 h \/ 3 h \/ 5 h(?!\s+\/)/); // #934 value 5: both in one question
  const order = [/merges/i, /`later` log entries/i, /sweep/i, /re-spec|spec/i];
  let at = -1;
  for (const word of order) {
    const found = skill.slice(at + 1).search(word);
    assert.ok(found >= 0, `${word} after the step before it`);
    at += found + 1;
  }
  assert.match(skill, /Needs you:/);
  assert.match(skill.replace(/\s+/g, " "), /\(a\) and \(b\) by skill `questions`/); // #1213: one way to ask
});

test("skills: modes.md describes Away (the former Night) with the rules of the run", () => {
  const modes = text("skills", "orchestrate", "modes.md");
  assert.match(modes, /\*\*Away\*\*/);
  assert.doesNotMatch(modes, /\*\*Night\*\*/, "Night is Away's alias, not a mode of its own");
  for (const rule of [/trickster work/, /work\.awayMerge/, /autoMerge/, /later: /, /morning: /, /Decided: /, /usage limit/i, /"back", "stop away" or "normal mode"/, /hand-off/i]) assert.match(modes, rule);
  for (const gone of [/one heavy job at a time/i, /below-normal/, /git config trickster\.(mode|away)/]) assert.doesNotMatch(modes, gone);
  assert.match(text("skills", "orchestrate", "notice.md"), /Away/);
});

test("value 1/2/5/8 (#448): modes.md has one Away rule list; no text of value 8 names Night as a mode; no text says a request ends Away", () => {
  const modes = text("skills", "orchestrate", "modes.md");
  assert.equal((modes.match(/^- \*\*Away\*\*/gm) || []).length, 1, "one Away entry");
  assert.match(modes, /^- \*\*Night run\*\*/m, "a night run has its own entry (#934)"); assert.doesNotMatch(modes, /way into Away|kind of Away/i, "a night run is not Away");
  assert.match(modes, /\baway\b[^\n]*\bbrb\b|continue until I'm back/i, "the away entry: continue the current plan");
  assert.match(modes, /24 h/, "the open-ended Away's ceiling");
  const files = [["skills", "orchestrate", "modes.md"], ["skills", "orchestrate", "SKILL.md"], ["skills", "session-end", "SKILL.md"], ["scripts", "lib", "config.js"], ["README.md"]];
  for (const parts of files) {
    const body = text(...parts);
    assert.doesNotMatch(body, /\bNight(?! is not a mode| run\b)\b(?! *"|\]| *\()|\bAway and Night\b|the former Night/, `${parts.join("/")} names Night as a mode`);
    assert.doesNotMatch(body, /\ba request\b[^.\n]{0,80}\bends Away\b|any message (?:from you )?ends (?:Away|it)/i, `${parts.join("/")}: a request never ends Away`);
  }
  assert.match(text("skills", "orchestrate", "SKILL.md"), /"back", "stop away" or "normal mode"/);
});

test("skills: session-end offers Away as its last step", () => {
  const skill = text("skills", "session-end", "SKILL.md");
  const last = skill.lastIndexOf("Away");
  assert.ok(last > skill.indexOf("Hand-off"), "Away is offered after the hand-off step");
  assert.match(skill, /Do the block now \/ later \/ skip|Away for/);
});

// --- #449 usage pacing (docs/specs/one-away-mode.md value 16) -------------------------------------------------------

test("config: modes.usageCap defaults to 85, takes 50-100 whole percents, and refuses 49, 101 and 85.5 by its key", () => {
  const { withDefaults } = lib("config");
  assert.equal(withDefaults(valid()).modes.usageCap, 85);
  assert.equal(withDefaults(valid({ modes: { usageCap: 70 } })).modes.usageCap, 70);
  for (const cap of [50, 100]) assert.deepEqual(errorsOf(valid({ modes: { usageCap: cap } })), [], `usageCap ${cap}`);
  for (const cap of [49, 101, 85.5, "85"]) {
    const errors = errorsOf(valid({ modes: { usageCap: cap } }));
    assert.equal(errors.length, 1, `usageCap ${cap}: ${JSON.stringify(errors)}`);
    assert.ok(errors[0].startsWith("modes.usageCap: ") && !/unknown key/.test(errors[0]), errors[0]);
  }
});

test("skills: notice.md and modes.md name one limit and the day estimate, the jobs it holds back, its one hand-off line, the no-tool case", () => { // #1003, #1417
  const [notice, modes] = ["notice.md", "modes.md"].map((file) => text("skills", "orchestrate", file));
  for (const skill of [notice, modes]) for (const name of [/modes\.usageCap/, /day estimate/i, /weekly stop/i]) assert.match(skill, name);
  const both = `${notice}\n${modes}`;
  assert.doesNotMatch(both, /paused at <n>% weekly usage/, "the old hand-off line");
  for (const part of [/story orchestrate --limits/, /trickster:builder/, /trickster:test-writer/, /Codex/, /\bLight\b/, /running (agents|work) finish/i]) assert.match(notice, part);
  for (const part of [/paused: weekly stop N% reached/, /day estimate[^\n]*never stops/i]) assert.match(both, part);
  assert.doesNotMatch(both, /night cap/i);
  assert.deepEqual([...new Set(both.match(/paused: [^"\n]*/g))], ["paused: weekly stop N% reached"]);
  assert.match(both, /12\.5\D+25\D+37\.5\D+50\D+62\.5\D+75\D+87\.5\D+100/, "the worked table of the day estimate");
  assert.match(notice, /no usage tool[^.]*(says so once|once)/i, "the no-tool case: said once, then goes on");
  assert.match(modes, /every mode/i, "the cap is not an Away-only rule");
});
