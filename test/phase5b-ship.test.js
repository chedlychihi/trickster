const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./helpers/project");
const { count, seed, command } = require("./helpers/lanes");
const { shipping, until, log, put, read } = require("./helpers/ship");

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
    const p = shipping(t, { lanes: [{ name: "docs", command: command("B.js"), files: ["**"] }], fallbackLane: "docs" });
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
  assert.equal(refused.status, 1); assert.match(refused.stderr, /unapproved/); assert.equal(count(p, "A"), 1);
  seed(p); assert.equal(p.run("check", ["--light"]).status, 0);
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Feature", kind: "feature", branch: "feature/x" }));
  const story = p.run("check", ["--light"]);
  assert.equal(story.status, 1); assert.match(story.stderr, /tests-written/);
});

test("cheap gates stop before lanes: feature fact, branch secret diff; docs impact is a note", (t) => {
  const p = shipping(t, { runtime: { docsMap: { "A/": "docs/A.md" } } });
  const { openStore } = require("../scripts/story/store"); const { addStory } = require("../scripts/story/stories");
  const store = openStore(p.wt); store.change((list) => addStory(list, { title: "Feature", kind: "feature" }));
  p.commit("A/input.txt", "two");
  const red = p.run("check", ["--light", "--story", "1"]);
  assert.equal(red.status, 1); assert.match(red.stderr, /tests-written/); assert.equal(count(p, "A"), 0);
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
  put(p.main, "base.txt", "new base"); p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main");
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
});

test("ship: gh unreachable stops before the push; a fork's PR on the same branch name is not ours", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  const down = p.run("ship", p.args, { env: { ...p.env, FAKE_GH_DOWN: "1" } });
  assert.notEqual(down.status, 0);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim(), "", "nothing pushed");
  put(p.dir, "github.json", JSON.stringify([{ number: 7, state: "OPEN", title: "fork", body: "", headRefName: "feature/x",
    headRefOid: "e".repeat(40), baseRefName: "main", fork: true, headRepositoryOwner: { login: "someone" }, url: "https://example.test/pr/7" }]));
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
});

test("base sync reloads lane commands and asks for their new approvals", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  const config = read(path.join(p.main, "trickster.config.json"));
  config.lanes[0].command += " --changed";
  put(p.main, "trickster.config.json", JSON.stringify(config)); p.git("add", "-A"); p.git("commit", "-qm", "new lane command");
  p.git("push", "-q", "origin", "main");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 4); assert.match(run.stderr, /unapproved/); assert.equal(count(p, "A"), 0);
  assert.equal(p.calls().length, 0);
});

test("ship respects --base and custom localCheck approval, refuses dirty/protected branches and invalid bodies", (t) => {
  const p = shipping(t, { prGate: { localCheck: command("custom.js") } });
  p.commit("custom.js", "require('node:fs').appendFileSync('.trickster-count-custom', 'run\\n');");
  p.git("branch", "integration"); p.git("push", "-q", "origin", "integration");
  const unapproved = p.run("ship", [...p.args, "--base", "integration"]);
  assert.equal(unapproved.status, 4); assert.match(unapproved.stderr, /unapproved/);
  seed(p, [...p.config.lanes.map((lane) => lane.command), p.config.prGate.localCheck]);
  const run = p.run("ship", [...p.args, "--base", "integration"]);
  assert.equal(run.status, 0, run.stderr); assert.equal(read(p.file)[0].baseRefName, "integration");
  put(p.wt, "dirty.txt", "x"); assert.equal(p.run("ship", p.args).status, 2);
  fs.unlinkSync(path.join(p.wt, "dirty.txt"));
  p.commit(".github/pull_request_template.md", "## Changes\nDescribe here\n"); fs.writeFileSync(p.body, "wrong body");
  assert.equal(p.run("ship", p.args).status, 2);
  assert.equal(p.run("ship", p.args, { cwd: p.main }).status, 2);
});

test("one ship per clone: a live entry waits, a dead entry drops, errors release the turn", async (t) => {
  const p = shipping(t);
  p.commit("A.js", `const fs = require('node:fs'); fs.writeFileSync('.trickster-count-start', 'yes');
    const end = Date.now() + 10000; while (!fs.existsSync('.trickster-count-release') && Date.now() < end)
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

test("merge checks latest status for exact PR head and template, preserves body in merge commit", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  // the PR template is the base's (the authority), merged into the branch by ship's base sync
  put(p.main, ".github/pull_request_template.md", "## Changes\nDescribe here\n"); p.git("add", "-A"); p.git("commit", "-qm", "template"); p.git("push", "-q", "origin", "main");
  assert.equal(p.run("ship", p.args).status, 0);
  const prs = read(p.file); const sha = prs[0].headRefOid;
  fs.writeFileSync(`${p.file}.statuses`, JSON.stringify({ [sha]: [{ context: "local checks", state: "failure" }, { context: "local checks", state: "success" }] }));
  assert.equal(p.run("merge", ["1"]).status, 1);
  fs.writeFileSync(`${p.file}.statuses`, JSON.stringify({ [sha]: [{ context: "local checks", state: "success" }] }));
  prs[0].headRefOid = "f".repeat(40); fs.writeFileSync(p.file, JSON.stringify(prs));
  assert.equal(p.run("merge", ["1"]).status, 1);
  prs[0].headRefOid = sha; prs[0].body = "wrong"; fs.writeFileSync(p.file, JSON.stringify(prs));
  assert.equal(p.run("merge", ["1"]).status, 1);
  prs[0].body = fs.readFileSync(p.body, "utf8"); fs.writeFileSync(p.file, JSON.stringify(prs));
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, merged.stderr); assert.equal(read(p.file)[0].mergeBody, prs[0].body);
  const call = p.calls().find((args) => args[1] === "merge"); assert.ok(call.includes("--merge")); assert.ok(call.includes("--match-head-commit"));
  assert.ok(call.includes("--body-file") && !call.includes("--body"), "the body goes through a file");
  assert.ok(p.allRepo(), JSON.stringify(p.calls()));
});

/** An open PR #1 of feature/x at HEAD, green under `context`, with the given title */
function openPr(p, { title = "A change", context = "local checks" } = {}) {
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  put(p.dir, "github.json", JSON.stringify([{ number: 1, state: "OPEN", title, body: fs.readFileSync(p.body, "utf8"),
    headRefName: "feature/x", headRefOid: sha, baseRefName: "main", url: "https://example.test/pr/1" }]));
  put(p.dir, "github.json.statuses", JSON.stringify({ [sha]: [{ context, state: "success" }] }));
}

test("merge: the base's config and template are the gate; a branch that weakens its own is still gated", (t) => {
  const p = shipping(t, { ui: { lookStep: true } });
  put(p.main, ".github/pull_request_template.md", "## Changes\nDescribe here\n"); p.git("add", "-A"); p.git("commit", "-qm", "template"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "UI change", kind: "chore", branch: "feature/x" }));
  put(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), ui: { lookStep: false }, prGate: { status: "weak", prTemplate: "none.md" } }));
  p.commit("A/input.txt", "two"); p.push();
  openPr(p, { context: "weak" });
  let run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /local checks/);
  openPr(p);
  const prs = read(p.file); prs[0].body = "wrong"; put(p.dir, "github.json", JSON.stringify(prs));
  run = p.run("merge", ["1"]); assert.equal(run.status, 1, "the base's template still applies");
  openPr(p);
  run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /Look OK/);
});

test("merge: Look OK is the user's look-ok fact, not a step text or an agent's fact", (t) => {
  const p = shipping(t, { ui: { lookStep: true } });
  const store = require("../scripts/story/store").openStore(p.wt);
  const { addStory } = require("../scripts/story/stories");
  store.change((list) => addStory(list, { title: "UI change", kind: "chore", branch: "feature/x" }));
  store.change((list) => require("../scripts/story/stories").stepStory(list, 1, { add: "Look OK", done: true }));
  p.commit("A/input.txt", "two"); openPr(p);
  assert.match(p.run("merge", ["1"]).stderr, /Look OK/);
  store.record({ story: "1", kind: "look-ok", by: "claude", data: { pr: 1 } });
  assert.match(p.run("merge", ["1"]).stderr, /Look OK/);
  store.record({ story: "1", kind: "look-ok", by: "you", data: { pr: 1 } });
  const run = p.run("merge", ["1"]); assert.equal(run.status, 0, run.stderr);
});

test("merge: a story of an extension kind the base's config lacks still needs its tests-written fact", (t) => {
  const p = shipping(t);
  // the branch adds a kind behaving as fix; the base (the gate's authority) has no such extension yet
  put(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), extensions: [{ kind: "kind", name: "review", like: "fix" }] }));
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Page layout", kind: "review", branch: "feature/x" }, { kinds: store.kinds }));
  p.commit("A/input.txt", "two"); openPr(p);
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /tests-written/);
});

test("merge: the story comes from the PR link or branch; a title naming another story is refused", (t) => {
  const p = shipping(t); const store = require("../scripts/story/store").openStore(p.wt); store.setClone("a");
  const { addStory } = require("../scripts/story/stories");
  store.change((list) => addStory(list, { title: "Branch story", kind: "chore", branch: "feature/x" }));
  store.change((list) => addStory(list, { title: "Other story", kind: "docs" }));
  p.commit("A/input.txt", "two"); openPr(p, { title: "a-2: Other story" });
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /title/i);
  openPr(p, { title: "a-1: Branch story" });
  assert.equal(p.run("merge", ["1"]).status, 0);
});

test("a custom localCheck that is any form of trickster check is refused", (t) => {
  for (const localCheck of ["trickster check --all", "npx trickster check --lane A", "trickster  check"]) {
    const p = shipping(t, { prGate: { localCheck } }); p.commit("A/input.txt", "two");
    const run = p.run("check", ["--light"]);
    assert.equal(run.status, 1, localCheck); assert.match(run.stderr, /localCheck/, localCheck); assert.equal(count(p, "A"), 0, localCheck);
  }
});

test("a sync that moves the branch keeps a partial PR link", () => {
  const { applyFact } = require("../scripts/story/sync");
  const item = { id: 1, stage: "merge", steps: [], link: { pr: 5, branch: "old", part: true } };
  const { item: next } = applyFact(item, { kind: "tests-written", story: "1", data: { branch: "new" }, ts: new Date().toISOString() }, Date.now());
  assert.deepEqual(next.link, { pr: 5, branch: "new", part: true });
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
