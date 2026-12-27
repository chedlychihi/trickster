// Journey ask (#1317, docs/specs/allow-questions.md): a change runs alone and its question carries trickster's own sentence.
// The shell gates are called as a function (runGates, GATES); only the last test starts processes. The coverage and
// empty-value rules of value 5 are here too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, templateSet, minimalConfig } = require("../helpers/project");
const { fire, withCopy } = require("../helpers/fast-hooks");
const { judge, asked, refused, silent, literal, nightOn, awayOn, shipAsk, setSwitch } = require("../helpers/ask");

delete process.env.CLAUDE_PROJECT_DIR; // the gate reads the input's cwd
const tpls = templateSet();
test.after(() => { tpls.check(); tpls.dispose(); });
const repo = (t, extra) => tpls.copy(t, extra ? { config: minimalConfig(extra) } : {});

const AUTO_ON = 'Let trickster add checked and reviewed work to the main version without asking you? Risky work waits for you, unless you allowed that too. Undo: type "auto merge off".';
const NIGHT_SET = 'Let trickster also add risky work to the main version without asking, until 12:00? It only does this while auto merge is on (now off). Checks still run. Undo: type "night run off".';

test("ask: a lone switch nightRun answers ask with the table sentence, in both shells, with or without a description", { timeout: 120000 }, (t) => {
  const p = repo(t);
  assert.equal(asked(p.main, "trickster switch nightRun 12:00"), NIGHT_SET);
  assert.equal(asked(p.main, "trickster switch nightRun 12:00", { tool: "PowerShell", more: { run_in_background: true } }), NIGHT_SET);
});

test("ask: every written form of the program is the same change", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const forms = ['node "C:/My Tools (1)/trickster/bin/trickster.js" switch autoMerge on', "node C:/t/bin/trickster.js switch autoMerge on", "Trickster switch autoMerge on",
    "TRICKSTER.CMD switch autoMerge on", "trickster.ps1 switch autoMerge on", '"trickster" switch autoMerge on'];
  for (const command of forms) assert.equal(asked(p.main, command), AUTO_ON, command);
});

test("ask: a change that is not alone is refused with the command to run alone", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const change = "trickster work light";
  const alone = /Run it alone: trickster work light\s*(\n|$)/;
  const glued = {
    Bash: [`${change} 2>&1 | grep x`, `x; ${change}`, `true && ${change}`, `${change} || true`, `true\n${change}`, `${change} &`, `echo $(${change})`, `echo \`${change}\``, `(x; ${change})`,
      `${change} > out.txt`, `bash -c "${change}"`, `sh -c '${change}'`, `bash <<'EOF'\n${change}\nEOF`, `rtk ${change}`],
    PowerShell: [`x; ${change}`, `${change} | Out-String`, `${change} > out.txt`, `$x = ${change}`, `Write-Output $(${change})`, `pwsh -Command "${change}"`, `powershell -c '${change}'`, `cmd /c "${change}"`, `& { x; ${change} }`],
  };
  for (const [tool, commands] of Object.entries(glued)) for (const command of commands) refused(p.main, command, alone, { tool });
  for (const tool of ["Bash", "PowerShell"]) refused(p.main, `cd sub && ${change}`, /Go to sub first, as its own command\. Then run alone: trickster work light/, { tool });
});

test("ask: a lone change in brackets or behind the call operator never runs without a question", { timeout: 120000 }, (t) => {
  const p = repo(t);
  for (const [tool, command] of [["Bash", "(trickster work light)"], ["Bash", "{ trickster work light; }"], ["PowerShell", "(trickster work light)"], ["PowerShell", "& trickster work light"]]) {
    const got = judge(p.main, command, { tool });
    assert.ok(got.code === 2 || got.said.permissionDecision === "ask", `${command}: passed without a question`);
  }
});

test("ask: text that only names a command gets no answer", { timeout: 120000 }, (t) => {
  const p = repo(t);
  for (const command of ['git commit -m "trickster switch x on"', 'echo "trickster work light"', "cat > notes.md <<'EOF'\ntrickster switch autoMerge on\nEOF", 'grep -rn "trickster approve" docs', "trickster show", "trickster show --detect", "trickster status"]) silent(p.main, command);
  silent(p.main, "@'\ntrickster work light\n'@ | Set-Content a.md", { tool: "PowerShell" });
});

test("ask: a read that would ask is refused with the free form", { timeout: 120000 }, (t) => {
  const p = repo(t);
  for (const command of ["trickster switch", "trickster switch autoMerge", "trickster profile", "trickster profile --story 5", "trickster work"]) {
    refused(p.main, command, /Reading never asks: run trickster show/);
  }
  refused(p.main, "trickster setup --detect", /Reading never asks: run trickster show --detect/);
  for (const command of ["trickster switch --help", "trickster work --help", "trickster profile --help"]) refused(p.main, command, /run trickster --help/);
});

test("ask: switch sentences name the value and what undoes it", { timeout: 120000 }, (t) => {
  const p = repo(t);
  assert.equal(asked(p.main, "trickster switch autoMerge off"), 'Stop trickster adding work to the main version without asking? Work already added stays. Undo: type "auto merge on".');
  assert.equal(asked(p.main, "trickster switch autoMerge --clear"), 'Stop trickster adding work to the main version without asking? Work already added stays. Undo: type "auto merge on".');
  assert.equal(asked(p.main, "trickster switch riskyMerge on"), 'Set "add risky work without asking" to on? It only does this while auto merge is on. Checks still run. Undo: type "switch riskyMerge off".');
  const words = { localGate: "check risky changes on this PC first", approvalCarry: "keep a review after a clean update", behindOk: "add work that is slightly behind", dashboardStart: "start the dashboard with a session" };
  for (const [name, text] of Object.entries(words)) assert.equal(asked(p.main, `trickster switch ${name} off`), `Set "${text}" to off? Your files stay. Undo: type "switch ${name} on".`);
  assert.equal(asked(p.main, "trickster switch nightRun off"), "Turn off the night run? Risky work waits for you again.", "no night set: nothing to go back to");
  nightOn(p.main);
  setSwitch(p.main, "riskyMerge", "on");
  assert.match(asked(p.main, "trickster switch nightRun --clear"), /^Turn off the night run\? Undo: type "night run until \d\d:\d\d"\.$/);
});

test("ask: work sentences name the speed, the time away and where agents test", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const speed = 'Change the work speed from normal to light? This sets how much runs at once, how plans are checked and which tests run while building. The required tests and reviews before a merge stay. Undo: tell Claude "work speed normal".';
  const away = (until) => `Set trickster to away until ${until}? It works without asking you; some changes wait for you. Undo: type "back".`;
  assert.equal(asked(p.main, "trickster work light"), speed);
  assert.equal(asked(p.main, "trickster work --away 18:00"), away("18:00"));
  assert.equal(asked(p.main, "trickster work --away open"), away("you type back (24 hours at most)"));
  assert.equal(asked(p.main, "trickster work light --away 18:00"), `${speed} ${away("18:00")}`);
  assert.equal(asked(p.main, "trickster work --away off"), "End away? Trickster asks you questions again.");
  for (const [value, place] of [["pc", "on this PC"], ["default", "where the project says"]]) {
    assert.match(asked(p.main, `trickster work --checks ${value}`), literal(`Let agents test their finished work ${place}? The checks before a merge stay where they are.`));
  }
  assert.match(asked(p.main, "trickster work --checks github"), /on GitHub\?.*This project does not check on GitHub, so they still run on this PC\./);
  const hub = repo(t, { prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] } });
  assert.match(asked(hub.main, "trickster work --checks github"), /Your branch is uploaded to GitHub \(public in a public project\) and it may cost GitHub minutes\./);
  awayOn(p);
  assert.match(asked(p.main, "trickster work --away off"), /^End away\? Trickster asks you questions again\. Undo: tell Claude "away until [^"]+"\.$/);
});

test("ask: profile and clone setting sentences name the old and new value", { timeout: 120000 }, (t) => {
  const p = repo(t);
  assert.equal(asked(p.main, "trickster profile strict"), 'Change how strictly work is checked, in this copy of the project, from standard to strict? Your code stays. Undo: tell Claude "check profile standard".');
  assert.match(asked(p.main, "trickster profile quick --story 5"), /checked, for task 5, from standard to quick\?/);
  assert.match(asked(p.main, "trickster profile --clear"), /, in this copy of the project\? It is already standard/);
  assert.match(asked(p.main, "trickster profile --proof local"), /^Change how tests prove a change on this PC \(.+\)\? Your code stays\. Undo: tell Claude "set it back to .+"\.$/);
  assert.match(asked(p.main, "trickster profile --ci-parallel off"), /^Change how tests prove a change on this PC \(.+\)\?/);
  assert.match(asked(p.main, "trickster profile --ci linux"), /^Change which systems GitHub tests on, for everyone in this project \(.+\)\? Code stays\.$/);
  assert.match(asked(p.main, "trickster set work.builderCheckOn github"), /^Change .+ from pc to github, only in this copy of the project\? The team's settings stay\. Undo: tell Claude "set it back to pc"\.$/);
  for (const command of ["trickster set --unset work.builderCheckOn", "trickster unset work.builderCheckOn"]) {
    assert.match(asked(p.main, command), /^Change .+, only in this copy of the project\? It is already pc, so that does not change\. The team's settings stay\.$/, command);
  }
  assert.match(asked(p.main, "trickster set --ready build=opus"), /^Change these settings, only in this copy of the project: .*model that writes the code.+ to .+\? The team's settings stay\. Undo: tell Claude "set them back"\.$/);
  assert.equal(asked(p.main, "trickster set --reset"), 'Remove every setting made with "trickster set" in this copy of the project? This has no undo.');
});

// #1328 (docs/specs/auto-look.md value 12)
test("ask: a profile --clear that drops choices and has an undo says the undo does not bring them back", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const back = "The undo brings back the profile only, not your proof and parallel-run choices.";
  const set = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "profile", "strict"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDECODE: "" } });
  assert.equal(set.status, 0, set.stderr);
  assert.ok(asked(p.main, "trickster profile --clear").includes(back), asked(p.main, "trickster profile --clear"));
  assert.ok(!asked(p.main, "trickster profile --clear --proof").includes(back));
});

// #1328 value 2
test("ask: the auto look switch asks in its own sentences", { timeout: 120000 }, (t) => {
  const p = repo(t);
  assert.equal(asked(p.main, "trickster switch autoLook on"), 'Let trickster add screen work without waiting for your Look OK, when the picture check matched it to the drawing? You get the pictures afterwards. Undo: type "auto look off".');
  const off = 'Make screen work wait for your Look OK again? Work already added stays. Undo: type "auto look on".';
  for (const value of ["off", "--clear"]) assert.equal(asked(p.main, `trickster switch autoLook ${value}`), off, value);
});

test("ask: approve holds the exact command and the secret names; --all is refused", { timeout: 120000 }, (t) => {
  const lane = (command) => ({ lanes: [{ name: "unit", command, files: ["test/**"] }] });
  const p = repo(t, lane("node check.js --all"));
  assert.equal(asked(p.main, "trickster approve unit"), "Allow trickster to run this command in this copy of the project whenever it tests: node check.js --all? Your project files stay. If the command changes, it asks again.");
  const q = repo(t, { ...lane("node --test --test-timeout=60000 test/a.test.js"), env: { pass: ["MY_TOKEN"] } });
  assert.equal(asked(q.main, "trickster approve unit"), "Allow trickster to run this command in this copy of the project whenever it tests: node --test --test-timeout=60000 test/a.test.js? Your project files stay. If the command changes, it asks again, except for the names of its test files. It also gets MY_TOKEN.");
  refused(p.main, "trickster approve --all", /Approve one command at a time: trickster approve <lane>/);
});

test("ask: setup and the other verbs say what they write and how to undo it", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const file = path.join(p.dir, "my answers.json");
  fs.writeFileSync(file, JSON.stringify({ extras: { allow: true }, repo: { init: true, commit: true, create: "private" } }));
  const exact = {
    [`setup --answers "${file.replace(/\\/g, "/")}"`]: 'Set up trickster in this project? It writes its settings, CLAUDE.md and workflow files, lets Claude run trickster, tests and everyday git steps without asking, starts git here, makes a first commit, creates a private project on GitHub. Undo: tell Claude "undo the trickster setup"; the GitHub project stays until you delete it.',
    "setup --allow": 'Let Claude run trickster, tests and everyday git steps without asking, for everyone who uses this project\'s settings? Undo: tell Claude "remove the allow rules".',
    "setup --ship ask": 'Make trickster ask before it sends or adds work, for everyone in the project? Code stays. Undo: tell Claude "setup --ship free".',
    "setup --ship free": 'Make trickster send and add work without asking, for everyone in the project? Code stays. Undo: tell Claude "setup --ship ask".',
    "setup --statusline": 'Show trickster\'s agents in the status line, only in this copy of the project? Undo: tell Claude "remove the status line".',
    "setup --statusline --replace": 'Show trickster\'s agents in the status line, only in this copy of the project? It replaces your own status line. Undo: tell Claude "remove the status line".',
    "setup --rtk": 'Add the rtk helper for Claude on this PC, for all your projects? Your project files stay. Undo: tell Claude "remove rtk".',
    "setup --remove-rtk": 'Remove the rtk helper for Claude on this PC, for all your projects? Your project files stay. Undo: tell Claude "add rtk".',
    "setup --shim": 'Add the trickster command in your own terminal on this PC? Projects stay. Undo: tell Claude "remove the terminal command".',
    "setup --remove-shim": 'Remove the trickster command in your own terminal on this PC? Projects stay. Undo: tell Claude "add the terminal command".',
    "first-push": "Upload this project's main version to GitHub for the first time? Your files stay. This has no undo here.",
    "audit --stories": 'Add the proposed tasks to trickster\'s to-do list? Your code stays. Undo: tell Claude "remove those tasks".',
  };
  for (const [words, sentence] of Object.entries(exact)) assert.equal(asked(p.main, `trickster ${words}`), sentence, words);
  refused(p.main, "trickster setup --answers missing.json", /Cannot read missing\.json/);
});

test("ask: ship and merge without the ship question are untouched, also in a night run", { timeout: 120000 }, (t) => {
  const p = repo(t);
  nightOn(p.main);
  const commands = ["trickster ship", "trickster merge 5 --auto", "git add -A && trickster ship", "trickster merge --train"];
  for (const command of commands) silent(p.main, command);
  shipAsk(p.main, { text: "{ not json" });
  for (const command of commands) silent(p.main, command);
  shipAsk(p.main, { rules: ["Bash(trickster ship:*)"] });
  silent(p.main, "trickster ship", { tool: "PowerShell" });
  silent(p.main, "trickster merge 5");
});

test("ask: with the ship question ship and merge ask, run alone, and wait in a night run", { timeout: 120000 }, (t) => {
  const p = repo(t);
  shipAsk(p.main, { file: "settings.local.json" });
  for (const tool of ["Bash", "PowerShell"]) {
    assert.equal(asked(p.main, "trickster ship", { tool }), 'Send this work to GitHub for review? The main version stays. Undo: tell Claude "close the pull request".');
    assert.equal(asked(p.main, "trickster merge 5 --auto", { tool }), 'Add pull request 5 to the project\'s main version? Undo: tell Claude "revert it".');
  }
  assert.equal(asked(p.main, "trickster merge --train"), 'Add every ready pull request to the project\'s main version? Undo: tell Claude "revert it".');
  refused(p.main, "git add -A && trickster ship", /Run it alone: trickster ship/);
  nightOn(p.main);
  refused(p.main, "trickster ship", /Not run: put it in the morning report/);
});

const WAIT = (word) => literal(`Not run: put it in the morning report and go on with other work; do not try again. If the user is here, they type "${word}", then ask again.`);
const CHANGES = ["switch autoMerge on", "switch nightRun 12:00", "work light", "work --away 18:00", "profile strict", "set --reset", "approve unit", "setup --allow", "first-push", "audit --stories"];

test("ask: in a night run or Away a change waits, only the way out still asks", { timeout: 120000 }, (t) => {
  for (const [word, start] of [["night run off", (p) => nightOn(p.main)], ["back", awayOn]]) {
    const p = repo(t, { lanes: [{ name: "unit", command: "node check.js", files: ["test/**"] }] });
    start(p);
    for (const words of CHANGES) for (const tool of ["Bash", "PowerShell"]) refused(p.main, `trickster ${words}`, WAIT(word), { tool });
    for (const words of ["switch nightRun off", "switch nightRun --clear", "work --away off"]) assert.ok(asked(p.main, `trickster ${words}`), words);
    if (word !== "back") refused(p.main, "trickster set work.builders 1", /then ask again\.\s+A setting: the user sends that line alone in chat\./); // a line the chat hook applies (#1417)
    assert.doesNotMatch(judge(p.main, "trickster set work.builderCheck none").err, /A setting:/);
  }
});

/** A sentence a user can read: one line, no hole where a value belongs */
const filled = (text, command) => {
  assert.equal(typeof text, "string", command);
  assert.doesNotMatch(text, /[\r\n]|undefined|\bnull\b|\bNaN\b|\[object|<[^>]*>|""|\(\)| {2}|\bfrom to\b|\bfrom \?|\bto \?|\buntil \?|: \?/, command);
  assert.ok(text.endsWith(".") && text.includes("?"), `${command}: ${text}`);
};

test("rules: every asking verb, switch, work and check profile and writing setup flag has a filled sentence", { timeout: 120000 }, (t) => {
  const { ASK } = require("../../scripts/install/plugin-settings");
  const { SWITCH_ASK } = require("../../scripts/lib/switch-rules");
  const { RULES } = require("../../scripts/install/ship-ask");
  const { SWITCHES } = require("../../scripts/lib/switches");
  const p = repo(t, { lanes: [{ name: "unit", command: "node check.js", files: ["test/**"] }] });
  shipAsk(p.main);
  fs.writeFileSync(path.join(p.main, "a.json"), "{}");
  // `hook switch-chat` and `hook lane-ok` rules have no table row (spec value 5 names verbs of the command line)
  const verbs = new Set([...ASK, ...SWITCH_ASK, ...RULES].map((rule) => / (?:trickster(?:\.cmd)?|\*trickster\*) ([\w-]+)|\((?:trickster(?:\.cmd)?) ([\w-]+)/.exec(rule)).map((found) => found?.[1] || found?.[2]).filter((verb) => verb && verb !== "hook"));
  const sample = { approve: "approve unit", setup: "setup --allow", profile: "profile quick", work: "work turbo", "first-push": "first-push", audit: "audit --stories", switch: "switch autoMerge on", set: "set --reset", unset: "unset work.builderCheckOn", ship: "ship", merge: "merge 5" };
  assert.deepEqual([...verbs].filter((verb) => !sample[verb]), [], "an asking verb without a sample here needs a sentence row too");
  let help = "";
  require("../../scripts/install/setup").main([], { cwd: p.main, out: () => {}, err: (text) => { help += text; } });
  const flags = (help.match(/--[a-z-]+/g) || []).filter((flag) => flag !== "--detect" && flag !== "--replace");
  const flagSample = { "--answers": "--answers a.json", "--ship": "--ship ask" };
  assert.ok(flags.length >= 6, help);
  flags.push("--rtk", "--remove-rtk"); // not in the usage line
  const value = (row) => (row.type === "time" ? "12:00" : row.type === "number" ? row.min : row.default === "on" ? "off" : "on");
  const WM = require("../../scripts/lib/workflow-mode");
  const { NAMES } = require("../../scripts/lib/config-profiles");
  const all = [...[...verbs].map((verb) => sample[verb]), ...SWITCHES.map((row) => `switch ${row.name} ${value(row)}`), ...WM.PROFILES.map((name) => `work ${name}`),
    ...NAMES.map((name) => `profile ${name}`), ...flags.map((flag) => `setup ${flagSample[flag] || flag}`)];
  for (const words of all) filled(asked(p.main, `trickster ${words}`), words);
});

test("ask: in real processes the answer reaches the caller, fact-guard's refusal wins and the rtk step stays quiet", { timeout: 120000 }, (t) => {
  const p = withCopy(repo(t));
  const event = (command, more = {}) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command, description: "x", timeout: 9 }, ...more });
  const run = fire(p.main, ["fact-guard", "shell-gates"], event("trickster switch autoMerge on"));
  assert.equal(run.status, 0, run.stderr);
  assert.ok(run.stdout, "no answer reached the caller");
  const said = JSON.parse(run.stdout).hookSpecificOutput;
  assert.equal(said.permissionDecision, "ask");
  assert.deepEqual(said.updatedInput, { command: "trickster switch autoMerge on", description: AUTO_ON, timeout: 9 });
  const agent = fire(p.main, ["fact-guard", "shell-gates"], event("trickster switch autoMerge on", { agent_id: "a1", agent_type: "builder" }));
  assert.equal(agent.status, 2, agent.stdout);
  assert.doesNotMatch(agent.stdout, /permissionDecision/);
  // a second rewriting hook: with the project's ask rules the rtk step leaves a change as typed
  const { ASK } = require("../../scripts/install/plugin-settings");
  shipAsk(p.main, { rules: [...ASK, ...require("../../scripts/install/ship-ask").RULES] });
  const rtk = spawnSync(process.execPath, [path.join(ROOT, "scripts", "install", "rtk-step.js"), process.execPath], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    input: JSON.stringify(event("trickster switch autoMerge on", { cwd: p.main })), env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  assert.equal(rtk.status, 0, rtk.stderr);
  assert.equal(rtk.stdout, "");
});
