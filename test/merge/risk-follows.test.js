// #1265 values 1, 2, 3 and 6 (docs/specs/risk-follows-change.md and its data file).
// Interfaces fixed by these tests; the builder keeps them. No test calls approval-subject.js or settings-diff.js directly, so
// their exports are the builder's choice:
// - value 1 and value 7's stay: `carryOf` (scripts/ship/approval-carry.js), role "security", local: true; `why` holds the path;
// - value 3: `atStart` (scripts/hooks/review-gate.js) returns { refused } only when ctx.asking === true; the refusal holds
//   "security-reviewer approved at <sha>...still counts" and "Look again:";
// - value 6: `settle` (scripts/hooks/review-settle.js) writes nothing while the call is unanswered; the class is
//   "needs-security-look" in the verdict fact's data.classes;
// - value 2: `trickster next <id>` prints "<role>-reviewer approved at <sha>: still counts" or
//   "<role>-reviewer approved at <sha>, head <sha>: re-review (<reason>)";
// - values 4, 5 (test/unit/risk-names.test.js): `riskyHit`, `routeOf`; `trickster next` prints "security-reviewer reads: <a>, <b>"
//   (five, then "+<n>" and "trickster next <id> --json", whose output holds them all) or "... reads: the whole change";
// - values 7, 8 (test/merge/settings-and-day-merge.test.js): `carryOf`, `mayMerge` (scripts/ship/auto-merge.js), the switch
//   `riskyMerge`, the chat words "risky merge on|off".
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { template } = require("../helpers/carry-repo");
const { carrying } = require("../helpers/carry-merge");
const { say } = require("../helpers/merge-train");
const { ROOT, gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { cli } = require("../helpers/switch");
const AC = require("../../scripts/ship/approval-carry");
const { appendFact, readFacts } = require("../../scripts/story/facts");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 60000 };
const tpl = template();
test.after(tpl.dispose);
const SECOND = ["scripts/story/facts.js", "scripts/story/round-cap.js", "scripts/story/verdict.js", "scripts/story/verdict-record.js", "scripts/story/verdict-lows.js",
  "scripts/story/verdict-lens.js", "scripts/story/fact-lines.js", "scripts/story/call-log.js", "scripts/story/clone.js", "scripts/lib/config.js", "scripts/lib/config-check.js",
  "scripts/lib/config-merge.js", "scripts/lib/config-base.js", "scripts/lib/branches.js", "scripts/lib/source.js", "scripts/lib/main-checkout.js",
  "scripts/lanes/runner.js", "scripts/lanes/approve-cli.js", "bin/trickster.js"];

/** The branch holds a risky file and a second-list file, approved at A. `heads(rows)` writes one commit per row on top of A with
 *  one fast-import: a row is a list of commits, each { "<path>": text | null (deleted) | [mode, text or a commit id] } */
function approved(t) {
  const r = tpl.copy(t);
  r.put("app/hooks/guard.js", "// guard\n"); r.put("scripts/lib/branches.js", "// branches\n");
  const A = r.commit("risky work");
  const data = (text) => `data ${Buffer.byteLength(text)}\n${text}\n`;
  const change = ([file, value]) => {
    if (value === null) return `D ${file}\n`;
    const [mode, text] = Array.isArray(value) ? value : ["100644", value];
    return mode === "160000" ? `M ${mode} ${text} ${file}\n` : `M ${mode} inline ${file}\n${data(text)}`;
  };
  const heads = (rows) => {
    const stream = rows.map((commits, n) => commits.map((files, at) => `commit refs/heads/row${n}\ncommitter T <t@example.com> ${1700000000 + at} +0000\n${data("row")}${at ? "" : `from ${A}\n`}${Object.entries(files).map(change).join("")}\n`).join("")).join("");
    const made = spawnSync("git", ["fast-import", "--quiet"], { cwd: r.work, input: stream, encoding: "utf8", windowsHide: true, timeout: 20000 });
    assert.equal(made.status, 0, made.stderr);
    const shas = new Map(r.git("for-each-ref", "--format=%(refname:lstrip=2) %(objectname)", "refs/heads").split("\n").map((line) => line.split(" ")));
    return rows.map((_, n) => shas.get(`row${n}`));
  };
  const ask = (sha, role = "security", from = A) => AC.carryOf({ root: r.work, config: {} }, { base: "main", headSha: sha, pr: r.pr(sha), role, verdictShas: { [role]: from }, local: true });
  return { r, A, heads, ask };
}
const one = (file, value = "changed\n") => [{ [file]: value }];
test("value 1: the security approval stays while only ordinary files changed", T, (t) => {
  const { r, heads, ask } = approved(t);
  const version = fs.readFileSync(path.join(r.work, "package.json"), "utf8").replace("1.0.0", "1.0.1");
  const rows = {
    "a normal script": one("src/plain.js"),
    "a normal script of a gate folder": one("scripts/story/next.js"),
    "a new normal file": one("web/new.js"),
    "a document": one("docs/guide.md"),
    "a plain file deleted": one("src/pr.txt", null),
    "a test": one("test/unit/plain.test.js"),
    "package.json, its version only": one("package.json", version),
    "a gate file changed and changed back in full": [{ "app/hooks/guard.js": "// other\n" }, { "app/hooks/guard.js": "// guard\n" }],
  };
  const made = heads(Object.values(rows)), wrong = [];
  Object.keys(rows).forEach((name, n) => { const got = ask(made[n]); if (!got.carried) wrong.push(`${name}: ${got.why}`); });
  assert.deepEqual(wrong, [], "asked again for an ordinary change");
  assert.equal(ask(made[0], "card").carried, false, "the card approval's own rule is unchanged");
});

test("value 1: every row of the table asks again, naming the file", T, (t) => {
  const { r, heads, ask } = approved(t);
  const byName = ["test/package.json", "test/yarn.lock", "docs/changes/x.yml", "docs/changes/x.yaml", "test/x.toml", "test/run.sh", "docs/changes/x.ps1",
    "test/x.cmd", "test/x.bat", "test/vite.config.js", "test/.mcp.json", "test/.npmrc", "test/.gitattributes", "test/Dockerfile.ci", "test/Makefile",
    ".claude-plugin/extra.json", ".trickster-baselines/a.png"];
  const rows = [
    ...["app/hooks/guard.js", "hooks/pinned.js", ...SECOND, "CLAUDE.md", "agents/x.md", "docs/rules/x.md", ...byName].map((file) => [file, one(file)]),
    ["test/exec.test.js", one("test/exec.test.js", ["100755", "// x\n"])],
    ["test/link.test.js", one("test/link.test.js", ["120000", "../src/app.js"])],
    ["test/sub", one("test/sub", ["160000", r.H])],
    ["branches.js", [{ "scripts/lib/branches.js": null, "src/plain-name.js": "// branches\n" }]],
    ["ranches.js", [{ "scripts/lib/branches.js": null, "scripts/lib/Branches.js": "// branches\n" }]],
  ];
  const made = heads(rows.map(([, commits]) => commits)), wrong = [];
  rows.forEach(([file], n) => { const got = ask(made[n]); if (got.carried || !got.why.includes(file)) wrong.push(`${file}: ${got.carried ? "stayed" : got.why}`); });
  assert.deepEqual(wrong, []);
});

test("value 1: an approval of specs and tests only, or of a branch with nothing risky, asks again for every file", T, (t) => {
  const { r, ask } = approved(t);
  r.git("reset", "-q", "--hard", "origin/main");
  r.put("docs/specs/x.md", "spec\n"); r.put("test/x.test.js", "// test\n");
  const spec = r.commit("spec and tests");
  r.put("src/build.js", "// build\n");
  assert.equal(ask(r.commit("the build"), "security", spec).carried, false, "a spec look never covers the build");
  r.git("reset", "-q", "--hard", r.H);
  r.put("docs/guide.md", "changed\n");
  assert.equal(ask(r.commit("a document"), "security", r.H).carried, false, "a route picked by hand: nothing risky on the branch");
});

const PROMPT = (id, extra = "") => `Job card on story #${id}, branch feature/pr${id}. Read it with: trickster story card show ${id}${extra}`;
const AGENTS = Object.fromEntries(["security-reviewer", "card-reviewer"].map((kind) => [kind, { most: 8 }]));
/** Story 1 risky with both approvals at H; story 2 on the normal route with no verdict at all */
function stories(t) {
  const p = carrying(t, { prs: 2, risky: [1], uncarded: [2], work: { profiles: { normal: { agents: AGENTS } } },
    files: { 1: { "app/hooks/guard.js": "// guard\n", "src/plain.js": "// plain\n" }, 2: { "app/hooks/two.js": "// two\n", "src/two.js": "// two\n" } } });
  p.say = (id, role, value, sha, classes) => appendFact(path.join(p.state, "facts.jsonl"), { story: String(id), kind: "verdict", by: "hook", via: "hook", data: { role: `${role}-reviewer`, verdict: value, sha, ...(classes ? { classes } : {}) } });
  p.edit = (id, file, text) => p.onBranch(id, () => { put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", file); });
  p.ctx = (asking) => ({ root: p.main, store: openStore(p.main), now: Date.now(), ...(asking === undefined ? {} : { asking }) });
  p.atStart = (id, { asking = true, extra = "", requireBuilt } = {}) => {
    const ctx = p.ctx(asking);
    return require("../../scripts/hooks/review-gate").atStart(ctx, { role: "security-reviewer", story: ctx.store.read().items.find((one) => one.id === id), prompt: PROMPT(id, extra), requireBuilt }) || {};
  };
  p.settle = (id, sha) => require("../../scripts/hooks/review-settle").settle(p.ctx(), id, sha, "check", { green: true });
  p.next = (id) => { const run = p.run("next", [String(id)]); assert.equal(run.status, 0, say(run)); return run.stdout; };
  p.hook = (input, script = "agents-status") => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${script}.js`)], { input: JSON.stringify({ cwd: p.main, ...input }),
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 30000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
  p.begin = (id, role, extra = "") => p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: PROMPT(id, extra) } });
  p.approvals = (id) => readFacts(path.join(p.state, "facts.jsonl")).facts.filter((one) => one.kind === "approved" && String(one.story) === String(id));
  return p;
}
const at = (sha) => sha.slice(0, 7);
const counts = (role, sha) => new RegExp(`${role}-reviewer approved at ${at(sha)}[0-9a-f]*: still counts`);
const again = (role, sha, why = "") => new RegExp(`${role}-reviewer approved at ${at(sha)}[0-9a-f]*, head [0-9a-f]+: re-review \\([^\\n]*${why}`);

test("journey: a normal change keeps the security approval, a gate file ends it, next, the start and the merge agree", T, async (t) => {
  const p = stories(t), H = p.heads[0];
  const H2 = p.edit(1, "src/plain.js", "// fixed\n");

  await t.test("value 2: next says the security approval counts and the card's does not", () => {
    const out = p.next(1);
    assert.match(out, counts("security", H));
    assert.match(out, again("card", H, "src/plain\\.js"));
  });
  await t.test("value 3: the start where the approval counts is refused and names the way on", () => {
    for (const extra of ["", "\nLook again:"]) {
      const got = p.atStart(1, { extra });
      assert.match(String(got.refused), new RegExp(`security-reviewer approved at ${at(H)}[^\\n]*still counts`), extra);
      assert.match(got.refused, /Look again:/);
    }
    const run = p.begin(1, "security-reviewer");
    assert.equal(run.status, 2, run.stderr);
    assert.match(run.stderr, /still counts/);
  });
  await t.test("value 3: never refused with a reason, a spec pass, a resumed or recovered agent or a Codex review (guard)", () => {
    p.fact(1, "built", "hook", { branch: "feature/pr1", commit: H2 });
    const rows = { "Look again": { extra: "\nLook again: the guard reads this script" }, "Spec pass": { extra: "\nSpec pass: docs/specs/x.md" }, "resumed or recovered": { asking: false }, "Codex": { asking: null, requireBuilt: true } };
    for (const [name, options] of Object.entries(rows)) assert.equal(p.atStart(1, options).refused, undefined, name);
    assert.equal(p.begin(1, "security-reviewer", "\nLook again: a doubt").status, 0);
  });
  await t.test("value 1: no approved fact while the card approval is older; the merge asks for the card reviewer only", () => {
    p.settle(1, H2);
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), new RegExp(`card-reviewer[^;\\n]*${at(H2)}`));
    assert.doesNotMatch(say(run), /security-reviewer's APPROVED|run the security-reviewer/);
    assert.deepEqual(p.approvals(1), []);
  });
  const H3 = p.edit(1, "app/hooks/guard.js", "// guard changed\n");
  await t.test("values 1 to 3: a gate file changes: next names it, the merge asks and names Look again, the start passes", () => {
    assert.match(p.next(1), again("security", H, "app/hooks/guard\\.js"));
    p.say(1, "card", "APPROVED", H3);
    assert.equal(p.atStart(1).refused, undefined);
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), /app\/hooks\/guard\.js/);
    assert.match(say(run), /security-reviewer/);
    assert.match(say(run), /Look again:/);
  });
  const H4 = p.edit(1, "app/hooks/guard.js", "// guard\n");
  p.say(1, "card", "APPROVED", H4, ["needs-security-look"]);
  await t.test("value 6: a card APPROVED with needs-security-look: next, the merge and the start ask for the look again", () => {
    assert.match(p.next(1), again("security", H));
    assert.equal(p.atStart(1).refused, undefined);
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), /security-reviewer[^;\n]*a card-reviewer called for a security look/);
    assert.doesNotMatch(say(run), /not at the PR head/);
  });
  await t.test("value 6: a security approval of an older commit after the call still waits, one at the call's commit counts and merges", () => {
    p.say(1, "security", "APPROVED", H2);
    p.settle(1, H4);
    assert.deepEqual(p.approvals(1), [], "an older commit does not answer the call");
    p.say(1, "security", "APPROVED", H4);
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 0, say(run));
  });
});

test("journey: a normal route, an unreadable approval, the switch off, open CHANGES and the call at the head", T, async (t) => {
  const p = stories(t), H = p.heads[1], missing = "0123456789".repeat(4);

  await t.test("value 3: no approval yet starts (guard)", () => assert.equal(p.atStart(2).refused, undefined));
  p.say(2, "security", "APPROVED", missing);
  await t.test("values 2 and 3: an approval of a commit this clone lacks asks again with the reason, and may start", () => {
    assert.equal(p.atStart(2).refused, undefined);
    assert.match(p.next(2), again("security", missing));
  });
  p.say(2, "security", "APPROVED", H);
  const H2 = p.edit(2, "src/two.js", "// changed\n");
  await t.test("value 1: normal route with only a security verdict: the merge names the card reviewer", () => {
    const run = p.run("merge", ["2"]);
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), new RegExp(`card-reviewer[^;\\n]*${at(H2)}`));
  });
  await t.test("value 3: an approval at the head itself is refused too", () => {
    p.say(2, "security", "APPROVED", H2);
    assert.match(String(p.atStart(2).refused), /still counts/);
  });
  await t.test("values 1 to 3: the switch off asks again and may start", () => {
    const env = { ...p.env, TRICKSTER_AGENT: "" };
    assert.equal(cli(["switch", "approvalCarry", "off"], p.wt, env).status, 0);
    const H3 = p.edit(2, "src/two.js", "// once more\n");
    assert.equal(p.atStart(2).refused, undefined);
    assert.match(p.next(2), again("security", H2));
    assert.equal(cli(["switch", "approvalCarry", "on"], p.wt, env).status, 0);
    assert.match(p.next(2), counts("security", H2), `back on: ${H3}`);
  });
  await t.test("value 3: an open CHANGES of the security or the isolation reviewer may start (guard)", () => {
    const head = p.edit(2, "src/two.js", "// open\n");
    for (const role of ["security", "isolation"]) {
      p.say(2, role, "CHANGES", head);
      assert.equal(p.atStart(2).refused, undefined, role);
      p.say(2, "security", "APPROVED", head);
    }
  });
  const H4 = p.edit(2, "src/two.js", "// call\n");
  p.say(2, "security", "APPROVED", H4);
  p.say(2, "card", "APPROVED", H4, ["needs-security-look"]);
  await t.test("value 6: a call at the approved head itself holds the approval until a later security APPROVED", () => {
    p.settle(2, H4);
    assert.deepEqual(p.approvals(2), []);
    p.say(2, "security", "APPROVED", H4);
    p.settle(2, H4);
    assert.equal(p.approvals(2).length, 1);
  });
  await t.test("value 6: calling twice on one story needs no --design-fix", () => {
    let head = H4;
    for (const id of ["card-a", "card-b"]) {
      head = p.edit(2, "src/two.js", `// ${id}\n`);
      assert.equal(p.begin(2, "card-reviewer").status, 0);
      assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:card-reviewer", agent_id: id }).status, 0);
      const args = ["CHANGES", "--sha", head, "--classes", "needs-security-look"];
      assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: id, agent_type: "trickster:card-reviewer", tool_input: { command: `trickster verdict ${args.join(" ")}` } }, "fact-guard").status, 0);
      const run = p.run("verdict", args, { cwd: p.main });
      assert.equal(run.status, 0, `${id}: ${say(run)}`);
      p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: id, last_assistant_message: "CHANGES: a doubt\nsrc/two.js:1 look at it\nProcesses left: none" });
    }
  });
});
