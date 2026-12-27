// docs/specs/story-three-things.md, value 2, journey merge-waits (#1192): the merge waits for the checklist.
// Fixtures: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR) and test/helpers/spec-ready.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train, say } = require("../helpers/merge-train");
const { templateSet, gitIn, ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { readySpec, critic } = require("../helpers/spec-ready");
const { TABLE } = require("../helpers/parts-board");
const { cli } = require("../helpers/switch");
const { openStore } = require("../../scripts/story/store");

const tpls = templateSet(); // the git fixture built once per file
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const ok = (p, ...args) => { const done = p.run("story", args); assert.equal(done.status, 0, `story ${args.join(" ")}: ${say(done)}`); return done.stdout; };
/** story `id` gets a Done-when line and one open task line */
const withLine = (p, id, text) => { ok(p, "set", String(id), "--done-when", "it works"); ok(p, "step", "add", String(id), "task", text, "--serves", "1"); };
const item = (p, id) => openStore(p.main).read().items.find((one) => one.id === id);
const commands = (id, n) => [new RegExp(`story tick ${id}\\.${n}\\b`), new RegExp(`story step move ${id}\\.${n} --to`), new RegExp(`story step drop ${id}\\.${n} --why`)];
function refused(p, id, run) {
  assert.equal(p.states()[id], "OPEN", `PR ${id} must wait for its open line: ${say(run)}`);
  for (const command of commands(id, 1)) assert.match(say(run), command);
}
const merges = (p, id, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[id], "MERGED", say(run)); };

test("journey merge-waits: an open line stops a single merge, the train and auto-merge at night with the three commands, and after each command it merges", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}, {}], { template: tpls });
  for (const id of [1, 2, 3]) withLine(p, id, `Build the part ${id} é`);
  ok(p, "track", "add", "Shop", "--direction", "go é");
  ok(p, "set", "2", "--track", "shop");
  const single = p.run("merge", ["1"]);
  refused(p, 1, single);
  assert.equal(single.status, 1, say(single));
  const own = { ...p.env, TRICKSTER_AGENT: "" };
  const later = new Date(Date.now() + 2 * 36e5);
  for (const args of [["autoMerge", "on"], ["nightRun", `${String(later.getHours()).padStart(2, "0")}:${String(later.getMinutes()).padStart(2, "0")}`]]) {
    const set = cli(["switch", ...args], p.wt, own);
    assert.equal(set.status, 0, say(set));
  }
  const auto = () => { p.asked("2 --auto"); return p.run("merge", ["2", "--auto"]); };
  refused(p, 2, auto());
  const trained = p.train();
  for (const id of [1, 2, 3]) refused(p, id, trained);

  ok(p, "tick", "1.1", p.heads[0]);
  merges(p, 1, p.run("merge", ["1"]));
  ok(p, "step", "move", "2.1", "--to", "track");
  assert.match(ok(p, "track", "list"), /Build the part 2 é/, "the line waits in the track's still to do");
  merges(p, 2, auto());
  ok(p, "step", "drop", "3.1", "--why", "not wanted é");
  merges(p, 3, p.train());
});

test("journey merge-waits: a tick needs a commit of the story's branch, a line reworded at a new yes is open again and a removed one ends as spec changed", { timeout: 300000 }, (t) => {
  const p = storyProject(t, { template: tpls, branches: { base: "main" } });
  p.ok("add", "Cart totals é", "--kind", "feature", "--branch", "feature/x");
  p.ok("set", "1", "--done-when", "the total is right");
  const rows = [["A", "Reopen"], ["B", "Children made"], ["C", "Parent stage"]];
  const parts = { Parts: TABLE(rows), Touches: "- `src/cart.js`\n\n**Gone or changed**: none: this sample only changes the cart" };
  const draft = readySpec(p, 1, { branch: "feature/x", critique: false, parts });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  readySpec(p, 1, { branch: "feature/x", at: draft.sha.slice(0, 9), owner: null, parts });
  p.ok("spec-ready", "1", "--agreed");
  const step = (letter) => p.item(1).steps.find((one) => String(one.text).startsWith(`Part ${letter}:`));
  assert.equal(p.item(1).steps.length, 3, "one line per part");

  p.git("commit", "-q", "--allow-empty", "-m", "on main only é");
  const foreign = p.git("rev-parse", "HEAD").trim();
  for (const args of [["tick", "1", String(step("A").id)], ["tick", `1.${step("A").id}`], ["tick", `1.${step("A").id}`, foreign]]) {
    const done = p.run(...args);
    assert.equal(done.status, 1, `story ${args.join(" ")} must be refused: ${done.stdout}${done.stderr}`);
    assert.equal(step("A").done, false, args.join(" "));
  }
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  // #1427: a part is ticked once approved and shipped; builts naming no part share one approval at the head
  const { appendFact } = require("../../scripts/story/facts"), state = (name) => path.join(p.main, ".trickster", name);
  appendFact(state("facts.jsonl"), { story: "1", kind: "built", by: "hook", data: { branch: "feature/x", commit: head } }, Date.now()); // after the part steps opened
  appendFact(state("facts.jsonl"), { story: "1", kind: "approved", by: "hook", data: { sha: head } }, Date.now());
  fs.appendFileSync(state("runs.jsonl"), `${JSON.stringify({ kind: "ship", story: "1", branch: "feature/x", sha: head, status: "green", lanes: [], seconds: 1, at: new Date(Date.now() + 1000).toISOString() })}\n`); // later than the built, never the same millisecond
  for (const letter of ["A", "B", "C"]) p.ok("tick", `1.${step(letter).id}`, head);
  const removed = step("C").id;

  const file = path.join(p.wt, "docs", "specs", "ready-1.md");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^\| C \|.*\r?\n/m, "").replace("| B | Children made |", "| B | Children renamed |"));
  gitIn(p.wt, "commit", "-qam", "row B reworded, row C out");
  p.ok("spec-ready", "1", "--agreed");
  assert.equal(step("A").done, true, "an unchanged line keeps its tick");
  assert.deepEqual([step("B").text, step("B").done], ["Part B: Children renamed", false], "a reworded line is open again");
  assert.match(JSON.stringify(p.item(1).steps.find((one) => one.id === removed)), /spec changed/);
});

test("journey merge-waits: after a merge by hand on GitHub the open lines stand under Needs you and a taken-in wish is open again", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  withLine(p, 1, "Build the cart é");
  ok(p, "add", "A wish é", "--kind", "chore");
  ok(p, "put", "2", "into", "1");
  const byHand = require("node:child_process").spawnSync(process.execPath, [path.join(ROOT, "test", "helpers", "fake-gh.js"), "pr", "merge", "1", "--merge"], { cwd: p.wt, env: p.env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(byHand.status, 0, byHand.stderr);
  p.git("fetch", "-q", "origin");
  ok(p, "watch", "--once");
  assert.notEqual(item(p, 2).stage, "done", "the wish from #2 was not built: it is open again");
  assert.match(`${ok(p, "list")}\n${ok(p, "status", "--no-file")}`, /Needs you[\s\S]*Build the cart é/);
  assert.equal((item(p, 1).log || []).some((entry) => /Step home/.test(entry.text)), false, "no \"Step home\" question");
});

test("journey merge-waits: a question or a report among the steps does not stop the merge, only the open line does", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  ok(p, "set", "1", "--done-when", "it works");
  ok(p, "step", "add", "1", "question", "Which colour é?");
  // a report step as an older version left one: `step add` refuses it today
  const added = openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === 1
    ? { ...one, nextStep: 3, steps: [...one.steps, { id: 2, type: "task", text: "builder: built the cart", done: false, at: new Date().toISOString(), serves: 1 }] } : one)) } }));
  assert.equal(added.error, undefined, added.error);
  ok(p, "step", "add", "1", "task", "Build the cart é", "--serves", "1");
  const stopped = p.run("merge", ["1"]);
  assert.equal(p.states()[1], "OPEN", say(stopped));
  assert.match(say(stopped), /story tick 1\.3\b/);
  assert.doesNotMatch(say(stopped), /story (tick|step drop) 1\.[12]\b/, "the question and the report are no lines");
  ok(p, "tick", "1.3", p.heads[0]);
  merges(p, 1, p.run("merge", ["1"]));
});

test("journey merge-waits: a PR of only specs ends nothing, so open lines do not hold it, alone or in the train", { timeout: 300000 }, (t) => {
  const p = train(t, [1, 2, 3].map((n) => ({ files: { [`docs/specs/part-${n}.md`]: `# Part ${n}\n` } })), { template: tpls });
  for (const id of [1, 2, 3]) withLine(p, id, `Build the part ${id} é`);
  merges(p, 1, p.run("merge", ["1"]));
  const trained = p.train();
  for (const id of [2, 3]) merges(p, id, trained);
  assert.equal(item(p, 1).steps.filter((step) => !step.done).length, 1, "the line stays open");
});
