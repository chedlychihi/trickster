// #1256 Part B, journey calls (Spec values 5, 6): whose call it is, when it may start, and places per story.
// The `waits for` test needs `can-start` ("Refuse early", #1208), which is not on main yet: it also fails for that reason
// until it is. Choices of the helper: test/helpers/next-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world } = require("../helpers/next-step");

const T = { timeout: 240000 };
/** story #1 built `min` minutes ago; its last agent was started by session s1 */
function built(p, min = 0) {
  p.work("two");
  p.idle();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }, min);
}
const CALL = /"A change" \(#1\).*Start trickster:card-reviewer/;

// #1328 (docs/specs/auto-look.md value 8): the standing yes needs a check of the merging head, so the call names it again
test("with autoLook on the ux-reviewer is named again once a commit moved the head past its approval", { timeout: 120000 }, (t) => {
  const { designScreen } = require("../helpers/design-screen");
  const { seedState, entry } = require("../helpers/switch");
  const p = designScreen(t);
  p.verdict("ux-reviewer", "APPROVED");
  p.commit("notes é.txt", "a note\n");
  const store = require("../../scripts/story/store").openStore(p.main);
  const needed = () => require("../../scripts/story/steps-review").reviewersFor(store, store.read().items[0], { id: 1, route: "normal" },
    require("../../scripts/story/facts").readFacts(store.factsFile).facts.filter((one) => String(one.story) === "1"), p.head()).needed;
  assert.ok(!needed().includes("ux-reviewer"), "off: the approval stands while no screen file changes");
  seedState(require("../../scripts/lib/main-checkout").trustDir(p.main), { autoLook: entry("on") });
  assert.ok(needed().includes("ux-reviewer"), needed().join(", "));
});

test("only the story's own session sees a new call; after quietMinutes every session does", T, (t) => {
  const p = world(t, { ci: "local" });
  built(p);
  assert.match(p.next("s1"), CALL);
  assert.doesNotMatch(p.next("s2"), CALL);
  p.work("three");
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }, 30);
  assert.match(p.next("s2"), CALL);
});

test("the agent-started fact keeps the session that started it", T, (t) => {
  const p = world(t);
  assert.equal(p.agent("builder", { session: "s7" }).start().status, 0);
  assert.equal(p.factsOf("agent-started")[0].data.session, "s7");
});

test("a call shown to a session is shown again at its next session start", T, (t) => {
  const p = world(t, { ci: "local" });
  built(p);
  assert.match(p.next("s1"), CALL);
  assert.match(p.welcome("s1"), CALL);
});

test("a second reviewer start is refused only while the first works; after its result it starts, the call is not shown again", T, (t) => {
  const p = world(t, { ci: "local" });
  built(p);
  const dead = p.agent("card-reviewer");
  assert.equal(dead.start().status, 0);
  assert.equal(p.agent("card-reviewer").start().status, 2, "the first still works");
  dead.stop("I ran out of time");
  p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  assert.doesNotMatch(p.next(), /Start trickster:card-reviewer/);
  assert.equal(p.agent("card-reviewer").start().status, 0, "after its result at this head");
});

test("a resumed reviewer is not a second start", T, (t) => {
  const p = world(t, { ci: "local" });
  built(p);
  p.review("card-reviewer", { verdict: "CHANGES", sha: p.head() });
  const resumed = p.hook({ hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", resume: "card-reviewer-1", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  assert.equal(resumed.status, 0, resumed.stderr); // the same agent going on, at the head it already answered
});

for (const role of ["pr-shipper", "ci-fixer"]) {
  test(`${role} has a place per story: two stories each have one, one story never two`, T, (t) => {
    const p = world(t);
    p.add("Second", "--branch", "feature/y");
    assert.equal(p.agent(role, { id: 1 }).start().status, 0);
    const second = p.agent(role, { id: 2 }).start();
    assert.equal(second.status, 0, second.stderr);
    assert.equal(p.agent(role, { id: 1 }).start().status, 2);
  });
}

test("a GitHub answer older than quietMinutes reads `runs not read`, and next starts no gh", T, (t) => {
  const p = world(t);
  p.work("two"); p.push();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }, 60);
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" }, 59);
  p.fact(1, "pr", { pr: 1, branch: "feature/x" }, 59, "ship");
  const before = p.calls().length;
  assert.match(p.next(), /runs not read/);
  assert.equal(p.calls().length, before, "no gh call");
});

test("a builder call with no free place says what it waits for (needs can-start, #1208)", T, (t) => {
  const p = world(t, { profile: { builders: 1 } });
  p.add("Other", "--branch", "feature/y");
  assert.equal(p.agent("builder", { id: 2 }).start().status, 0);
  p.fact(1, "spec-agreed", { branch: "feature/x", commit: p.head(), spec: "docs/specs/a.md", values: "00000000" }, 30);
  assert.match(p.next(), /"A change" \(#1\).*waits for/);
});

test("session start runs no start check: a builder's call is left to next, and one line says so", T, (t) => {
  const p = world(t, { ci: "local" });
  const card = require("node:path").join(p.dir, "card.md");
  require("node:fs").writeFileSync(card, require("../helpers/card").smallCard({ files: ["A/input.txt"] }));
  p.story("card", "save", "1", card);
  const said = p.welcome("s1");
  assert.doesNotMatch(said, /Start trickster:builder|waits for/);
  assert.match(said, /1 stories not fully checked at session start: trickster next/);
  assert.match(p.next("s1"), /"A change" \(#1\).*builder/);
});

test("a risky story's call names every reviewer of the route, until each has started", T, (t) => {
  const p = world(t, { ci: "local" });
  const card = require("node:path").join(p.dir, "card.md");
  require("node:fs").writeFileSync(card, require("../helpers/card").smallCard({ files: ["A/input.txt"], risk: require("../helpers/card").RISK }));
  const saved = p.story("card", "save", "1", card, "--route", "risky");
  assert.equal(saved.status, 0, p.say(saved));
  built(p);
  const all = p.next("s1");
  for (const role of ["card-reviewer", "security-reviewer", "Lens: windows-process", "Lens: performance"]) assert.match(all, new RegExp(role));
  assert.equal(p.agent("card-reviewer").start().status, 0);
  const rest = p.next("s1");
  assert.match(rest, /Start trickster:security-reviewer/);
  assert.match(rest, /Lens: performance/);
});

test("a lens is judged by its own verdict: a finished one is not called again, a dead one is", T, (t) => {
  const p = world(t, { ci: "local" });
  const card = require("node:path").join(p.dir, "card.md");
  require("node:fs").writeFileSync(card, require("../helpers/card").smallCard({ files: ["A/input.txt"], risk: require("../helpers/card").RISK }));
  p.story("card", "save", "1", card, "--route", "risky");
  built(p);
  const lens = (name) => p.fact(1, "agent-started", { role: "card-reviewer", lens: name, head: p.head(), session: "s1" });
  const verdict = (role) => p.fact(1, "verdict", { role, verdict: "APPROVED", sha: p.head() });
  lens("windows-process"); verdict("card-reviewer/windows-process");
  lens("performance");
  const first = p.next("s1");
  assert.doesNotMatch(first, /Lens: windows-process/, "finished, with no plain verdict");
  verdict("card-reviewer");
  assert.match(p.next("s1"), /Lens: performance/, "dead: the plain verdict is not its result");
});
