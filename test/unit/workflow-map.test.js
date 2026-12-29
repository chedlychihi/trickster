// early: checks the whole workflow map
// #874 (spec workflow-map values 1, 5-8, Test plan "Rules"): the map and trickster's real parts agree both ways, rule
// `workflow` is the printed map, the two skills name what the map names. The entry shape is in the header of
// test/story/workflow-map.test.js. Every list is read from the code or the folders, never copied here:
//  state words: the `id: "..."` literals of scripts/story/status-state.js (it exports only the in-flight and done lists);
//  modes: MODES of scripts/lib/config.js; work profiles: config-work NAMES; 
//  merge routes (no list in the code): the values of prGate.ci (config-ci SCHEMA) ;
//  skills and agents: the folders skills/ and agents/.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const W = require("../helpers/workflow-map");

const read = (...file) => fs.readFileSync(path.join(ROOT, ...file), "utf8").replace(/\r\n?/g, "\n");
const stateWords = () => [...new Set([...read("scripts/story/status-state.js").matchAll(/\bid: "([a-z-]+)"/g)].map((hit) => hit[1]))];
const skillNames = () => fs.readdirSync(path.join(ROOT, "skills")).filter((name) => fs.existsSync(path.join(ROOT, "skills", name, "SKILL.md")));
const agentNames = () => fs.readdirSync(path.join(ROOT, "agents")).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3));
const menuSkills = () => skillNames().filter((name) => !/^user-invocable: false$/m.test(read("skills", name, "SKILL.md").split("\n---")[0]));
const has = (kind, id) => W.entries().some((one) => one.kind === kind && one.id === id);
const covered = (kind, name) => W.entries().some((one) => one[kind] === name) || W.entries().some((one) => one.id === name && one.kind === (kind === "skill" ? "skill" : "agent") && one.part === false && one.reason);

test("the map is plain data: six kinds and the parts that are no part, each with an id, a name and one clean line", { timeout: 60000 }, () => {
  const entries = W.entries();
  assert.ok(Array.isArray(entries) && entries.length > 30, "the map holds the states, modes, profiles, routes");
  const seen = new Set();
  for (const one of entries) {
    const key = `${one.kind}:${one.id}`;
    assert.ok(!seen.has(key), `${key} twice`);
    seen.add(key);
    if (one.part === false) { assert.ok(["skill", "agent"].includes(one.kind) && one.reason, `${key}: part false needs a skill or agent kind and a reason`); continue; }
    assert.ok(["step", "mode", "profile", "route", "moment"].includes(one.kind), `${key}: kind`);
    for (const field of ["id", "name", "line"]) assert.ok(typeof one[field] === "string" && one[field].trim(), `${key}: ${field}`);
    assert.doesNotMatch(`${one.name}${one.line}`, /[\u0000-\u001f\u007f<>]/, `${key}: one clean line, no markup (the panel and the text print it)`);
  }
  for (const one of entries.filter((entry) => entry.kind === "moment")) {
    assert.ok(Array.isArray(one.opens) && one.opens.length && one.opens.every((phrase) => typeof phrase === "string" && phrase.trim()), `${one.id}: opens`);
    assert.ok(Array.isArray(one.steps) && one.steps.length, `${one.id}: steps`);
    assert.equal(new Set(one.steps.map((step) => step.id)).size, one.steps.length, `${one.id}: a step id twice`);
    for (const step of one.steps) for (const field of ["id", "line"]) assert.ok(typeof step[field] === "string" && step[field].trim() && !/[\u0000-\u001f\u007f]/.test(step[field]), `${one.id} ${step.id}: ${field}`);
  }
  for (const one of entries.filter((entry) => entry.kind === "step")) {
    assert.equal(typeof one.actor, "string", `${one.id}: actor`);
    assert.ok(one.yours === null || typeof one.yours === "string", `${one.id}: yours is text or null`);
    assert.ok(Array.isArray(one.settings), `${one.id}: settings`);
    if (one.after !== undefined) assert.ok(has("step", one.after), `${one.id}: after ${one.after} is a step`);
    if (one.usedBy !== undefined) assert.ok(require("../../scripts/story/facts").KINDS.includes(one.usedBy), `${one.id}: usedBy ${one.usedBy} is a fact kind`);
    for (const [route, change] of Object.entries(one.byRoute || {})) {
      assert.ok(require("../../scripts/story/route").ROUTES.includes(route), `${one.id}: route ${route}`);
      if (change.after !== undefined) assert.ok(has("step", change.after), `${one.id}: ${route} after ${change.after}`);
    }
  }
});

test("code to map: every state word, mode, work profile, merge route, skill and agent has an entry (or part: false with its reason)", { timeout: 60000 }, () => {
  const words = stateWords();
  const { IN_FLIGHT_IDS, DONE_IDS } = require("../../scripts/story/status-state");
  assert.ok(IN_FLIGHT_IDS.concat(DONE_IDS).every((id) => words.includes(id)) && words.length >= 19, "the state words were read");
  const routes = require("../../scripts/lib/config-ci").SCHEMA.ci.values;
  const wanted = [["step", words], ["mode", require("../../scripts/lib/config").MODES.map((mode) => mode.toLowerCase())], ["profile", require("../../scripts/lib/config-work").NAMES],
    ["route", routes]];
  assert.deepEqual(wanted.flatMap(([kind, ids]) => ids.filter((id) => !has(kind, id)).map((id) => `${kind}:${id}`)), []);
  assert.ok(has("moment", "session-end"), "the end of a session is a moment");
  assert.ok(!has("skill", "session-end"), "session-end has its moment: no part: false row");
  assert.deepEqual(skillNames().filter((name) => !covered("skill", name)), [],"a skill nobody names and no part: false entry");
  assert.deepEqual(agentNames().filter((name) => !covered("agent", name)), [], "an agent nobody names and no part: false entry");
});

test("map to code: every command, skill, agent, state and setting the map names exists", { timeout: 60000 }, () => {
  const bin = read("bin", "trickster.js");
  const { withDefaults } = require("../../scripts/lib/config");
  const defaults = withDefaults({ project: { name: "x", owner: "t" } });
  const missing = [];
  for (const one of W.entries().filter((entry) => entry.part !== false).flatMap((entry) => [entry, ...(entry.kind === "moment" ? entry.steps : [])])) {
    if (one.kind === "step" && !stateWords().includes(one.id)) missing.push(`step ${one.id} is no state word`);
    for (const command of [one.command, ...Object.values(one.byRoute || {}).map((change) => change.command)].filter(Boolean)) {
      const word = /^trickster (?:--\S+ )*([a-z-]+)/.exec(command)?.[1];
      if (!word || !new RegExp(`command === "${word}"`).test(bin)) missing.push(`${one.id}: command ${command}`);
    }
    if (one.skill && !skillNames().includes(one.skill)) missing.push(`${one.id}: skill ${one.skill}`);
    if (one.agent && !agentNames().includes(one.agent)) missing.push(`${one.id}: agent ${one.agent}`);
    for (const key of [...(one.settings || []), ...(one.offs || []).map((off) => off.key)]) { // the keys of `offs` too (#874 fix round)
      const found = key.replace("<profile>", "normal").split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), defaults);
      // a setting with no shipped default (builderCheckOn, #1260) is read as `trickster settings` reads it
      if (found === undefined && require("../../scripts/lib/settings").valueOf(defaults, key.replace("<profile>", "normal")) === null) missing.push(`${one.id}: setting ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("rule workflow is the printed map, ends with the hand-out sentence, and the print script prints the same", { timeout: 60000 }, () => {
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "story", "workflow-map-print.js")), "scripts/story/workflow-map-print.js is missing");
  const printed = require("../../scripts/story/workflow-map-print").text();
  assert.equal(read("rules", "workflow.md"), printed.endsWith("\n") ? printed : `${printed}\n`, "run: node scripts/story/workflow-map-print.js --write");
  assert.match(printed, /the main conversation hands out work and reviews; it doesn't build, except a direct-path change \(skill orchestrate\)/i, "the sentence fewer-tokens.test.js allows in the block");
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "wm é "));
  try {
    const done = spawnSync(process.execPath, [path.join(ROOT, "scripts", "story", "workflow-map-print.js")], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000 });
    assert.equal(done.status, 0, done.stderr);
    assert.equal(done.stdout.trimEnd(), printed.trimEnd(), "without --write it prints and changes nothing");
  } finally { fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 5 }); }
});

test("skill where names every stage, mode and menu command the map names; the phase 6 line is gone", { timeout: 60000 }, () => {
  const where = read("skills", "where", "SKILL.md").toLowerCase();
  assert.doesNotMatch(where, /comes in phase 6|dashboard: phase 6/, "the stale dashboard line");
  const { STAGES } = require("../../scripts/story/stages");
  const mapped = new Set(W.entries().map((one) => one.skill).filter(Boolean));
  const typed = menuSkills().filter((name) => mapped.has(name));
  assert.ok(typed.length >= 1, "the map names a menu skill");
  const absent = (text, names) => names.filter((name) => !text.includes(name.toLowerCase()));
  assert.deepEqual(absent(where, require("../../scripts/lib/config").MODES), [], "where: modes");
  assert.deepEqual(absent(where, STAGES.map((stage) => stage.label)), [], "where: stages");
  assert.deepEqual(absent(where, typed.map((name) => `/${name}`)), [], "where: menu commands");
});

test("skill orchestrate points to trickster next after an agent ends and when the owner asks what now", { timeout: 60000 }, () => {
  const text = read("skills", "orchestrate", "SKILL.md");
  const lines = text.split("\n").filter((line) => line.includes("trickster next"));
  assert.ok(lines.some((line) => /agent/i.test(line)), "after every agent's end");
  assert.ok(lines.some((line) => /what now/i.test(line)), "when the owner asks what now");
  assert.ok(lines.length >= 2);
});

test("doctor: a project's own stage without a line gets one note; with a line none", { timeout: 60000 }, () => {
  const doctor = require("../../scripts/checks/doctor");
  assert.equal(typeof doctor.mapNotes, "function", "scripts/checks/doctor.js: mapNotes(root, config) -> string[]");
  const stage = { kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off" };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wm é "));
  try {
    const bare = doctor.mapNotes(root, { extensions: [stage] });
    assert.equal(bare.length, 1, bare.join("\n"));
    assert.match(bare[0], /Sign-off/);
    assert.deepEqual(doctor.mapNotes(root, { extensions: [{ ...stage, line: "the client signs it off" }] }), []);
    assert.deepEqual(doctor.mapNotes(root, { extensions: [] }), []);
  } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); }
});

// #874 fix round: a command of the map must take the arguments the map gives it (an <id> is a story number, a <pr> a PR number)
test("every command of the map is accepted by the CLI with a story number; the heavy ones name only flags their usage line has", { timeout: 180000 }, (t) => {
  const { simplify, story } = require("../helpers/simplify");
  const p = simplify(t, {});
  p.seed([story(1)], {});
  p.view({});
  const usage = read("scripts", "lib", "usage.js");
  const commands = new Set(W.entries().flatMap((one) => [one.command, ...Object.values(one.byRoute || {}).map((change) => change.command)]).filter(Boolean));
  const refused = [];
  for (const command of commands) {
    const words = command.replace(/<id>|<pr>/g, "1").split(" ").slice(1);
    if (["story", "codex", "runs"].includes(words[0])) {
      const done = spawnSync(process.execPath, [W.CLI, ...words], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env } });
      if (/usage:|unknown (command|flag)/i.test(`${done.stderr}${done.stdout}`)) refused.push(`${command}: ${`${done.stderr}${done.stdout}`.split("\n")[0]}`);
    } else {
      const line = usage.split("\n").find((entry) => entry.startsWith(`  ${words[0]} `)) || "";
      for (const flag of words.filter((word) => word.startsWith("--"))) if (!line.includes(flag)) refused.push(`${command}: ${flag} is not in the usage line`);
    }
  }
  assert.deepEqual(refused, []);
});

// #1190 (docs/features/how-trickster-learns.md): each role says how it starts; a role nothing calls is red.
const RHYTHM = /\b(daily|weekly|monthly|session end)\b/i;
/** The problems of one role: kind from STARTS, description from its file, callers: the skills and rules naming trickster:<role> */
function roleProblems(name, { kind, description, callers, dueRows }) {
  if (!["step", "some", "due", "request"].includes(kind)) return [`${name}: no row in STARTS`];
  const found = RHYTHM.test(description) && kind !== "due" ? [`${name}: a rhythm in its description, but kind ${kind}`] : [];
  if (kind === "due" && !dueRows.includes(`trickster:${name}`)) found.push(`${name}: due, but no row of the due line`);
  if (kind !== "due" && !callers.some((file) => file !== `skills/${name}/SKILL.md`)) found.push(`${name}: no skill or rule names trickster:${name}`);
  return found;
}

test("a role nothing calls is found: today's three cases", { timeout: 120000 }, () => {
  const problems = (name, role) => roleProblems(name, { description: "", callers: [], dueRows: "", ...role });
  assert.equal(problems("retro", { kind: "some", description: "Use for the weekly retro", callers: ["skills/retro/SKILL.md"] }).length, 2, "a rhythm, and only its own skill");
  assert.equal(problems("docs-checker", { kind: "some" }).length, 1, "nothing names it");
  assert.equal(problems("prompt-reader", { kind: "step", description: "Use at session end", callers: ["skills/session-end/SKILL.md"] }).length, 1);
  assert.deepEqual(problems("retro", { kind: "due", description: "weekly", dueRows: "start trickster:retro" }), []);
});

test("every shipped role says how it starts, and something starts it", { timeout: 120000 }, () => {
  const { STARTS } = require("../../scripts/story/workflow-map-others");
  assert.ok(STARTS, "scripts/story/workflow-map-others.js exports STARTS");
  const fixed = { step: ["card-reviewer", "spec-reviewer"], due: ["docs-checker", "prompt-reader", "retro"], request: ["module-reviewer", "researcher"] };
  const kinds = Object.fromEntries(agentNames().map((name) => [name, Object.keys(fixed).find((kind) => fixed[kind].includes(name)) || "some"]));
  assert.deepEqual({ ...STARTS }, kinds);
  const walk = (folder) => fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`]));
  const files = ["skills", "rules"].flatMap(walk).filter((file) => file.endsWith(".md")).map((file) => [file, read(file)]);
  const dueRows = read("scripts/story/roles-due.js");
  const found = agentNames().flatMap((name) => roleProblems(name, { kind: STARTS[name], description: /^description:(.*)$/m.exec(read("agents", `${name}.md`))?.[1] || "",
    callers: files.filter(([, text]) => new RegExp(`trickster:${name}\\b`).test(text)).map(([file]) => file), dueRows }));
  assert.deepEqual(found, []);
});

// #1190 (docs/specs/short-menu.md value 3): each hidden skill says how it starts; `from` is the file that starts a step or
// some skill. SKILL_STARTS: { <skill>: { kind, from } } in scripts/story/workflow-map-others.js.
function startProblem(name, start, text) {
  if (!["step", "some", "due", "request"].includes(start?.kind)) return `${name}: no word in SKILL_STARTS`;
  if (!["step", "some"].includes(start.kind)) return null;
  if (!start.from || start.from.startsWith(`skills/${name}/`)) return `${name}: no other file starts it`;
  const names = new RegExp(`(\\bskills? \`?|trickster:|skills/)${name}(?![\\w-])`, "i");
  return names.test(text(start.from)) ? null : `${name}: ${start.from} does not name it`;
}

test("a skill nothing starts is found: no word, its own file, a file that does not name it", { timeout: 60000 }, () => {
  const text = () => "Then skill `sync` runs.";
  assert.match(startProblem("sync", undefined, text), /no word/);
  assert.match(startProblem("sync", { kind: "step", from: "skills/sync/SKILL.md" }, text), /no other file/);
  assert.match(startProblem("codex", { kind: "some", from: "rules/x.md" }, text), /does not name it/);
  assert.equal(startProblem("sync", { kind: "step", from: "rules/x.md" }, text), null);
});

test("every hidden skill says how it starts, and the file it names names it", { timeout: 60000 }, () => {
  const { SKILL_STARTS } = require("../../scripts/story/workflow-map-others");
  assert.ok(SKILL_STARTS, "scripts/story/workflow-map-others.js exports SKILL_STARTS");
  const words = { step: ["feature-build", "ship-a-branch", "pr-format", "worktree", "reuse-first", "sync"], some: ["ci-failure", "codex", "references", "regroup", "ux-research"],
    due: ["retro", "docs-check"], request: ["assess", "checkup", "where", "extend", "project-cleanup", "test-audit", "audit"] };
  const wanted = Object.entries(words).flatMap(([kind, names]) => names.map((name) => [name, kind]));
  assert.deepEqual(Object.fromEntries(Object.entries(SKILL_STARTS).map(([name, start]) => [name, start.kind])), Object.fromEntries(wanted));
  assert.deepEqual(skillNames().filter((name) => !menuSkills().includes(name) && !SKILL_STARTS[name]), [], "a hidden skill without a word");
  assert.deepEqual(wanted.map(([name]) => startProblem(name, SKILL_STARTS[name], read)).filter(Boolean), []);
});
