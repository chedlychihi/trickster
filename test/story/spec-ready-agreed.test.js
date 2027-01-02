// Spec ready (docs/features/reviews-and-building.md, story #857), journey ready-on-board, the command and the store's part (values 17 and
// 18): `trickster story spec-ready <id> --agreed|--unattended` writes the Owner line, commits that one file on the story's
// branch and records `spec-agreed`; the store marks such a story `agreed` and takes it out of the Inbox once. Stories: #1 an Inbox Feature on feature/x (checked out in the project's
// worktree), #2 a held Feature on feature/y (its own worktree), #3 a Feature with no branch, #4 a Fix.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inbox, idea, story } = require("../helpers/inbox-work");
const { guard } = require("../helpers/story-facts-setup");
const { readySpec, specText, critic, hash8, VALUES } = require("../helpers/spec-ready");

const PAST = "2026-11-01T09:00:00.000Z";
const OWNER = (word) => new RegExp(`^Owner: ${word}, values ${hash8(VALUES)}, main [0-9a-f]{9}$`, "m");

function board(t) {
  const p = inbox(t, [
    idea(1, { kind: "feature", link: { branch: "feature/x" } }),
    story(2, { kind: "feature", hold: { reason: "waits for the owner é", at: PAST, by: "you" }, link: { branch: "feature/y" } }),
    story(3, { kind: "feature" }),
    story(4, { kind: "fix", link: { branch: "feature/x" } }),
  ]);
  p.other = path.join(p.dir, "wt two");
  p.git("worktree", "add", "-q", "-b", "feature/y", p.other);
  p.read = (id) => p.store().read().items.find((one) => one.id === id);
  p.spec = (id, dir) => path.join(dir, "docs", "specs", `ready-${id}.md`);
  p.agreed = (id, ...more) => p.cli(["spec-ready", String(id), ...more]);
  p.log = (dir) => p.git("-C", dir, "log", "--format=%H %s", "-n", "3").trim().split("\n");
  /** the spec of `id` up to the Owner line: draft, critic's fact, a Critique section without it */
  p.until = (id, branch) => {
    const draft = readySpec(p, id, { branch, critique: false });
    assert.equal(critic(p, draft, { id, findings: 1 }).status, 0);
    return readySpec(p, id, { branch, at: draft.sha.slice(0, 9), owner: null });
  };
  return p;
}
const kinds = (p, kind) => p.facts().split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((one) => one.kind === kind);

test("ready-on-board: --agreed with a step missing writes nothing: no file change, no commit, no fact", { timeout: 300000 }, (t) => {
  const p = board(t);
  readySpec(p, 1, { branch: "feature/x", critique: false });
  const before = p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  const done = p.agreed(1, "--agreed");
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(`${done.stdout}${done.stderr}`, /[^\n]*\(#1\): the spec is not ready: no critique/);
  assert.equal(p.git("-C", p.wt, "rev-parse", "HEAD").trim(), before, "no commit");
  assert.equal(kinds(p, "spec-agreed").length, 0, "no fact");
  assert.doesNotMatch(fs.readFileSync(p.spec(1, p.wt), "utf8"), /^Owner:/m);
});

test("ready-on-board: --agreed on an Inbox Feature commits only the Owner line, records spec-agreed, and takes it out of the Inbox; the stage word stays", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.read(1).stage, "inbox");
  const ready = p.until(1, "feature/x");
  const done = p.agreed(1, "--agreed");
  assert.equal(done.status, 0, done.stderr);
  assert.match(fs.readFileSync(p.spec(1, p.wt), "utf8"), OWNER("agreed \\d\\d-\\d\\d"));
  const [head] = p.log(p.wt);
  assert.notEqual(head.split(" ")[0], ready.sha);
  assert.deepEqual(p.git("-C", p.wt, "diff", "--name-only", `${ready.sha}`, "HEAD").trim().split("\n"), ["docs/specs/ready-1.md"], "that one file");
  assert.equal(p.git("-C", p.wt, "status", "--porcelain", "--", "docs/specs/ready-1.md").trim(), "", "committed, not left dirty");
  const [fact] = kinds(p, "spec-agreed");
  assert.deepEqual([fact.data.branch, fact.data.commit, fact.data.spec, fact.data.values], ["feature/x", head.split(" ")[0], "docs/specs/ready-1.md", hash8(VALUES)]);
  assert.equal(p.item(1).inbox, undefined, "out of the Inbox");
  assert.deepEqual([p.read(1).stage, p.read(1).agreed], ["todo", true]);
  assert.equal(require("../../scripts/story/needs-you").needsSpec(p.read(1)), false, "an agreed story does not count as needing a spec");
  p.store().change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === 1 ? { ...one, inbox: true } : one)) }, item: list.items[0] }));
  assert.equal(p.read(1).inbox, true, "put back in the Inbox, it stays there");
});

test("ready-on-board: a held Feature agreed from another worktree stays on hold with its reason, is marked agreed and is never ready to start", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.until(2, "feature/y");
  const done = p.agreed(2, "--agreed");
  assert.equal(done.status, 0, done.stderr);
  assert.match(fs.readFileSync(p.spec(2, p.other), "utf8"), OWNER("agreed \\d\\d-\\d\\d"), "committed in the worktree that holds feature/y");
  assert.deepEqual([p.read(2).stage, p.read(2).agreed, p.read(2).hold.reason], ["hold", true, "waits for the owner é"]);
});

test("ready-on-board: --unattended writes the recommended-answers line and counts as agreed", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.until(1, "feature/x");
  const none = p.agreed(1, "--unattended"); // #1491: by day too, recommended answers follow the first round
  assert.notEqual(none.status, 0, none.stdout);
  assert.match(`${none.stdout}${none.stderr}`, /no first round/);
  assert.doesNotMatch(fs.readFileSync(p.spec(1, p.wt), "utf8"), /^Owner:/m);
  assert.equal(p.cli(["log", "1", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é"]).status, 0);
  const done = p.agreed(1, "--unattended");
  assert.equal(done.status, 0, done.stderr);
  assert.match(fs.readFileSync(p.spec(1, p.wt), "utf8"), OWNER("recommended answers, unattended \\d\\d-\\d\\d"));
  assert.equal(p.read(1).agreed, true);
});

test("ready-on-board: a story with a work fact, or agreed again after work began, is not marked and nothing moves", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.until(1, "feature/x");
  assert.equal(p.agreed(1, "--agreed").status, 0);
  assert.equal(p.read(1).agreed, true);
  p.record(1, "agent-started", { role: "test-writer" });
  assert.notEqual(p.read(1).agreed, true, "work began: no longer agreed");
  const stage = p.read(1).stage;
  const again = p.agreed(1, "--agreed");
  assert.notEqual(p.read(1).agreed, true);
  assert.equal(p.read(1).stage, stage, `agreed again after work began: nothing moves (${again.stdout}${again.stderr})`);
});

test("ready-on-board: --agreed refuses with nothing written for no branch, no worktree, a dirty spec file and a subagent", { timeout: 300000 }, (t) => {
  const p = board(t);
  p.until(1, "feature/x");
  const none = p.agreed(3, "--agreed");
  assert.notEqual(none.status, 0, "no branch");
  assert.match(`${none.stdout}${none.stderr}`, /[^\n]*\(#3\): .*branch/i);
  p.git("worktree", "remove", "--force", p.other);
  const gone = p.agreed(2, "--agreed");
  assert.notEqual(gone.status, 0, "no worktree holds feature/y");
  assert.match(`${gone.stdout}${gone.stderr}`, /[^\n]*\(#2\): .*worktree/i);
  fs.appendFileSync(p.spec(1, p.wt), "\nA stray edit.\n");
  const dirty = p.agreed(1, "--agreed");
  assert.notEqual(dirty.status, 0, "other uncommitted changes in that file");
  assert.match(`${dirty.stdout}${dirty.stderr}`, /[^\n]*\(#1\): .*(uncommitted|changes)/i);
  fs.writeFileSync(p.spec(1, p.wt), fs.readFileSync(p.spec(1, p.wt), "utf8").replace("\nA stray edit.\n", ""));
  const agent = p.cli(["spec-ready", "1", "--agreed"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(agent.status, 0, "a subagent");
  assert.match(`${agent.stdout}${agent.stderr}`, /main conversation/i);
  const typed = guard(p, "trickster story spec-ready 1 --agreed", { agent_id: "ag-1", agent_type: "builder" });
  assert.equal(typed.status, 2, "fact-guard refuses a subagent's command");
  assert.equal(guard(p, 'trickster story spec-ready 1 --still-right "fine"', { agent_id: "ag-1", agent_type: "builder" }).status, 2, "#894: --still-right is the owner's too");
  assert.equal(kinds(p, "spec-agreed").length, 0, "nothing was recorded by any refusal");
  assert.doesNotMatch(fs.readFileSync(p.spec(1, p.wt), "utf8"), /^Owner:/m);
});

// #1134 (docs/specs/small-fixes-1134.md, Spec values 1 and 2): an agreed spec fills an empty Done when
const TWO = "| Part | One concern | Build items |\n|---|---|---|\n| A | The first é | 1 |\n| B | The second é | 1 |";
const T = { timeout: 120000 };

/** p.until for story #1 with `head` as the spec's head lines and `parts` as its Parts table (default: one row) */
function agreedSpec(p, head, parts) {
  const text = (more) => specText(1, { parts: parts ? { Parts: parts } : {}, ...more }).replace("Not included: a dashboard view", () => `${head}\n\nNot included: a dashboard view`);
  const draft = readySpec(p, 1, { branch: "feature/x", text: text({ critique: false }) });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  readySpec(p, 1, { branch: "feature/x", text: text({ at: draft.sha.slice(0, 9), owner: null }) });
}
const served = (p, id = 1) => (p.item(id).steps || []).map((step) => [step.text, step.serves]);
const BOTH = [["Part A: The first é", 1], ["Part B: The second é", 1]];
/** board(t) with no Done when on any story (the helper's stories carry one) */
function open(t) {
  const p = board(t);
  p.store().change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, doneWhen: [] })) }, item: list.items[0] }));
  return p;
}
const ran = (done) => assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);

test("done-when-from-spec: two parts and a wrapped Goal: the first sentence is Done when, both steps serve it; agreed again, unchanged", T, (t) => {
  const p = open(t);
  agreedSpec(p, "Goal: the 0.1.4 cart keeps\nits items é. A second sentence.", TWO);
  const done = p.agreed(1, "--agreed");
  ran(done);
  const [line] = p.item(1).doneWhen;
  assert.match(line, /^the 0\.1\.4 cart keeps its items é\.?$/);
  assert.ok(done.stdout.includes(`done when: ${line}`), done.stdout);
  assert.deepEqual(served(p), BOTH);
  ran(p.agreed(1, "--agreed"));
  assert.deepEqual([p.item(1).doneWhen, served(p)], [[line], BOTH]);
});

test("done-when-from-spec: a Done when head paragraph wins over Goal and fills a one-part story on --unattended", T, (t) => {
  const p = open(t);
  agreedSpec(p, "Goal: something else.\nDone when: the cart keeps\nits items é\nWho: the owner");
  ran(p.cli(require("../helpers/spec-ready").firstRoundLog()));
  ran(p.agreed(1, "--unattended"));
  assert.deepEqual(p.item(1).doneWhen, ["the cart keeps its items é"]);
});

test("done-when-from-spec (guard): a typed Done when is never changed", T, (t) => {
  const p = open(t);
  ran(p.cli(["set", "1", "--done-when", "typed by hand é"]));
  agreedSpec(p, "Done when: from the spec", TWO);
  ran(p.agreed(1, "--agreed"));
  assert.deepEqual(p.item(1).doneWhen, ["typed by hand é"]);
});

test("about-from-spec: the yes keeps the spec's Feature and Goal as the story's about, the newer spec's after a second yes", T, (t) => {
  const p = open(t);
  agreedSpec(p, "Feature: a cart that\nkeeps its items é.\nGoal: nothing is lost.", TWO);
  ran(p.agreed(1, "--agreed"));
  assert.equal(p.item(1).about, "A cart that keeps its items é. Nothing is lost.");
  const file = p.spec(1, p.wt);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("Goal: nothing is lost.", "Goal: nothing gets lost."));
  p.git("-C", p.wt, "commit", "-qam", "newer goal");
  ran(p.agreed(1, "--agreed"));
  assert.equal(p.item(1).about, "A cart that keeps its items é. Nothing gets lost.");
});

test("about-from-spec (guard): an about set by hand stays after the yes", T, (t) => {
  const p = open(t);
  ran(p.cli(["set", "1", "--about", "typed by hand é"]));
  agreedSpec(p, "Feature: from the spec.\nGoal: kept.", TWO);
  ran(p.agreed(1, "--agreed"));
  assert.equal(p.item(1).about, "typed by hand é");
});

test("done-when-from-spec: a Done when of 121 characters is refused and nothing is written", T, (t) => {
  const p = open(t);
  agreedSpec(p, `Done when: ${"é".repeat(121)}`);
  const before = [p.git("-C", p.wt, "rev-parse", "HEAD"), p.raw()];
  const done = p.agreed(1, "--agreed");
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(`${done.stdout}${done.stderr}`, /120/);
  assert.deepEqual([p.git("-C", p.wt, "rev-parse", "HEAD"), p.raw()], before);
  assert.doesNotMatch(fs.readFileSync(p.spec(1, p.wt), "utf8"), /^Owner:/m);
});

test("done-when-from-spec: a long Goal sentence is cut at a word, 120 characters at most", T, (t) => {
  const p = open(t);
  const goal = Array.from({ length: 30 }, (_, at) => `word${at}é`).join(" ");
  agreedSpec(p, `Goal: ${goal}.`);
  ran(p.agreed(1, "--agreed"));
  const [line = ""] = p.item(1).doneWhen || [];
  assert.ok(line.length <= 120 && line.endsWith("…"), line);
  assert.ok(goal.startsWith(`${line.slice(0, -1).trimEnd()} `), line);
});

test("done-when-from-spec: a long Goal with no space is cut at the limit", T, (t) => {
  const p = open(t);
  agreedSpec(p, `Goal: ${"é".repeat(130)}.`);
  ran(p.agreed(1, "--agreed"));
  assert.deepEqual(p.item(1).doneWhen, [`${"é".repeat(119)}…`]);
});

test("done-when-from-spec (guard): two parts and neither line: today's refusal, nothing written", T, (t) => {
  const p = open(t);
  agreedSpec(p, "Who: the owner", TWO);
  const before = p.raw();
  const done = p.agreed(1, "--agreed");
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(`${done.stdout}${done.stderr}`, /set a Done-when line first/);
  assert.equal(p.raw(), before);
});

test("done-when-from-spec: too many part steps writes neither the derived Done when nor an Owner line", { timeout: 120000 }, (t) => {
  const p = open(t);
  agreedSpec(p, "Goal: the cart keeps its items.", TWO);
  p.store().change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === 1 ? { ...one,
    steps: Array.from({ length: 9 }, (_, at) => ({ id: at + 1, type: "question", text: `Question ${at}`, done: false })), nextStep: 10 } : one)) } }));
  const before = [p.raw(), fs.readFileSync(p.spec(1, p.wt), "utf8"), p.git("-C", p.wt, "rev-parse", "HEAD")];
  const done = p.agreed(1, "--agreed");
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(`${done.stdout}${done.stderr}`, /9 open steps/);
  assert.deepEqual([p.raw(), fs.readFileSync(p.spec(1, p.wt), "utf8"), p.git("-C", p.wt, "rev-parse", "HEAD")], before);
});
