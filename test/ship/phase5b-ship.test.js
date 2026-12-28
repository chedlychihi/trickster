const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { gitIn, ROOT } = require("../helpers/project");
const { count, seed, command } = require("../helpers/lanes");
const { shipping, until, log, put, read } = require("../helpers/ship");

test("light selects touched lanes, posts a clean HEAD and reuses it", (t) => {
  const p = shipping(t, { prGate: { status: "project checks" } });
  const sha = p.commit("A/input.txt", "two");
  const first = p.run("check", ["--light"]);
  assert.equal(first.status, 0, first.stderr); assert.equal(count(p, "A"), 1); assert.equal(count(p, "B"), 0);
  // not pushed yet: GitHub has no such commit (422), so nothing is posted
  assert.match(first.stdout, /certified locally; ship posts it/); assert.equal(p.calls().length, 0);
  const saved = read(path.join(p.trust, "checks.json"));
  assert.equal(saved.sha, sha); assert.deepEqual(saved.lanes, ["A"]); assert.ok(Date.parse(saved.at));
  p.push();
  const second = p.run("check", ["--light"]);
  assert.equal(second.status, 0, second.stderr); assert.match(second.stdout, /reus/i); assert.equal(count(p, "A"), 1);
  const post = p.calls().find((args) => args[0] === "api");
  assert.equal(post[1], `repos/${p.repo}/statuses/${sha}`); assert.ok(post.includes("context=project checks"));
  assert.equal(log(p).length, 2);
  assert.equal(p.run("check", ["--all"]).status, 0); assert.equal(count(p, "A"), 2); assert.equal(count(p, "B"), 1);
});

test("docs-only light plan runs no lanes, including matching docs and fallback lanes", (t) => {
  const p = shipping(t, { lanes: [{ name: "docs", command: command("B.js"), files: ["docs/**", "*.md", "guides/**"] }], fallbackLane: "docs",
    runtime: { docsMap: { "A/": "guides/" } } });
  p.commit("docs/guide.txt", "words"); p.commit("guides/start.md", "words");
  const run = p.run("check", ["--light"]);
  assert.equal(run.status, 0, run.stderr); assert.equal(count(p, "B"), 0);
  assert.deepEqual(read(path.join(p.trust, "checks.json")).lanes, []); assert.match(run.stdout, /docs.only/i);
});

test("agent and rule files are never docs-only, nor is a Markdown file outside the docs folders", (t) => {
  for (const file of ["CLAUDE.md", "AGENTS.md", ".claude/rules/x.md", "agents/builder.md", "skills/x/SKILL.md", "rules/x.md", "docs/../README.md", "notes.md"]) {
    const p = shipping(t, { lanes: [{ name: "docs", command: command("B.js"), files: ["**"] }], fallbackLane: "docs", rules: { churn: false } }); // the rule-churn gate (#438) is another gate
    p.commit(file.replace("docs/../", ""), "words");
    const run = p.run("check", ["--light"]);
    assert.equal(run.status, 0, run.stderr); assert.equal(count(p, "B"), 1, file); assert.doesNotMatch(run.stdout, /docs.only/i, file);
  }
});

test("a saved HEAD never bypasses revoked lane approvals or a story gate", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  assert.equal(p.run("check", ["--light"]).status, 0);
  put(p.trust, "approvals.json", "{}");
  const refused = p.run("check", ["--light"]);
  assert.equal(refused.status, 1); assert.match(refused.stderr, /unapproved/i); assert.equal(count(p, "A"), 1);
  seed(p); assert.equal(p.run("check", ["--light"]).status, 0);
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Feature", kind: "feature", branch: "feature/x" }));
  const story = p.run("check", ["--light"]);
  assert.equal(story.status, 1); assert.match(story.stderr, /before its first code commit/);
});

test("cheap gates stop before lanes: feature test first, branch secret diff; docs impact is a note", (t) => {
  const p = shipping(t, { runtime: { docsMap: { "A/": "docs/A.md" } } });
  const { openStore } = require("../../scripts/story/store"); const { addStory } = require("../../scripts/story/stories");
  const store = openStore(p.wt); store.change((list) => addStory(list, { title: "Feature", kind: "feature" }));
  p.commit("A/input.txt", "two");
  const red = p.run("check", ["--light", "--story", "1"]);
  assert.equal(red.status, 1); assert.match(red.stderr, /before its first code commit/); assert.equal(count(p, "A"), 0);
  const green = p.run("check", ["--light"]);
  assert.equal(green.status, 0, green.stderr); assert.match(green.stdout, /docs\/A.md/);
  p.commit("A/secret.txt", `token = "${"ghp_" + "a".repeat(30)}"`);
  const secret = p.run("check", ["--light"]);
  assert.equal(secret.status, 1); assert.match(secret.stderr, /secret.txt/); assert.doesNotMatch(secret.stderr, /aaaaaaa/);
  assert.equal(count(p, "A"), 1); assert.equal(log(p).at(-1).status, "red");
});

test("dirty work and a changed HEAD during a lane never certify; errors posting remain visible", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.wt, "A/input.txt", "dirty");
  assert.equal(p.run("check", ["--light"]).status, 0);
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false); assert.equal(p.calls().length, 0);
  gitIn(p.wt, "restore", "A/input.txt"); p.push();
  const down = p.run("check", ["--light"], { env: { ...p.env, FAKE_GH_POST_DOWN: "1" } });
  assert.equal(down.status, 1); assert.match(down.stderr, /status post failed/);
  assert.equal(p.run("check", ["--light"]).status, 0);
  p.commit("A.js", "require('node:child_process').execFileSync('git', ['commit', '--allow-empty', '-qm', 'lane changed HEAD']);");
  p.commit("A/input.txt", "three");
  const moved = p.run("check", ["--light"]);
  assert.equal(moved.status, 1); assert.match(moved.stderr, /HEAD|source/i);
  assert.notEqual(read(path.join(p.trust, "checks.json")).sha, gitIn(p.wt, "rev-parse", "HEAD").trim());
});

test("ship syncs base by merge, pushes, creates one PR, posts after push and records a pr fact", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.main, "base.txt", "new base"); require("node:fs").appendFileSync(path.join(p.main, "trickster.config.json"), "\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main"); // #1483: the config change forces the merge-in
  const base = p.git("rev-parse", "HEAD").trim();
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /https:\/\/example.test\/pr\/1/);
  assert.equal(gitIn(p.wt, "rev-list", "--parents", "-1", "HEAD").trim().split(" ").length, 3);
  assert.equal(gitIn(p.wt, "merge-base", "HEAD", base).trim(), base);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "feature/x").trim(), gitIn(p.wt, "rev-parse", "HEAD").trim());
  assert.equal(p.run("ship", p.args).status, 0);
  assert.equal(p.calls().filter((args) => args[1] === "create").length, 1); assert.equal(count(p, "A"), 1);
  const calls = p.calls(); assert.ok(calls.findIndex((args) => args[1] === "create") < calls.findIndex((args) => args[0] === "api"));
  assert.deepEqual(log(p).filter((row) => row.kind === "ship").map((row) => row.status), ["green", "green"]);
  assert.ok(p.allRepo(), JSON.stringify(p.calls()));
  assert.ok(calls.findIndex((args) => args[0] === "auth") < calls.findIndex((args) => args[1] === "create"), "gh login checked before the push");
  // #342 (docs/features/screens.md, In flight band): the ship's check record carries its steps for the band's graph
  const records = fs.readdirSync(path.join(p.state, "checks")).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(fs.readFileSync(path.join(p.state, "checks", name), "utf8")));
  const ships = records.filter((one) => one.kind === "ship");
  assert.ok(ships.length >= 1, "a ship's check record");
  for (const one of ships) assert.deepEqual(one.steps.map((step) => [step.name, step.status]), [["sync", "green"], ["push", "green"], ["PR", "green"]]);
});

test("ship: gh unreachable stops before the push; a fork's PR on the same branch name is not ours", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  const down = p.run("ship", p.args, { env: { ...p.env, FAKE_GH_DOWN: "1" } });
  assert.notEqual(down.status, 0);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim(), "", "nothing pushed");
  put(p.dir, "github.json", JSON.stringify([{ number: 7, state: "OPEN", title: "fork", body: "", headRefName: "feature/x",
    headRefOid: "e".repeat(40), baseRefName: "main", fork: true, isCrossRepository: true, headRepositoryOwner: { login: "someone" }, url: "https://example.test/pr/7" }]));
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /example.test\/pr\/8/);
  assert.equal(p.calls().filter((args) => args[1] === "create").length, 1);
});

test("base conflict exits 3 with files; red check exits 4 without a push or PR", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "branch");
  put(p.main, "A/input.txt", "base"); p.git("add", "-A"); p.git("commit", "-qm", "conflict"); p.git("push", "-q", "origin", "main");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 3); assert.match(run.stderr, /A\/input.txt/); assert.equal(p.calls().length, 0);
  const q = shipping(t); q.commit("A/input.txt", "branch"); q.commit("A.js", "process.exitCode = 1;");
  const red = q.run("ship", q.args);
  assert.equal(red.status, 4, red.stderr); assert.equal(q.calls().length, 0);
  assert.equal(gitIn(q.dir, "--git-dir", q.remote, "branch", "--list", "feature/x").trim(), "");
  // #342 (docs/features/screens.md, In flight band): a red ship's record ends with sync done and push, PR skipped (none pending)
  const records = fs.readdirSync(path.join(q.state, "checks")).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(fs.readFileSync(path.join(q.state, "checks", name), "utf8")));
  const ships = records.filter((one) => one.kind === "ship");
  assert.equal(ships.length, 1, "the red ship's check record");
  assert.deepEqual(ships[0].steps.map((step) => [step.name, step.status]), [["sync", "green"], ["push", "skipped"], ["PR", "skipped"]]);
});

test("base sync reloads lane commands and asks for their new approvals", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  const config = read(path.join(p.main, "trickster.config.json"));
  config.lanes[0].command += " --changed";
  put(p.main, "trickster.config.json", JSON.stringify(config)); p.git("add", "-A"); p.git("commit", "-qm", "new lane command");
  p.git("push", "-q", "origin", "main");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 5); assert.match(run.stderr, /unapproved/i); assert.equal(count(p, "A"), 0);
  assert.equal(p.calls().length, 0);
});

test("ship respects --base and custom localCheck approval, refuses dirty/protected branches and invalid bodies", (t) => {
  const p = shipping(t, { prGate: { localCheck: command("custom.js") } });
  p.commit("custom.js", "require('node:fs').appendFileSync('.trickster-count-custom', 'run\\n');");
  p.git("branch", "integration"); p.git("push", "-q", "origin", "integration");
  const unapproved = p.run("ship", [...p.args, "--base", "integration"]);
  assert.equal(unapproved.status, 5); assert.match(unapproved.stderr, /unapproved/i);
  seed(p, [...p.config.lanes.map((lane) => lane.command), p.config.prGate.localCheck]);
  const run = p.run("ship", [...p.args, "--base", "integration"]);
  assert.equal(run.status, 0, run.stderr); assert.equal(read(p.file)[0].baseRefName, "integration");
  put(p.wt, "dirty.txt", "x"); assert.equal(p.run("ship", p.args).status, 2);
  fs.unlinkSync(path.join(p.wt, "dirty.txt"));
  p.commit(".github/pull_request_template.md", "## Changes\nDescribe here\n"); fs.writeFileSync(p.body, "wrong body");
  assert.equal(p.run("ship", p.args).status, 2);
  assert.equal(p.run("ship", p.args, { cwd: p.main }).status, 2);
});

// #228: two ships of one clone check at once; one branch still ships one at a time (the test above)
test("two ships at once: two branches' local checks run together, both ship", { timeout: 240000 }, async (t) => {
  const p = shipping(t);
  // lanes A and B each wait (30 s at most) until both have started: green only when the two checks overlap
  for (const name of ["A", "B"]) p.commit(`${name}.js`, `const fs = require('node:fs'); const path = require('node:path');
    const common = path.resolve(require('node:child_process').execFileSync('git', ['rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim());
    const mark = (lane) => path.join(common, 'started-' + lane); fs.writeFileSync(mark('${name}'), '');
    const both = () => fs.existsSync(mark('A')) && fs.existsSync(mark('B')); const end = Date.now() + 30000;
    while (!both() && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    process.exitCode = both() ? 0 : 1;`);
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  const other = path.join(p.dir, "wt two");
  p.git("worktree", "add", "-q", "-b", "feature/y", other, "main");
  p.commit("A/input.txt", "two");
  put(other, "B/input.txt", "two"); gitIn(other, "add", "-A"); gitIn(other, "commit", "-qm", "change B");
  put(p.dir, "github-y.json", "[]");
  const start = (cwd, env) => {
    const child = spawn(process.execPath, [path.join(ROOT, "bin/trickster.js"), "ship", ...p.args], { cwd, env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = ""; child.stdout.on("data", (data) => { output += data; }); child.stderr.on("data", (data) => { output += data; });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code) => resolve({ code, output })); });
  };
  const env = require("../helpers/slot-machine").freeEnv(p.env); // the overlap needs 2 slots: a loaded runner gives 1
  const [x, y] = await Promise.all([start(p.wt, env), start(other, { ...env, FAKE_GH_FILE: path.join(p.dir, "github-y.json") })]);
  assert.equal(x.code, 0, x.output); assert.equal(y.code, 0, y.output);
  assert.equal(read(p.file)[0].headRefName, "feature/x"); assert.equal(read(path.join(p.dir, "github-y.json"))[0].headRefName, "feature/y");
});

test("one ship per branch: a live entry waits, a dead entry drops, errors release the turn", async (t) => {
  const p = shipping(t);
  p.commit("A.js", `const fs = require('node:fs'); fs.writeFileSync('.trickster-count-start', 'yes');
    const end = Date.now() + 60000; while (!fs.existsSync('.trickster-count-release') && Date.now() < end)
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);`);
  p.commit("A/input.txt", "two");
  put(p.trust, "ship-queue.json", JSON.stringify({ items: [{ id: "dead", pid: 2147483647 }] }));
  const a = p.start("ship", p.args);
  await until(() => fs.existsSync(path.join(p.wt, ".trickster-count-start")));
  const b = p.start("ship", p.args);
  const queue = path.join(p.trust, "ship-queue.json");
  await until(() => read(queue).items.length === 2);
  assert.equal(p.calls().length, 0);
  put(p.wt, ".trickster-count-release", "go");
  assert.equal((await a.done).code, 0); assert.equal((await b.done).code, 0);
  assert.deepEqual(read(queue).items, []); assert.equal(p.calls().filter((args) => args[1] === "create").length, 1);
  const down = p.run("ship", p.args, { env: { ...p.env, FAKE_GH_DOWN: "1" } });
  assert.equal(down.status, 1); assert.deepEqual(read(queue).items, []);
});

test("a custom localCheck that is any form of trickster check is refused", (t) => {
  for (const localCheck of ["trickster check --all", "npx trickster check --lane A", "trickster  check"]) {
    const p = shipping(t, { prGate: { localCheck } }); p.commit("A/input.txt", "two");
    const run = p.run("check", ["--light"]);
    assert.equal(run.status, 1, localCheck); assert.match(run.stderr, /localCheck/, localCheck); assert.equal(count(p, "A"), 0, localCheck);
  }
});

test("a sync naming another branch never moves a PR-linked story's link (one story, one PR; no partial PR link since #438 Fix 7)", () => {
  const { applyFact } = require("../../scripts/story/sync");
  const item = { id: 1, steps: [], log: [], link: { pr: 5, branch: "old" } };
  const { item: next } = applyFact(item, { kind: "tests-written", story: "1", data: { branch: "new" }, ts: new Date().toISOString() }, Date.now());
  assert.deepEqual(next.link, { pr: 5, branch: "old" });
  assert.match(JSON.stringify(next.log), /ignored: #1 is linked to PR #5/, "a note says why");
});

test("run log retention removes old rows, keeps facts, and runs --last N prints ordered records", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.state, "facts.jsonl", ""); put(p.state, "stories.json", "{\"version\":1,\"items\":[]}");
  put(p.state, "runs.jsonl", `${JSON.stringify({ kind: "check", at: "2000-01-01T00:00:00.000Z" })}\n`);
  const stories = fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
  assert.equal(p.run("ship", p.args).status, 0);
  const rows = log(p); assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ["at", "branch", "kind", "lanes", "seconds", "sha", "status"]);
    assert.ok(row.seconds >= 0); assert.ok(Date.parse(row.at)); assert.equal(row.branch, "feature/x");
  }
  const shown = p.run("runs", ["--last", "1"]); assert.equal(shown.status, 0, shown.stderr);
  assert.equal(shown.stdout.trim().split("\n").length, 1); assert.match(shown.stdout, /ship/);
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"), stories);
  assert.ok(fs.existsSync(path.join(p.state, "facts.jsonl"))); assert.equal(p.run("runs", ["--last", "no"]).status, 1);
});
