// #1260 part A (docs/specs/pc-stays-usable.md, values 1 and 2, Test plan "Journey end-check-place"): a builder's end check
// runs where the setting says, `builderCheck: new` too, and what is shown is what happens. Real commands, a real git remote
// and a fake gh run by node. The interfaces: test/helpers/pc-usable.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parallel } = require("../helpers/parallel-builds");
const { ROOT, gitIn, templateSet } = require("../helpers/project");
const { NAMES, run, both } = require("../helpers/ci-clock");
const { specText } = require("../helpers/spec-ready");
const { sectionOf } = require("../helpers/probe-spec");
const { keys, commandHash, record } = require("../../scripts/lanes/approval");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const T = { timeout: 180000 };
const LANE = "node --test --test-timeout=60000 test/kept.test.js";
const GITHUB = { ci: "github", requiredChecks: NAMES };
/** a test file that notes its run in the worktree (git-ignored) */
const marks = (name) => `require("node:fs").appendFileSync(".trickster-count-${name}", "run\\n");\nrequire("node:test")("é ${name}", { timeout: 60000 }, () => {});\n`;
const put = (root, files) => {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
};
const commit = (dir, files, subject = "change") => { put(dir, files); gitIn(dir, "add", "-A"); gitIn(dir, "commit", "-qm", subject); };
const headOf = (p) => gitIn(p.wt, "rev-parse", "HEAD").trim();
const ran = (p, name) => fs.existsSync(path.join(p.wt, `.trickster-count-${name}`));
const rows = (p) => (fs.existsSync(path.join(p.state, "runs.jsonl")) ? fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse) : []);
const drafts = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "create");

/** story #1 on feature/x; test/kept.test.js (the approved lane) is on the base; the chosen place is `on` (null: nothing set); a draft-capable fake gh */
function building(t, { builderCheck = "new", ci = "github", on = "github", lane = LANE, testGlob, files = ["B/only.txt"] } = {}) {
  const one = { name: "unit", command: lane, files: ["test/**", "B/**"], ...(testGlob ? { testGlob } : {}) };
  const p = parallel(t, { template: templates, prGate: { ci, requiredChecks: NAMES }, lanes: [one], fallbackLane: "unit", work: { profiles: { normal: { builderCheck, ...(on ? { builderCheckOn: on } : {}) } } } });
  p.story({ files, branch: "feature/x", tree: false });
  commit(p.main, { "test/kept.test.js": marks("kept"), ".gitignore": ".trickster/\n.trickster-count-*\n" }, "the lane's test");
  p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  if (testGlob) put(p.trust, { "approvals.json": JSON.stringify(Object.fromEntries([commandHash(lane), ...keys(lane, [], testGlob)].map((key) => [key, true]))) });
  else record(p.trust, lane);
  p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js"), TRICKSTER_CHECK_GITHUB_TIMES: JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 }),
    TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  put(p.dir, { "github.json.checks": JSON.stringify({ 1: both() }) });
  p.check = (...args) => { const done = p.run("check", ["--no-post", "--story", "1", ...args]); return { status: done.status, out: `${done.stdout}\n${done.stderr}`.replace(/\\/g, "/") }; };
  /** the builder's hand-back with a `built` fact at the head, as the hook judges it */
  p.built = () => {
    const hook = (input) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], {
      input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: p.env });
    assert.equal(hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder", prompt: "Job card on story #1, branch feature/x." } }).status, 0);
    const message = `DONE: built é\nNot run: none\nProcesses left: none\nfact: built branch=feature/x commit=${headOf(p)}`;
    return hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: "b1", tool_input: { message } });
  };
  return p;
}

test("builderCheck new with GitHub checks: one draft PR, no test process here, and built is accepted", T, (t) => {
  const p = building(t);
  commit(p.wt, { "test/added.test.js": marks("added") });
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.equal(drafts(p).length, 1, done.out);
  assert.equal(ran(p, "added") || ran(p, "kept"), false, "no test runs on this PC");
  assert.match(done.out, /end check: on GitHub/);
  const built = p.built();
  assert.equal(built.status, 0, built.stderr);
});

test("a red run, or GitHub not answering, proves no build; exit 3 says how to run it once here", T, (t) => {
  const p = building(t);
  commit(p.wt, { "test/added.test.js": marks("added") });
  put(p.dir, { "github.json.checks": JSON.stringify({ 1: [run(NAMES[0], "fail"), run(NAMES[1])] }) });
  const red = p.check();
  assert.equal(red.status, 1, red.out);
  assert.equal(p.built().status, 2, "a red run is no proof");
  put(p.dir, { "github.json.checks": JSON.stringify({ 1: both("pending") }) });
  const slow = p.check();
  assert.equal(slow.status, 3, slow.out);
  assert.match(slow.out, /run the same command again, or `--here` once/);
  assert.equal(p.built().status, 2, "a stopped row proves nothing");
  const here = p.check("--here");
  assert.equal(here.status, 0, here.out);
  assert.match(here.out, /end check: on this PC/);
  assert.equal(ran(p, "added"), true, "--here runs the added test on this PC");
});

test("the place as chosen, else this PC:  settings, work, the card and the check print the same line", { timeout: 360000 }, async (t) => {
  const cases = [
    ["GitHub chosen", {}, /^end check: on GitHub\b/m],
    ["nothing set", { on: null }, /^end check: on this PC \(not chosen: \/trickster:settings asks\)/m],
    ["no GitHub checks", { ci: "local", on: null }, /^end check: on this PC \(prGate\.ci is not github\)/m],
    ["builderCheck none", { builderCheck: "none" }, /^end check: no tests \(builderCheck none\)/m],
  ];
  for (const [name, options, line] of cases) {
    await t.test(name, { timeout: 180000 }, (t) => {
      const p = building(t, options);
      const found = [["settings", []], ["work", []], ["story", ["card", "rules", "builder"]], ["check", ["--no-post", "--story", "1"]]].map(([command, args]) => {
        const done = p.run(command, args);
        const text = `${done.stdout}\n${done.stderr}`.replace(/\r/g, "");
        return [command, /end check: [^\n]*/.exec(text)?.[0].replace(/[\s.]+$/, "")];
      });
      for (const [command, printed] of found) {
        assert.match(printed || "", line, `${command}: ${printed}`);
        assert.equal(printed, found[0][1], `${command} prints another line than settings`);
      }
    });
  }
});

for (const amount of ["touched", "all"]) {
  test(`builderCheck ${amount}, GitHub chosen: the end check goes to GitHub and no lane runs here`, T, (t) => {
    const p = building(t, { builderCheck: amount });
    commit(p.wt, { "B/only.txt": "story work é\n" });
    const done = p.check(...(amount === "all" ? ["--all"] : []));
    assert.equal(done.status, 0, done.out);
    assert.equal(drafts(p).length, 1, done.out);
    assert.equal(ran(p, "kept"), false);
  });
}

test("on GitHub the branch's test files are listed with their newest whole-file run; the list blocks nothing", T, (t) => {
  const p = building(t);
  const files = Object.fromEntries(["a", "b", "c", "d", "e"].map((name) => [`test/${name}.test.js`, marks(name)]));
  commit(p.wt, files);
  const head = headOf(p);
  const row = (file, status, extra = {}) => ({ kind: "tests", branch: "feature/x", sha: head, status, files: [`test/${file}.test.js`], names: [], system: "Windows", at: new Date().toISOString(), ...extra });
  put(p.state, { "runs.jsonl": [
    row("a", "green"), row("b", "green"), row("b", "red"), row("c", "green", { dirty: true }),
    row("d", "green", { names: ["é"] }), row("e", "green", { branch: "feature/other" }),
  ].map((one) => `${JSON.stringify(one)}\n`).join("") });
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  const line = /green on this PC \(Windows\): (.*); not run here: (.*)/.exec(done.out);
  assert.ok(line, done.out);
  const sha = head.slice(0, 9);
  assert.equal(line[1], `test/a.test.js at ${sha}, test/c.test.js at ${sha} + changes`);
  assert.equal(line[2].trim(), "test/b.test.js, test/d.test.js, test/e.test.js");
});

// --- #1208's old tests: named, not run, with the place GitHub and with `none` -------------------------------------------

const PROBE = `${sectionOf().split("\n").slice(1).join("\n")}\nLoop: none: nothing here stays open`;
const SPEC = "docs/specs/old-calls.md";

for (const builderCheck of ["new", "none"]) {
  test(`builderCheck ${builderCheck} with GitHub checks: the old tests with a row are named, none runs here`, T, (t) => {
    const testGlob = "test/**/*.test.js";
    const p = building(t, { builderCheck, lane: "node --test --test-timeout=60000", testGlob, files: [SPEC] });
    commit(p.main, { "test/old.test.js": marks("old") }, "old test");
    p.git("push", "-q", "origin", "main");
    gitIn(p.wt, "merge", "-q", "--ff-only", "main");
    const table = ["**Old tests**:", "", "| Test file | Do | What, or into which test | Part |", "|---|---|---|---|", "| `test/old.test.js` | keep | still true | A |"];
    const parts = { Parts: "| Part | One concern | Build items |\n|---|---|---|\n| A | Concern A | 1 |",
      Touches: ["- `src/cart.js`", "", "**Gone or changed**: gone `story sweep` (A)", "", ...table].join("\n"), "Design probe": PROBE };
    commit(p.wt, { [SPEC]: specText(1, { at: p.git("rev-parse", "main").trim().slice(0, 9), parts }) }, "spec");
    const done = p.check();
    assert.equal(done.status, 0, done.out);
    assert.match(done.out, /old tests[^\n]*test\/old\.test\.js/);
    assert.equal(ran(p, "old"), false, "none runs on this PC");
  });
}
