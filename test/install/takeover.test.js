// Journey takeover (#1212, docs/features/install-and-update.md): the audit reads and changes nothing, --plan refuses what could lose work,
// --stories makes each story once, --check is green only when every row is done, and nothing is gone without a row.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, minimalConfig } = require("../helpers/project");
const K = require("../helpers/takeover");
const { listTree } = require("../helpers/takeover-tree");

const T = { timeout: 120000 };
const LONG = { timeout: 600000 };
test.after(K.dispose);

test("audit names each part once, changes nothing and starts nothing of the project", T, (t) => {
  const p = K.grown(t, { files: { ".claude/settings.local.json": JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "node .claude/hooks/local-only.js" }] }] } }) } });
  const before = listTree(p.main);
  const run = p.audit();
  assert.equal(run.status, 0, run.text);
  const lines = run.stdout.split(/\r?\n/);
  for (const name of ["api-tester", "code-reviewer", "release-notes", "old-sync", "block-main.js", "format.js", "CLAUDE.md", "docs/plan.md", "TODO.md", "deploy.yml", "tickets-server", "Invoice export", "Footer"]) {
    assert.equal(lines.filter((line) => line.includes(name)).length, 1, `${name} once in:\n${run.stdout}`);
  }
  assert.match(run.text, /local-only\.js/, "a private hook's script is named");
  assert.equal(run.stdout.trim().split(/\r?\n/).pop(), "Nothing was changed. Next, in Claude Code: /trickster:setup");
  assert.deepEqual(listTree(p.main), before, "no file, git setting or state changed");
  assert.equal(fs.existsSync(path.join(p.dir, "ran.log")), false, "no program of the project ran");
});

test("audit without a gh sign-in names the pull request and issue rows as skipped and goes on; with a config its last line names trickster audit", T, (t) => {
  const p = K.grown(t);
  const run = p.cli(["audit"], { FAKE_GH_DOWN: "1" });
  assert.equal(run.status, 0, run.text);
  assert.match(run.text, /skipped/i);
  assert.match(run.text, /pull requests/i);
  assert.match(run.text, /api-tester/);
  K.put(p.main, "trickster.config.json", minimalConfig()); assert.match(p.audit().stdout, /Next, in Claude Code: type trickster audit\s*$/); // set up: to the audit
});

test("--plan refuses a missing row, a row without a reason and a delete git does not hold, each by name", LONG, (t) => {
  const p = K.grown(t);
  const found = K.parts(p);
  const file = path.join(p.dir, "plan é.json");
  const check = (plan) => { fs.writeFileSync(file, JSON.stringify(plan)); return p.audit("--plan", file); };
  const good = () => K.planFor(p, found, { "old-sync": { do: "retire", why: "its script is gone" } });
  const ok = check(good());
  assert.equal(ok.status, 0, ok.text);
  for (const does of ["retire", "replace"]) { // #1345: setup writes into CLAUDE.md, so --check would say "still there" for ever
    const never = check(K.planFor(p, found, { "rules:CLAUDE.md": { do: does, to: "trickster", why: "moved" } }));
    assert.ok(never.status !== 0 && never.text.includes('rules:CLAUDE.md: "do" cannot be retire or replace, because setup writes into this file: use keep, and for each line that goes add an entry to "items" with "file", "lines" and "left" (the reason)'), never.text);
  }
  const short = good();
  const agent = K.partOf(found, "api-tester").id;
  short.parts = short.parts.filter((one) => one.id !== agent);
  delete K.partOf(short.parts, "release-notes").why;
  short.parts.push({ id: K.partOf(found, "old-sync").id.replace("old-sync", "never-committed"), sha: "0", do: "retire", why: "old" });
  K.put(p.main, ".claude/commands/never-committed.md", "my draft\n");
  const bad = check(short);
  assert.notEqual(bad.status, 0, bad.text);
  for (const name of ["api-tester", "release-notes", "never-committed"]) assert.ok(bad.text.includes(name), `${name} named: ${bad.text}`);
  fs.rmSync(path.join(p.main, ".claude/commands/never-committed.md"));
  K.put(p.main, ".claude/commands/old-sync.md", "Run scripts/gone.sh.\nand my new note\n");
  const changed = check(good());
  assert.notEqual(changed.status, 0, changed.text);
  assert.match(changed.text, /old-sync/);
  assert.match(K.read(p.main, ".claude/commands/old-sync.md"), /my new note/, "the edit is untouched");
  p.git("checkout", "-q", "--", ".claude/commands/old-sync.md");
  const secret = good();
  secret.parts[0].why = ["gh", "p_", "Zz9".repeat(12)].join("");
  const leaked = check(secret);
  assert.notEqual(leaked.status, 0, leaked.text);
  assert.ok(!leaked.text.includes(secret.parts[0].why), "the secret is not echoed");
  // trickster's own lines in an uncommitted settings file do not stop the run
  const { ASK, DENY } = require("../../scripts/install/plugin-settings");
  const settings = JSON.parse(K.read(p.main, ".claude/settings.json"));
  K.put(p.main, ".claude/settings.json", JSON.stringify({ ...settings, permissions: { ask: ASK, deny: DENY } }, null, 2));
  const own = check(good());
  assert.equal(own.status, 0, own.text);
});
test("--plan refuses a checkout that is not the fetched main branch and names the way out", LONG, (t) => {
  const p = K.grown(t);
  const found = K.parts(p);
  const file = path.join(p.dir, "plan é.json");
  fs.writeFileSync(file, JSON.stringify(K.planFor(p, found)));
  const refused = (say) => {
    const run = p.audit("--plan", file);
    assert.notEqual(run.status, 0, run.text);
    assert.match(run.text, say);
  };
  const ok = p.audit("--plan", file);
  assert.equal(ok.status, 0, ok.text);
  p.git("switch", "-q", "-c", "feature/mine");
  refused(/git switch main/);
  p.git("switch", "-q", "main");
  // a teammate merged: origin's main moved, this checkout did not (only a fetch shows it)
  const other = path.join(p.dir, "teammate");
  gitIn(p.dir, "clone", "-q", p.remote, other);
  gitIn(other, "-c", "user.name=m", "-c", "user.email=m@example.com", "commit", "-q", "--allow-empty", "-m", "theirs");
  gitIn(other, "push", "-q", "origin", "main");
  refused(/git pull/);
  const warned = p.audit();
  assert.equal(warned.status, 0, warned.text);
  assert.match(warned.text, /git pull/);
  p.git("pull", "-q", "--ff-only", "origin", "main");
  p.git("commit", "-q", "--allow-empty", "-m", "not pushed");
  const head = p.git("rev-parse", "HEAD");
  refused(/push|pull request/i);
  assert.equal(p.git("rev-parse", "HEAD"), head, "the unpushed commit stays");
});
const stories = (p) => require("../../scripts/story/store").openStore(p.main).read().items;
const plan = (p) => JSON.parse(K.read(p.main, ".trickster-baselines/takeover.json"));
test("--stories makes each story once: only on the branch, only for the main conversation, and after a stop halfway", LONG, (t) => {
  const p = K.startBranch(K.grown(t), { ...K.ROWS, "pr:2": { do: "turn into", why: "red, the user's" } });
  p.plan.broken = [["test/cart.test.js", "Repair the cart test"], ["test/invoice.test.js", "export invoices"]].map(([file, title]) => ({ file, since: K.AT, lane: "unit", title })); // #1345: the second is a plan item's job too
  p.savePlan();
  K.commitAll(p, "the plan");
  assert.equal(p.cli(["story", "clone", "a"]).status, 0);

  p.git("switch", "-q", "-c", "feature/elsewhere");
  assert.notEqual(p.audit("--stories").status, 0, "not on another branch");
  p.git("switch", "-q", K.BRANCH);
  assert.notEqual(p.cli(["audit", "--stories"], { TRICKSTER_AGENT: "builder" }).status, 0, "not for an agent");
  assert.equal(stories(p).length, 0);

  const done = p.audit("--stories");
  assert.equal(done.status, 0, done.text);
  const made = stories(p);
  assert.deepEqual(made.map((one) => one.title).sort(), ["Finish PR #2: New login", "Repair the cart test", "export invoices", "new login", "refunds"]);
  assert.ok(made.every((one) => one.stage === "inbox"), "all in the Inbox");
  const refunds = made.find((one) => one.title === "refunds");
  assert.match(refunds.details, /takeover: /);
  assert.match(refunds.details, /TODO\.md/);
  const saved = plan(p);
  for (const item of saved.items.filter((one) => one.title)) assert.match(String(item.story), /^a-\d+$/, `${item.title} has its number`);
  assert.match(String(saved.broken[0].story), /^a-\d+$/);
  const invoices = saved.items.find((one) => one.title === "export invoices").story;
  assert.equal(saved.broken[1].story, invoices, "one story for the pair, both numbered");
  assert.match(done.stdout, /^5 stories/m, "counted once");
  assert.match(String(saved.parts.find((one) => one.id === "pr:2").story), /^a-\d+$/);

  // died after a story was made, before its number was written
  const lost = saved.items.find((one) => one.title === "new login");
  const number = lost.story;
  delete lost.story;
  delete saved.broken[1].story; // a rerun: the item has its story already
  K.put(p.main, ".trickster-baselines/takeover.json", JSON.stringify(saved, null, 2));
  const again = p.audit("--stories");
  assert.equal(again.status, 0, again.text);
  assert.equal(stories(p).length, made.length, "nothing made twice");
  assert.equal(plan(p).items.find((one) => one.title === "new login").story, number, "the story is taken over");
  assert.equal(plan(p).broken[1].story, invoices);

  // two lines of one plan file: each keeps its own story (the mark holds the lines, not only the file)
  const both = plan(p);
  const mine = both.items.filter((one) => one.file === "docs/plan.md" && one.title);
  const numbers = mine.map((one) => one.story);
  for (const one of mine) delete one.story;
  mine.reverse();
  K.put(p.main, ".trickster-baselines/takeover.json", JSON.stringify({ ...both, items: [...mine, ...both.items.filter((one) => !mine.includes(one))] }, null, 2));
  assert.equal(p.audit("--stories").status, 0);
  assert.equal(stories(p).length, made.length);
  assert.deepEqual(mine.map((one) => plan(p).items.find((item) => item.title === one.title).story), [...numbers].reverse());
});

test("--check names every open row of a branch stopped halfway and is green once they are done, with the way back", LONG, async (t) => {
  const p = K.startBranch(K.grown(t));
  await K.setUp(p);
  K.makeStories(p);
  K.commitAll(p, "setup and plan");
  const half = p.audit("--check");
  assert.equal(half.status, 1, half.text);
  for (const name of ["code-reviewer", "old-sync", "block-main", "docs/plan.md", "TODO.md", "pr:1|PR #?1\\b"]) assert.match(half.text, new RegExp(name, "i"), `open: ${name}`);

  assert.match(half.text, /lane unit: not approved: node ".*trickster\.js" approve unit/, "a friend reads what to do next");

  assert.match(half.text, /way back: .*step 2, then step 4; then git switch main && git branch -D chore\/trickster-takeover.*\nstill there after that: the plugin \(README step 3.*\.trickster\/.*step 4.*\nto go on: .*audit --check/);

  K.applyRows(p);
  K.prove(p);
  const done = p.audit("--check");
  assert.equal(done.status, 0, done.text);
  assert.match(done.text, /files changed: (\d+), named in the table: \1\b/);
  const warning = `Step 4 deletes your stories. The old plan files hold what stood in them on ${K.AT}, nothing newer.`;
  assert.equal(done.text.split(warning).length - 1, 2, `both ways back say it first:\n${done.text}`);
  assert.match(done.text, /step 2[\s\S]*step 4[\s\S]*git switch main[\s\S]*pull request[\s\S]*branch/i, "before the merge, in this order");
  assert.match(done.text, /steps 1 to 5/i);
  assert.match(done.text, /Before the merge:[\s\S]*Still there after that: the plugin \(README step 3[\s\S]*\.trickster\/[\s\S]*After the merge:/);
  assert.match(done.stdout.trimEnd().split("\n").pop(), /how trickster works for you.*`\/trickster:settings`/i, "a finished take over ends there");
});

test("--check is red and names what was lost: an edited keep file, a gone CLAUDE.md line, a gone hook entry, a deleted file, an uncovered line, a left-over call", LONG, async (t) => {
  const p = K.startBranch(K.grown(t));
  await K.setUp(p);
  K.makeStories(p);
  K.applyRows(p);
  K.prove(p);
  const green = p.audit("--check");
  assert.equal(green.status, 0, green.text);

  K.put(p.main, ".claude/skills/release-notes/SKILL.md", "rewritten\n");
  K.put(p.main, "CLAUDE.md", "# Shop\n\nThe shop sells bikes.\n");
  const settings = JSON.parse(K.read(p.main, ".claude/settings.json"));
  settings.permissions = {};
  K.put(p.main, ".claude/settings.json", JSON.stringify(settings, null, 2));
  p.git("rm", "-q", ".claude/hooks/format.js", ".claude/agents/api-tester.md");
  K.put(p.main, "README.md", "See docs/plan.md.\n");
  K.put(p.main, "run-tests.js", "process.exit(1);\n");
  p.plan.items = p.plan.items.filter((one) => one.lines !== "7-7");
  p.savePlan();
  K.commitAll(p, "losses");
  const red = p.cli(["audit", "--check"], { FAKE_GH_DOWN: "1" });
  assert.equal(red.status, 1, red.text);
  for (const name of [/release-notes/, /CLAUDE\.md/, /settings\.json/, /format\.js/, /api-tester/, /docs\/plan\.md\D*7/, /unit/, /not checked/]) assert.match(red.text, name);
  assert.match(red.text, /note: README\.md:1 still names docs\/plan\.md/);
});

test("a GitHub issue turned into work is open in --check until --stories made its story, once", LONG, (t) => {
  const p = K.grown(t);
  fs.writeFileSync(`${p.ghFile}.issues`, JSON.stringify([{ number: 7, title: "Dark mode" }]));
  K.startBranch(p, { "issue:7": { do: "turn into", why: "still wanted" } });
  K.commitAll(p, "the plan");
  assert.equal(p.cli(["story", "clone", "a"]).status, 0);
  assert.match(p.audit("--check").text, /open: issue:7: no story yet/);
  for (const at of [1, 2]) assert.equal(p.audit("--stories").status, 0, `run ${at}`);
  assert.equal(stories(p).filter((one) => one.title === "Issue #7: Dark mode").length, 1);
  assert.doesNotMatch(p.audit("--check").text, /issue:7/);
});

test("audit shows a CI file's last result on the main branch and, on a later run, the last decision beside its part", T, (t) => {
  const p = K.grown(t);
  fs.writeFileSync(`${p.ghFile}.runs`, JSON.stringify([{ databaseId: 1, conclusion: "failure", path: ".github/workflows/deploy.yml" }]));
  const line = (name) => p.audit().stdout.split(/\r?\n/).find((one) => one.includes(name));
  assert.match(line("deploy.yml"), /last on main: failure/);
  assert.doesNotMatch(line("old-sync"), /last decision/);
  const id = K.partOf(K.parts(p), "old-sync").id;
  K.put(p.main, ".trickster-baselines/takeover.json", JSON.stringify({ parts: [{ id, do: "retire" }] }));
  assert.match(line("old-sync"), /last decision: retire/);
});

test("a project with no origin is told to put it on GitHub, not to check its connection", T, (t) => {
  const p = K.grown(t);
  p.git("remote", "remove", "origin");
  const run = p.audit();
  assert.equal(run.status, 0, run.text);
  assert.match(run.text, /warning: no GitHub origin yet: \/trickster:setup offers to create it/);
  assert.doesNotMatch(run.text, /check the connection/);
});

test("the --plan table names each plan file and each rule line that goes", T, (t) => {
  const p = K.grown(t);
  const found = K.parts(p);
  const file = path.join(p.dir, "plan é.json");
  const rows = { "docs/plan.md": { do: "turn into", why: "items" }, "TODO.md": { do: "turn into", why: "items" } };
  fs.writeFileSync(file, JSON.stringify(K.planFor(p, found, rows, { items: [...K.items(), { file: "CLAUDE.md", lines: "4-4", left: "out of date" }] })));
  const run = p.audit("--plan", file);
  assert.equal(run.status, 0, run.text);
  assert.match(run.stdout, /docs\/plan\.md.*TODO\.md|TODO\.md.*docs\/plan\.md/);
  assert.match(run.stdout, /CLAUDE\.md:4-4 \| line goes \| out of date/);
});
