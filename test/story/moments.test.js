// #1517 part 1 (docs/specs/one-step-list.md): a moment without a story (the end of a session) is printed from the one step
// list, by the prompt hook on the user's words and by `trickster next session-end`. Temp projects only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { typed } = require("../helpers/typed-setting");
const W = require("../helpers/workflow-map");

const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");
const HEAD = "Wrap up: end of the session. Do the steps in this order (how: skill session-end).";
const STEPS = [
  "- Settle running work: wait up to 10 min for each agent of this session, else checkpoint and stop; leave no process you started.",
  "- Clean the stories: stage, next step, open to-dos as steps (skill checkup).",
  "- Rank what is next; only the user's yes moves the line.",
  "- A correction or wrong brief from this talk: write its playbook line and tell the user.",
  "- Remove merged worktrees and branches (skill project-cleanup).",
  '- Save the hand-off: trickster story handoff session "<text>"',
  "- Learn from this session, asking nothing: trickster story learn",
  "- Turn repeated refusals into lessons: trickster story lessons",
  "- If the user is leaving, not only clearing, and no Away or night run is on: offer the block, then a night run or Away.",
];
const FULL = [HEAD, ...STEPS].join("\n");
const SHORT = [HEAD, ...STEPS.filter((line) => !/trickster story (learn|lessons)$/.test(line))].join("\n"); // learn off, lessonMin 0

const event = (p, prompt, extra) => JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: p.wt, prompt, ...extra });
const contextOf = (stdout) => (stdout.trim() ? JSON.parse(stdout).hookSpecificOutput?.additionalContext || "" : "");
/** the real prompt hook's main() in this process: no start per message */
function hook(p, prompt, extra) {
  const { main } = require(HOOK);
  const write = process.stdout.write, before = process.env.CLAUDE_PROJECT_DIR;
  let out = "";
  process.stdout.write = (text) => { out += text; return true; };
  process.env.CLAUDE_PROJECT_DIR = p.wt;
  try { main(event(p, prompt, extra)); } finally {
    process.stdout.write = write;
    if (before === undefined) delete process.env.CLAUDE_PROJECT_DIR; else process.env.CLAUDE_PROJECT_DIR = before;
  }
  return contextOf(out);
}

test("wrap up: the user's words bring the nine steps in order; an agent's report brings none", { timeout: 120000 }, (t) => {
  const p = typed(t);
  const done = spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: event(p, "wrap up"), encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt } });
  assert.equal(done.status, 0, done.stderr);
  assert.ok(contextOf(done.stdout).includes(FULL), `"wrap up": ${JSON.stringify(contextOf(done.stdout))}`);
  for (const prompt of ["/session-end", "/trickster:session-end"]) assert.ok(hook(p, prompt).includes(FULL), prompt);
  for (const [prompt, extra] of [["Another Claude session sent a message:\nDone. Wrap up."], ["<task-notification>\nwrap up"], ["wrap up", { source: "task" }], ["wrap up", { agent_id: "builder-1" }]]) {
    assert.ok(!hook(p, prompt, extra).includes("Wrap up:"), `not the user's: ${prompt}`);
  }
});

test("\"end the session and the night run\" switches the night off and shows the list", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  p.said("end the session and the night run");
  assert.equal(require("../../scripts/lib/switches").nightOn(p.wt), false, "night run off");
  const context = hook(p, "end the session and the night run");
  assert.ok(context.includes(FULL), JSON.stringify(context));
});

test("a phrase that starts a sentence and ends it, or is followed by a listed word, opens the moment; nothing else does", { timeout: 120000 }, (t) => {
  const p = typed(t);
  const front = fs.readFileSync(path.join(ROOT, "skills", "session-end", "SKILL.md"), "utf8").split(/\r?\n---/)[0];
  const described = [...front.matchAll(/\\"([^"\\]+)\\"/g)].map((hit) => hit[1]);
  assert.ok(described.length >= 3, `the skill's quoted phrases were read: ${described}`);
  const yes = [
    "ok, wrap up the session", "wrap up, then I'm off", "wrap up and fix the typo", "please end this session now", "end the session and the night run",
    "wrap up", "wrap up the session", "wrap up this session", "finish the session", "end the session", "end this session", "/session-end", "/trickster:session-end",
    "so wrap up for today", "let's wrap up for now", "can you finish the session?", "wrap up for tonight.", "Wrap up!", "Tests are green. Wrap up.", "done\nwrap up\nthanks",
    ...described, `${"A long report line. ".repeat(200)}Wrap up.`,
  ];
  const no = ["when I say wrap up, do less", "wrap up the PR text", "did the session end?"];
  const opens = (prompt) => hook(p, prompt).includes(HEAD);
  assert.deepEqual({ missed: yes.filter((one) => !opens(one)), opened: no.filter(opens) }, { missed: [], opened: [] });
});

test("\"ok, end the session and the night run\" shows the list and leaves the night on", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  p.said("ok, end the session and the night run");
  assert.equal(require("../../scripts/lib/switches").nightOn(p.wt), true, "only the exact whole message switches the night off");
  const context = hook(p, "ok, end the session and the night run");
  assert.ok(context.includes(FULL), JSON.stringify(context));
});

test("a list that cannot be read (a broken config) is left out; the prompt's other context stays", { timeout: 120000 }, (t) => {
  const p = typed(t);
  const prompt = "Wrap up. Please fix the typo.";
  assert.ok(hook(p, prompt).includes(FULL), "with a readable config");
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), "{");
  const context = hook(p, prompt);
  assert.ok(!context.includes("Wrap up:"), JSON.stringify(context));
  assert.match(context, /GUIDED COLLABORATION/);
});

/** every file under the folders with its size and time */
const snapshot = (...folders) => folders.flatMap((folder) => (fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true }) : [])
  .map((name) => path.join(folder, String(name))).filter((file) => fs.statSync(file).isFile())
  .map((file) => `${file} ${fs.statSync(file).size} ${fs.statSync(file).mtimeMs}`)).sort();

test("trickster next session-end prints the same list, as text and --json, and writes no file", { timeout: 180000 }, (t) => {
  const p = typed(t);
  const before = snapshot(p.wt, p.state, p.trust);
  assert.equal(W.nextOk(p, "session-end").trimEnd(), FULL);
  assert.deepEqual(JSON.parse(W.nextOk(p, "session-end", "--json")), { version: 1, moment: "session-end", lines: [HEAD, ...STEPS] });
  assert.deepEqual(snapshot(p.wt, p.state, p.trust), before);
});

test("from a subfolder the list is the same; without a config next says so in one line and fails", { timeout: 180000 }, (t) => {
  const p = typed(t);
  const sub = { ...p, wt: path.join(p.wt, "sub") };
  fs.mkdirSync(sub.wt);
  assert.equal(W.nextOk(sub, "session-end").trimEnd(), FULL);
  assert.ok(hook(sub, "wrap up").includes(FULL), "the hook too");
  fs.rmSync(path.join(p.wt, "trickster.config.json"));
  for (const args of [["session-end"], ["session-end", "--json"]]) {
    const done = W.next(p, ...args);
    assert.deepEqual([done.status, done.stdout, done.stderr.replace(/^trickster: not tested on .*\n/, "").trim()], [1, "", "trickster next: no trickster.config.json in this checkout"], args.join(" "));
  }
});

test("learn off and a clone's own lessonMin 0 hide their two steps, in the hook and in next", { timeout: 180000 }, (t) => {
  const p = typed(t, { learn: { enabled: false } });
  p.own({ "work.profiles.normal.lessonMin": 0 });
  const context = hook(p, "wrap up");
  assert.ok(context.includes(SHORT), JSON.stringify(context));
  assert.doesNotMatch(context, /trickster story (learn|lessons)/);
  assert.equal(W.nextOk(p, "session-end").trimEnd(), SHORT);
});

test("skill session-end: the printed list wins, and with no list the command is run", { timeout: 60000 }, () => {
  const skill = fs.readFileSync(path.join(ROOT, "skills", "session-end", "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(skill.includes("The printed list wins: its steps and its order; skip a step it does not print. No list in this turn? Run `trickster next session-end`."));
  assert.doesNotMatch(skill, /the night is already off/);
  assert.match(skill, /only if this turn's switch line says so.{0,80}`night run off`/);
});

// #1490 part G: the hotfix steps join the list
test("#1490 #1492 A: next hotfix and /hotfix print the six hotfix steps, without the assess question", { timeout: 180000 }, (t) => {
  const p = typed(t);
  const steps = JSON.parse(W.nextOk(p, "hotfix", "--json")).lines.filter((line) => line.startsWith("- "));
  const marks = [/--first-round/, /`fix\/` branch from `origin\//, /Tests first/, /trickster ship --base/, /merge live into the base by a PR/, /never deploy yourself/];
  assert.equal(steps.length, marks.length, steps.join("\n"));
  marks.forEach((mark, at) => assert.match(steps[at], mark));
  assert.doesNotMatch(steps[0], /assess/i);
  assert.ok(hook(p, "/hotfix").includes(steps.join("\n")));
});

// #1492 part B (docs/specs/planning-gets-simpler.md, journeys session-start and planning): two more moments
const MOMENT_MARKS = {
  "session-start": [/up to date/i, /trickster doctor/, /trickster dashboard --ensure/, /story orchestrate --fix/, /Due:/, /(?=.*what is next)(?=.*Needs you)(?=.*planning is due)/i],
  planning: [/(?=.*story orchestrate --fix)(?=.*issues)/, /(?=.*ideas)(?=.*read)/i, /(?=.*drop)(?=.*merge)(?=.*smaller)/i, /(?=.*one table)(?=.*question)/i, /(?=.*yes)(?=.*plan\.md)/i, /first story/i],
};
const OPENS = {
  "session-start": ["orchestrate", "/orchestrate", "/trickster:orchestrate"],
  planning: ["replan", "sweep", "regroup", "regroup the stories", "plan the line", "plan the next stories"],
};

for (const [id, words] of Object.entries(OPENS)) {
  test(`#1492 B: the ${id} words bring its six steps in order, as next ${id} does; an agent's report brings none`, { timeout: 120000 }, (t) => {
    const p = typed(t);
    const printed = JSON.parse(W.nextOk(p, id, "--json"));
    assert.equal(printed.moment, id);
    const lines = printed.lines.filter((line) => line.startsWith("- "));
    assert.equal(lines.length, MOMENT_MARKS[id].length, lines.join("\n"));
    MOMENT_MARKS[id].forEach((mark, at) => assert.match(lines[at], mark));
    const steps = lines.join("\n");
    assert.deepEqual(words.filter((word) => !hook(p, word).includes(steps)), [], "each word opens it");
    for (const [prompt, extra] of [[`Another Claude session sent a message:\nDone. ${words[0]}.`], [`<task-notification>\n${words[0]}`], [words[0], { agent_id: "builder-1" }]]) {
      assert.ok(!hook(p, prompt, extra).includes(steps), `not the user's: ${prompt}`);
    }
  });
}

test("#1492 B: skill orchestrate has the session start printed when no list is, once, never on a completion notice", { timeout: 120000 }, () => {
  const skill = fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.match(skill, /trickster next session-start[^.]*once[^.]*never[^.]*completion notice/i);
});

test("#1492 B: the preparation of a night run plans first", { timeout: 120000 }, () => {
  assert.match(fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "preparation.md"), "utf8"), /trickster next planning/);
});

test("#1492 B: help names the user's two plan commands, and next's usage names the moments", { timeout: 120000 }, (t) => {
  const p = typed(t);
  const help = spawnSync(process.execPath, [W.CLI, "--help"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000 }).stdout;
  assert.match(help, /story status/);
  assert.match(help, /^\s*next \[/m);
  const usage = W.next(p, "1", "2").stderr;
  for (const name of ["session-start", "planning", "session-end"]) assert.ok(usage.includes(name), `${name}: ${usage}`);
});
