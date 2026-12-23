// #1151 part B (docs/specs/board-keeps-itself.md values 4 to 7, journey lows): a find in a file the story changes is a
// finding of the one last batch, after that batch it is a low too; a find elsewhere (`--low`, `--risk`) is its own numbered fact, answered once: idea or drop.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { reviewed } = require("../helpers/lows");
const { command } = require("../helpers/verdict-command");

const long = (n) => { const start = `src/f${n}.js: finding ${n} `; return start + "é".repeat(200 - start.length); };
const items = (p) => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items;

test("ten long lows and a risk are each recorded whole and numbered, and a second verdict adds only the missing one", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const ten = Array.from({ length: 10 }, (_, at) => long(at));
  const risk = "src/risk.js: the answer file can be lost";
  const done = p.say(ten, [risk]);
  assert.equal(done.status, 0, p.out(done));
  assert.equal(p.lows().length, 11, JSON.stringify(p.lows()));
  for (const [at, one] of ten.entries()) assert.ok(p.lows().some((low) => low.file === `src/f${at}.js` && one.endsWith(low.text) && low.text.includes("é".repeat(150)) && !low.risk && low.sha === p.head()), `low ${at} is whole`);
  assert.deepEqual(p.lows().filter((low) => low.risk).map((low) => low.file), ["src/risk.js"]);
  for (let n = 1; n <= 11; n += 1) assert.match(done.stdout, new RegExp(`story low 1\\.${n}\\b`));
  const again = p.say([...ten.slice(1), "src/new.js: a new one"], [risk]); // the verdict itself is a duplicate
  assert.equal(again.status, 0, p.out(again));
  assert.equal(p.lows().length, 12);
  assert.match(again.stdout, /story low 1\.12\b/);
});

test("a low in a file the story changes is refused with either verdict: it is a finding of the last batch", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  p.fix(); // changes A/input.txt on the branch
  for (const verdict of ["APPROVED", "CHANGES"]) for (const flag of ["--low", "--risk"]) {
    const refused = command(p, "card-reviewer", "card-1", [verdict, "--sha", p.head(), "--low", "src/other.js: elsewhere", flag, "A/input.txt: rounds wrong"]);
    assert.notEqual(refused.status, 0, `${verdict} ${flag}: ${p.out(refused)}`);
    assert.match(p.out(refused), /A\/input\.txt[\s\S]*CHANGES/, "it names the file and says what to do");
  }
  assert.equal(p.verdicts().length, 0);
  assert.deepEqual(p.lows(), [], "nothing of a refused verdict is kept");
  assert.equal(p.say(["src/other.js: elsewhere"]).status, 0);
  assert.equal(p.lows().length, 1);
});

test("one last batch: after a CHANGES at an earlier commit an own-file low is recorded, an own-file risk is still refused", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  p.fix(); // changes A/input.txt on the branch
  const own = "A/input.txt: rounds wrong";
  assert.equal(command(p, "card-reviewer", "card-1", ["CHANGES", "--sha", p.head()]).status, 0);
  assert.equal(p.start("security-reviewer").status, 0);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:security-reviewer", agent_id: "sec-1" }).status, 0);
  const beside = command(p, "security-reviewer", "sec-1", ["APPROVED", "--sha", p.head(), "--low", own]);
  assert.notEqual(beside.status, 0, "the same commit: its find belongs in the batch that is still open");
  p.fix();
  const risk = p.say([], [own]);
  assert.notEqual(risk.status, 0, "a risk asks for changes again");
  assert.match(p.out(risk), /A\/input\.txt[\s\S]*CHANGES/);
  assert.deepEqual(p.lows(), []);
  const late = p.say([own]);
  assert.equal(late.status, 0, p.out(late));
  assert.deepEqual(p.lows().map((low) => [low.file, Boolean(low.risk)]), [["A/input.txt", false]]);
  assert.match(late.stdout, /story low 1\.1\b/, "it is answered before the merge");
});

test("the changed files are read at the verdict's sha, and a git that failed is not 'no changes'", { timeout: 60000 }, () => {
  const { changedOn } = require("../../scripts/story/overlap");
  assert.equal(typeof changedOn, "function");
  const store = { root: ROOT, config: { branches: { base: "main" } } }, sha = "b".repeat(40), asked = [];
  const git = (status, stdout) => (args) => { asked.push(args.at(-1)); return { status, stdout }; };
  assert.deepEqual(changedOn(store, sha, git(0, "A/input.txt\n")), ["A/input.txt"]);
  assert.ok(asked[0].endsWith(`...${sha}`), asked[0]);
  assert.deepEqual(changedOn(store, sha, git(0, "")), [], "nothing changed");
  assert.deepEqual(changedOn(store, sha, git(128, "")), null, "not read");
  const { ownFiles } = require("../../scripts/story/verdict-lows");
  assert.match(ownFiles(store, 1, { lows: ["A/input.txt: x"], risks: [], sha }).note, /^changed files not read/);
});

test("the guard hook refuses story low from a subagent's call and lets the main conversation's through", { timeout: 60000 }, (t) => {
  const p = reviewed(t);
  const call = (command, agent = {}) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true,
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...agent }) });
  for (const words of ["story low 1.1 idea", 'story low 1.1 "drop not worth it"']) {
    const refused = call(`trickster ${words}`, { agent_id: "card-1", agent_type: "trickster:card-reviewer" });
    assert.equal(refused.status, 2, `${words}: ${refused.stdout}${refused.stderr}`);
    assert.match(refused.stderr, /main conversation/);
    assert.equal(call(`trickster ${words}`).status, 0, words);
  }
});

test("each low takes one answer: an idea or a drop with a reason; a second, a dropped risk, another word and a subagent are refused", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.say(["src/a.js: one", "src/b.js: two"], ["src/c.js: loses data"]).status, 0);
  const known = items(p).map((item) => item.id);
  const made = () => items(p).filter((item) => !known.includes(item.id));
  for (const [answer, env] of [["drop"], ["story"], ["later"], ["drop not worth it", { TRICKSTER_AGENT: "builder" }]]) {
    const refused = p.low("1.1", answer, env);
    assert.notEqual(refused.status, 0, `${answer}: ${p.out(refused)}`);
  }
  assert.notEqual(p.low("1.3", "drop not worth it").status, 0, "a risk is never dropped");
  assert.equal(p.answers().length, 0);
  assert.equal(p.low("1.1", "drop not worth it").status, 0);
  assert.deepEqual(made(), []);
  assert.notEqual(p.low("1.1", "idea").status, 0, "one answer only");
  assert.equal(p.low("1.2", "idea").status, 0);
  assert.match(p.low("1.3", "idea").stdout, /tell the user/);
  assert.deepEqual(made().map((item) => [item.inbox, item.from]), [[true, 1], [true, 1]], "ideas, never stories");
  assert.ok(JSON.stringify(made()[0]).includes("src/b.js: two"));
  assert.match(made()[1].title, /risk/i);
  assert.equal(p.answers().length, 3);
  assert.equal(p.say(["src/a.js: one"]).status, 0);
  assert.equal(p.lows().length, 3, "an answered low is not asked again");
});

test("after an agent's unrelated shell call the main conversation's story low passes; an agent's own is still refused", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.say(["src/a.js: one", "src/b.js: two"]).status, 0);
  const call = (command, agent = {}) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true,
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...agent }) });
  const builder = { agent_id: "b-1", agent_type: "trickster:builder" };
  for (const [id, answer, typed] of [["1.1", "idea", "idea"], ["1.2", "drop not worth it", '"drop not worth it"']]) {
    assert.equal(call("git status", builder).status, 0);
    assert.equal(call(`trickster story low ${id} ${typed}`).status, 0);
    const done = p.low(id, answer);
    assert.equal(done.status, 0, p.out(done));
  }
  const { logCall, storyText } = require("../../scripts/story/call-log");
  assert.equal(p.say(["src/c.js: three"]).status, 0);
  logCall(p.state, { agent: "builder", cmd: storyText("node -e x # trickster story low 1.3 idea", undefined, { agent: true }) });
  const refused = p.low("1.3", "idea");
  assert.notEqual(refused.status, 0, p.out(refused));
  assert.match(refused.stderr, /main conversation/);
});
