// Journey ask (#1317), the fix round: a call that changes several things says each of them, a value that stays says so,
// and the forms that only read or that the shells write differently. The gates are called as a function (helpers/ask.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, minimalConfig } = require("../helpers/project");
const { asked, refused, silent, shipAsk, nightOn } = require("../helpers/ask");

delete process.env.CLAUDE_PROJECT_DIR; // the gate reads the input's cwd
const tpls = templateSet();
test.after(() => { tpls.check(); tpls.dispose(); });
const repo = (t, extra) => tpls.copy(t, extra ? { config: minimalConfig(extra) } : {});

const SAME = (value) => `It is already ${value}, so that does not change.`;

test("parts: a profile call with a name, knobs or a task says every one of them", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const both = asked(p.main, "trickster profile quick --proof local");
  assert.match(both, /Change how strictly work is checked, in this copy of the project, from standard to quick\?/);
  assert.match(both, /Change how tests prove a change on this PC \(proof: local\)\?/);
  const task = asked(p.main, "trickster profile quick --story 5 --ci-parallel off");
  assert.match(task, /checked, for task 5, from standard to quick\?/);
  assert.match(task, /on this PC for task 5 \(parallel runs: off\)\?/);
  assert.match(asked(p.main, "trickster profile --proof local --story 5"), /on this PC for task 5 \(proof: local\)\?/);
  const clear = asked(p.main, "trickster profile --clear");
  assert.ok(clear.includes(SAME("standard")), clear);
  assert.ok(clear.includes("It also drops your own proof and parallel-run choices."), clear);
  const knobs = asked(p.main, "trickster profile --clear --proof");
  assert.match(knobs, /\(proof: the profile's own\)/);
  assert.doesNotMatch(knobs, /how strictly|drops/);
});

test("parts: a value that stays as it is says so, and offers no undo", { timeout: 120000 }, (t) => {
  const p = repo(t);
  assert.equal(asked(p.main, "trickster unset work.builderCheckOn"), `Change work.builderCheckOn, only in this copy of the project? ${SAME("pc")} The team's settings stay.`.replace("work.builderCheckOn,", `${label("builderCheckOn")},`));
  assert.ok(asked(p.main, "trickster work normal").includes(SAME("normal")));
  const strict = asked(p.main, "trickster profile standard");
  assert.ok(strict.includes(SAME("standard")) && !/from standard|Undo/.test(strict), strict);
});
const label = (knob) => require("../../scripts/settings/ready-table").QUESTIONS.find((one) => one.knobs.includes(knob))?.label || `work.${knob}`;

test("parts: set --ready says from and to; a setup call the command refuses gets no sentence", { timeout: 120000 }, (t) => {
  const p = repo(t);
  assert.match(asked(p.main, "trickster set --ready build=opus"), /model that writes the code from \S+ to opus/);
  for (const words of ["setup --ship ask --statusline", "setup --rtk --shim", "setup --statusline --replace --ship free"]) silent(p.main, `trickster ${words}`);
});

test("parts: ship --queue only reads, also in a night run", { timeout: 120000 }, (t) => {
  const p = repo(t);
  shipAsk(p.main);
  assert.match(asked(p.main, "trickster merge --train --max 2"), /^Add up to 2 ready pull requests to/);
  for (const tool of ["Bash", "PowerShell"]) silent(p.main, "trickster ship --queue", { tool });
  nightOn(p.main);
  silent(p.main, "trickster ship --queue");
});

test("parts: a Git Bash path to the answers file is read", { timeout: 120000, skip: process.platform !== "win32" }, (t) => {
  const p = repo(t);
  const file = path.join(p.dir, "my answers.json");
  fs.writeFileSync(file, "{}");
  const posix = file.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (all, drive) => `/${drive.toLowerCase()}`);
  assert.match(asked(p.main, `trickster setup --answers "${posix}"`), /^Set up trickster in this project\?/);
});

test("parts: PowerShell's call operator keeps a lone change asking and stays in the proposed command", { timeout: 120000 }, (t) => {
  const p = repo(t);
  const program = "& 'C:\\a b\\trickster.cmd' work light";
  assert.match(asked(p.main, program, { tool: "PowerShell" }), /^Change the work speed from normal to light\?/);
  refused(p.main, `x; ${program}`, /Run it alone: & 'C:\\a b\\trickster\.cmd' work light\s*$/, { tool: "PowerShell" });
});
