// #1318 (spec night-start), journey unattended-prep: an accepted night phrase and `work --away` print the
// preparation line; `story orchestrate --ready` writes nothing. Real hooks and CLI in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { cli, entry, ghEnv } = require("../helpers/switch");

const T = { timeout: 120000 };
const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");
const PREP = /story orchestrate --ready/;
// docs/features/reviews-and-building.md, "The preparation line" (#1406); #1492: deep rounds, and unfinished ones wait
const BEFORE = /Before the night phrase: [^.]*rounds[^.]*every planned story[^.]*specs and critiques[^.]*ONE answer session\./i;
const KEPT = /never for [^.]*(unfinished rounds|rounds (that )?(are |were )?not finished)[^.]*and never for loosening a safety check\./i;
const LINE = "After the phrase: 1. run `trickster story orchestrate --ready` and show it. 2. ask only what is still open, in one plain message (never the question tool), each with a recommendation; the night's four questions join that message. 3. start what is ready at once, and the spec and critic of the \"spec first\" rows. 4. start a 10-minute timer; when the answer session ends, the recommended answers are taken (in a night run screens too),";

/** One prompt through both hooks in their hooks.json order → [the switch hook's context, the guidance hook's context] */
function say(p, prompt, extra = {}) {
  const first = p.say(prompt, extra).context;
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_LOAD_FACTOR: "3" };
  delete env.TRICKSTER_AGENT;
  const run = spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", cwd: p.wt, session_id: "s1", prompt, ...extra }), encoding: "utf8", windowsHide: true, timeout: 120000, env });
  assert.equal(run.status, 0, run.stderr);
  return [first, run.stdout.trim() ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || "" : ""];
}

test("unattended-prep: an accepted night phrase brings the switch line, then the preparation line", T, (t) => {
  const p = chatProject(t);
  const [switched, prep] = say(p, "night run until 07:00");
  assert.match(switched, /night run: until 07:00/);
  assert.match(prep, PREP);
  assert.ok(prep.includes(LINE), prep);
  assert.match(prep, BEFORE);
  assert.match(prep, KEPT);
  assert.ok(prep.includes("5. a list already shown in this conversation: only take the new end time."), prep);
  assert.match(prep, /10[- ]minute/);
  assert.match(prep, /one plain message[^.]*never the question tool/);
  assert.match(prep, /trickster rule skill:orchestrate\/preparation/);
  assert.match(prep, /four questions/);
});

test("unattended-prep: --ready shows the rows and the counts and writes nothing", T, (t) => {
  const p = chatProject(t);
  const env = { ...ghEnv(p.dir), TRICKSTER_AGENT: "" };
  const story = (...args) => { const done = cli(["story", ...args], p.wt, env); assert.equal(done.status, 0, done.stderr); return done.stdout; };
  story("add", "Cart é", "--kind", "docs");
  story("line", "after", "1");
  const saved = () => ["stories.json", "facts.jsonl"].map((name) => { const file = path.join(p.main, ".trickster", name); return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""; });
  const before = saved();
  const lines = story("orchestrate", "--ready").trimEnd().split("\n");
  assert.ok(lines.some((line) => /#1(?!\d).*\bready, no spec needed/.test(line)), lines.join("\n"));
  assert.match(lines.at(-1), /\b1\b/, "the counts");
  assert.deepEqual(saved(), before, "nothing written");
});

test("unattended-prep: no preparation line for a subagent's prompt, a refused phrase or night run off", T, (t) => {
  const p = chatProject(t);
  assert.doesNotMatch(say(p, "night run until 07:00, cap 150")[1], PREP, "refused, switch off");
  p.seed({ nightRun: entry("07:00") });
  assert.doesNotMatch(say(p, "night run until 07:00, cap 150")[1], PREP, "refused, switch already on");
  assert.match(say(p, "night run until 07:00")[1], PREP, "said again with the switch on");
  assert.doesNotMatch(say(p, "night run until 07:00", { agent_id: "a1" })[1], PREP, "a subagent");
  assert.doesNotMatch(say(p, "night run off")[1], PREP, "off");
});

test("unattended-prep: work --away prints the preparation line, work --away off and open do not", T, (t) => {
  const p = chatProject(t);
  const work = (value) => { const done = cli(["work", "--away", value], p.wt, { TRICKSTER_AGENT: "" }); assert.equal(done.status, 0, done.stderr); return done.stdout; };
  assert.match(work("1"), PREP);
  assert.doesNotMatch(work("off"), PREP);
  assert.doesNotMatch(work("open"), PREP, "brb: no new plan");
});
