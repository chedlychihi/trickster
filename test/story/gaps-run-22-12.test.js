// #1172 values 9 and 14 (docs/specs/workflow-gaps-run-22-12.md, Test plan): `trickster verdict … --as <role>` picks the logged line
// of that role; a builder, codex or test-writer start on an open round-cap question is refused and `next` says so first.
// Value 8: what the hook logs of a call, and the refusal of one it cannot recognise.
// Real hooks and CLI; the fixtures are test/helpers/review-gate.js, guardrails.js and story-facts-setup.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gating } = require("../helpers/review-gate");
const { logCall } = require("../helpers/verdict-command");
const { setup, guard, loggedCmd } = require("../helpers/story-facts-setup");
const { callerAgent, storyText, matches } = require("../../scripts/story/call-log");

const say = (run) => `${run.stdout}\n${run.stderr}`;

/** a reviewer started through the hooks: the job card start, then the agent's own start event */
function begin(p, role, agentId) {
  assert.equal(p.start(role).status, 0, `start ${role}`);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: `trickster:${role}`, agent_id: agentId }).status, 0);
}
const args = (p, as) => ["APPROVED", "--as", as, "--sha", p.head()];
const run = (p, as) => p.run("verdict", args(p, as), { cwd: p.main, env: p.env });

test("two reviewers typing the same APPROVED at one sha with --as each record under their own role", { timeout: 120000 }, (t) => {
  const p = gating(t);
  begin(p, "card-reviewer", "card-1");
  begin(p, "security-reviewer", "sec-1");
  // both calls are logged before either runs, the security-reviewer's last: the card's run must not take it
  logCall(p, "card-reviewer", "card-1", args(p, "card-reviewer"));
  logCall(p, "security-reviewer", "sec-1", args(p, "security-reviewer"));
  for (const as of ["card-reviewer", "security-reviewer"]) { const done = run(p, as); assert.equal(done.status, 0, `${as}: ${say(done)}`); }
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.agentId]).sort(), [["card-reviewer", "card-1"], ["security-reviewer", "sec-1"]]);
});

test("--as of a role with no logged line is refused and records nothing", { timeout: 120000 }, (t) => {
  const p = gating(t);
  begin(p, "card-reviewer", "card-1");
  logCall(p, "card-reviewer", "card-1", args(p, "security-reviewer"));
  const done = run(p, "security-reviewer");
  assert.notEqual(done.status, 0, say(done));
  assert.doesNotMatch(say(done), /unknown or empty flag/, "refused for the role, not for the flag");
  assert.equal(p.verdicts().length, 0);
});

test("--as is refused when the newest line with that text is another caller's", { timeout: 120000 }, (t) => {
  const p = gating(t);
  begin(p, "card-reviewer", "card-1");
  begin(p, "security-reviewer", "sec-1");
  logCall(p, "card-reviewer", "card-1", args(p, "card-reviewer"));
  logCall(p, "security-reviewer", "sec-1", args(p, "card-reviewer"));
  const done = run(p, "card-reviewer");
  assert.notEqual(done.status, 0, say(done));
  assert.equal(p.verdicts().length, 0);
});

test("quoted text is never a call of its own", () => {
  assert.equal(storyText('echo "trickster story log 1 --kind decision --source chat x"'), null);
  assert.equal(storyText("grep 'x; trickster story undo 3' log"), null);
});

/** story #1 with an open round-cap question: three CHANGES heads */
function capped(t) {
  const p = gating(t);
  p.rounds(2);
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.open().length, 1, "the question is open");
  return p;
}

for (const role of ["builder", "test-writer", "codex"]) {
  test(`a ${role} start on a story with an open round-cap question is refused, naming the way out`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    const started = p.start(role);
    assert.equal(started.status, 2, say(started));
    assert.ok(started.stderr.includes("#1 has an open round-cap question: answer it first (trickster next 1)"), started.stderr);
  });
}

test("after the question is answered the builder starts", { timeout: 120000 }, (t) => {
  const p = capped(t);
  assert.equal(p.answer("more").status, 0);
  const started = p.start("builder");
  assert.equal(started.status, 0, say(started));
});

test("trickster next prints the open round-cap question first", { timeout: 120000 }, (t) => {
  const p = capped(t);
  const done = p.run("next", ["1"], { cwd: p.main, env: p.env });
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout.split("\n")[0], /Round cap: .*src\/f3\.js:3 problem 3/, "the whole question, not a cut title line");
});

// Value 8: the hook's logged call. Real fact-guard logs it; the story CLI and call-log.js read who asked.
const LOST = "your own call was not recognised (a variable or a loop?): run each one as a plain command with the literal number";
const BUILDER = { agent_id: "builder-1", agent_type: "trickster:builder" };
/** the main conversation types `command` while a builder runs */
function typed(t, command) {
  const p = setup(t);
  assert.equal(guard(p, command).status, 0);
  assert.equal(guard(p, "npm test", BUILDER).status, 0);
  return p;
}
/** who `story <args>` is read as; null: the main conversation */
const asked = (p, args) => callerAgent(p.state, Date.now(), args);
const idea = (title, why = "w") => ["idea", title, "--why", why];

test("beside a running agent, a redirected and piped call is the main conversation's own", { timeout: 120000 }, (t) => {
  assert.equal(asked(typed(t, 'trickster story idea "Cart total" --why w 2>&1 | tail -6'), idea("Cart total")), null);
});

test("beside a running agent, a separator inside quotes does not cut the call", { timeout: 120000 }, (t) => {
  assert.equal(asked(typed(t, 'trickster story idea "cart; totals | tax" --why "a & b"'), idea("cart; totals | tax", "a & b")), null);
});

test("beside a running agent, a backslash line end joins the call", { timeout: 120000 }, (t) => {
  assert.equal(asked(typed(t, 'trickster story idea "Cart total" \\\n  --why w'), idea("Cart total")), null);
});

test("beside a running agent, the fifth and the twentieth chained call are still logged", { timeout: 120000 }, (t) => {
  const p = typed(t, Array.from({ length: 20 }, (_, at) => `trickster story idea item${at + 1} --why w`).join(" && "));
  for (const at of [5, 20]) assert.equal(asked(p, idea(`item${at}`)), null, `call ${at}`);
});

test("redirects are dropped; a quoted > stays, and an unclosed quote hides no later call", () => {
  const holds = (command, args) => assert.ok(matches(storyText(command), args), `${command} -> ${storyText(command)}`);
  for (const redirect of ["> out.log", "2>err.log", ">> out.log"]) holds(`trickster story idea cart --why w ${redirect}`, idea("cart"));
  holds('trickster story idea cart --why "a > b"', idea("cart", "a > b"));
  holds("echo it's; trickster story answer 1.1 more", ["answer", "1.1", "more"]);
});

const UNSEEN = {
  "a loop with a variable": (p) => guard(p, "for i in 1; do trickster story answer $i.1 more; done"),
  "a script": (p) => guard(p, "bash answer.sh"),
  "a call over 30 s into its chain": (p) => loggedCmd(p, null, 40000, "story answer 1.1 more"),
};
for (const [name, main] of Object.entries(UNSEEN)) {
  test(`beside a running agent, ${name} stays refused and says to run each as a plain command`, { timeout: 120000 }, (t) => {
    const p = setup(t);
    main(p);
    assert.equal(guard(p, "npm test", BUILDER).status, 0);
    const before = p.bytes();
    const done = p.as("", "answer", "1.1", "more");
    assert.equal(done.status, 1, say(done));
    assert.deepEqual(p.bytes(), before, "nothing written");
    assert.ok(done.stderr.includes(LOST), done.stderr);
  });
}

test("an agent's own call stays refused", { timeout: 120000 }, (t) => {
  const p = setup(t);
  assert.equal(guard(p, "trickster story add Tax --step pay", BUILDER).status, 0);
  const before = p.bytes();
  const done = p.as("", "add", "Tax", "--step", "pay");
  assert.equal(done.status, 1, say(done));
  assert.match(done.stderr, /Agents add ideas, not steps/);
  assert.deepEqual(p.bytes(), before, "nothing written");
});

// value 8, fix round: quote state never crosses text the shell does not run as words (comments, here-documents, escapes)
const MERGE = "trickster merge 603 --auto";
const SHELL_TEXT = [
  ["Bash", "a comment with an apostrophe", `cd x # don't stop\n${MERGE}\necho 'done'`],
  ["Bash", "a comment ending in a backslash", `# don't \\\n${MERGE} # it's last`],
  ["Bash", "a here-document body with an apostrophe", `cat <<EOF\nit's text\nEOF\n${MERGE}\necho 'done'`],
  ["Bash", "a quoted, tab-stripped here-document", `cat <<-'END' > f\n\tit's text\n\tEND\n${MERGE}\necho 'done'`],
  ["Bash", "two here-documents on one line", `cat <<A <<B\n'\nA\n"\nB\n${MERGE}\necho 'done' "x"`],
  ["Bash", "a here-document inside a quoted $( )", `git commit -m "$(cat <<'EOF'\nthe 5" line\nEOF\n)"\n${MERGE}\necho "done"`],
  ["Bash", "command substitution in backticks", `x=\`date\`; ${MERGE}`],
  ["PowerShell", "a comment with an apostrophe", `cd x # don't stop\r\n${MERGE}\r\necho 'done'`],
  ["PowerShell", "a block comment", `<# don't\r\nstop #>\r\n${MERGE}\r\necho 'done'`],
  ["PowerShell", "a here-string with an apostrophe", `$b = @'\r\nit's text\r\n'@\r\n${MERGE}\r\necho 'done'`],
  ["PowerShell", "an escaped quote", `echo \`" ; ${MERGE} ; echo "done"`],
  ["PowerShell", "a path ending in a backslash", `cd "C:\\x\\"; ${MERGE}; echo "done"`],
];
for (const [tool, name, command] of SHELL_TEXT) {
  test(`${tool}: ${name} hides no later call`, () => assert.deepEqual(storyText(command, null, tool), ["merge 603 --auto"]));
}

test("a comment or here-document body is never a call", () => {
  for (const tool of ["Bash", "PowerShell"]) assert.equal(storyText(`ls # ; ${MERGE}`, null, tool), null, tool);
  assert.equal(storyText(`cat <<EOF\n${MERGE}\nEOF`, null, "Bash"), null);
});
