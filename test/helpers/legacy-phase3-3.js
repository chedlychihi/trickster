// Existing regression cases, loaded by test/story/phase3-stories.test.js.
const { test, assert, fs, path, spawn, spawnSync, ROOT, project, lib, CLI, story, NOW, at, listOf, byId, ok, DAY, FAKE_GH, fakeGh, mergedPr, backlogPrs, ghCalls, watcherPrs } = require("./legacy-phase3-shared");

test("hand-offs: a builder's hand-off checked flag by flag and saved whole; a second replaces it; the session's hand-off keeps its history", (t) => {
  const { writeHandoff, readHandoff, saveSession } = lib("handoffs");
  const p = project(t);
  const dir = path.join(p.main, ".trickster");
  const body = path.join(p.dir, "pr body.md");
  fs.writeFileSync(body, "## What\n");
  const bad = writeHandoff(dir, "1", { status: "OK", branch: "feature/x", worktree: "relative", prBody: body, tests: "29" });
  assert.deepEqual(bad.problems.map((line) => line.split(":")[0]), ["--status", "--tests", "--worktree"]);
  assert.match(writeHandoff(dir, "1", { status: "DONE", branch: "main", worktree: p.wt, prBody: body, tests: "3/3" }).problems[0], /on feature\/x, not main/);
  const saved = writeHandoff(dir, "1", { status: "DONE", branch: "feature/x", worktree: p.wt, prBody: body, tests: "3/3" }, { now: NOW });
  assert.equal(saved.saved, path.join(dir, "handoffs", "1.json"));
  writeHandoff(dir, "1", { status: "DONE_WITH_CONCERNS", branch: "feature/x", worktree: p.wt, prBody: body, tests: "4/4" }, { now: at(5) });
  assert.deepEqual([readHandoff(dir, "1").status, readHandoff(dir, "1").tests], ["DONE_WITH_CONCERNS", "4/4"]);
  assert.equal(readHandoff(dir, "2"), null);
  for (let n = 1; n <= 22; n += 1) saveSession(dir, `hand-off ${n}`, { now: at(n) });
  const session = JSON.parse(fs.readFileSync(path.join(dir, "handoffs", "session.json"), "utf8"));
  assert.equal(session.text, "hand-off 22");
  assert.equal(session.history.length, 20);
  assert.equal(session.history.at(-1).text, "hand-off 21");
  assert.match(saveSession(dir, " ", { now: NOW }).error, /Write the hand-off first/);
});

test("retro lenses: minutes per stage and spec to merge of each merged story; delivery numbers; builders at once", () => {
  const { gatherLifecycle, gatherDelivery, concurrency } = lib("retro-lenses");
  const iso = (minutes) => new Date(at(minutes)).toISOString();
  const stories = [
    { id: 1, stage: "done", closedBy: { by: "merge", pr: 5 }, history: [{ stage: "todo", at: iso(0) }, { stage: "spec", at: iso(10) }, { stage: "building", at: iso(40) }, { stage: "checks", at: iso(100) }, { stage: "done", at: iso(130) }] },
    { id: 2, stage: "building", history: [{ stage: "todo", at: iso(0) }, { stage: "building", at: iso(50) }] },
  ];
  const life = gatherLifecycle(stories, { since: iso(-60) });
  assert.deepEqual(life.merged, [{ id: 1, stages: { spec: 30, building: 60, checks: 30 }, totalMinutes: 120 }]);
  const prs = [{ number: 5, title: "a-1: Cart", base: "dev", mergedAt: iso(130) }, { number: 6, title: "Revert a-1", base: "dev", mergedAt: iso(200) }, { number: 7, title: "Release", base: "main", mergedAt: iso(300) }];
  const delivery = gatherDelivery({ prs, stories, facts: [{ kind: "red", story: "a-2", ts: iso(60) }], since: iso(-60), now: at(24 * 60 - 60), live: "main" });
  assert.equal(delivery.merged, 3);
  assert.equal(delivery.changeFailurePct, 66.7, "a red check and a revert over 3 merged PRs");
  assert.equal(delivery.throughput, 1);
  assert.deepEqual(concurrency([[0, 10], [5, 15], [20, 30]]), { max: 2, avg: 1.2 });
});

test("retro report: exactly 5 findings with evidence and the 5 sections; the trend against the last retro; the page escapes HTML; picks become stories", (t) => {
  const { valid, trend, pageOf, dueTodos, SECTIONS } = lib("retro");
  assert.deepEqual(SECTIONS, ["lifecycle", "parallelism", "kept", "missing", "inconsistencies"]);
  const finding = (n) => ({ id: `f${n}`, title: `Finding <${n}>`, evidence: ["3 red checks"], proposal: `Do thing ${n}`, metric: "redChecks" });
  const sections = Object.fromEntries(SECTIONS.map((name) => [name, [{ line: "none found" }]]));
  assert.equal(valid([1, 2, 3, 4, 5].map(finding), sections), null);
  assert.match(valid([1, 2, 3, 4].map(finding), sections), /exactly 5 findings/);
  assert.match(valid([1, 2, 3, 4, 5].map(finding), { ...sections, kept: [{ line: "the queue" }] }), /Section kept, line 1/);
  assert.deepEqual(trend({ redChecks: 2, throughput: 3, stalls: 1 }, { redChecks: 4, throughput: 3 }), { redChecks: "better", throughput: "same", stalls: "new" });
  const page = pageOf({ date: "2026-11-24", findings: [1, 2, 3, 4, 5].map(finding), sections, numbers: { redChecks: 2 }, trend: { redChecks: "better" } });
  assert.match(page, /Finding &lt;1&gt;/);
  assert.doesNotMatch(page, /Finding <1>/);
  const sunday = Date.parse("2026-11-29T10:00:00");
  const config = { project: { owner: "Someone" }, playbook: {} };
  assert.deepEqual(dueTodos({ now: sunday, items: [], config, user: "someone" }).map((one) => one.title), ["Weekly retro"]);
  assert.deepEqual(dueTodos({ now: sunday, items: [], config, user: "other" }), [], "not the owner's clone");
  assert.deepEqual(dueTodos({ now: sunday, items: [{ title: "Weekly retro", stage: "todo" }], config, user: "someone" }), [], "one open already");
  assert.deepEqual(dueTodos({ now: NOW, items: [], config, user: "someone" }), [], "not a Sunday");
  const p = project(t);
  const run = (...args) => { const done = story(p.wt, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  const findings = path.join(p.dir, "findings.json");
  fs.writeFileSync(findings, JSON.stringify({ findings: [1, 2, 3, 4, 5].map(finding), sections, numbers: { redChecks: 2 } }));
  assert.match(run("retro", "report", "--findings", findings, "--date", "2026-11-24"), /Retro 2026-11-24: 5 findings/);
  const report = path.join(p.main, ".trickster", "retros", "2026-11-24.json");
  assert.match(run("retro", "page", "--report", report), /Report page -> .+retro-2026-11-24\.html/);
  assert.match(run("retro", "pick", "--report", report, "--ids", "f1,f3"), /Story Do thing 1 \(#1\)\nStory Do thing 3 \(#2\)/);
  assert.match(run("show", "2"), /Retro 2026-11-24: Finding <3>/);
});

test("CLI: estimate and plan, the story of a branch, a decision, a round, a hand-off", (t) => {
  const p = project(t);
  const run = (...args) => { const done = story(p.wt, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("add", "Fix the login", "--size", "S", "--branch", "fix/1-fix-the-login");
  assert.match(run("estimate", "1"), /Fix the login \(#1\): .+= 38 min/);
  assert.match(story(p.wt, ["plan", "60"]).stderr, /is gone: trickster story line/); // #1191: the list and its line are the plan
  assert.match(run("of", "--branch", "fix/1-fix-the-login"), /^Fix the login \(#1\)/);
  assert.equal(story(p.wt, ["of", "--branch", "main"]).status, 1);
  assert.match(run("decision", "add", "Keep the cookie", "--why", "old browsers", "--path", "src/session.js"), /Decision 1: Keep the cookie/);
  assert.match(run("decisions", "--path", "src/session.js"), /Keep the cookie/);
  const round = path.join(p.dir, "round.json");
  fs.writeFileSync(round, JSON.stringify({ area: "login", kind: "review", findings: [{ priority: "P2", evidence: "no test for expiry" }] }));
  assert.match(run("round", "add", round), /Round 1 \(login, review\): 1 open, 0 fixed, 0 dropped/);
  assert.match(run("round", "previous", "login"), /Round 1 \(login, review\)[\s\S]*F1 P2 open: no test for expiry/);
  const body = path.join(p.dir, "body.md");
  fs.writeFileSync(body, "x");
  assert.match(run("handoff", "write", "1", "--status", "DONE", "--branch", "feature/x", "--worktree", p.wt, "--pr-body", body, "--tests", "2/2"), /Fix the login \(#1\) hand-off saved/);
  assert.match(run("handoff", "show", "1"), /"tests": "2\/2"/);
  assert.match(run("handoff", "session", "Next: #1's review"), /Session hand-off saved/);
  assert.match(run("handoff", "session"), /Next: Fix the login \(#1\)'s review/);
});

test("review 1: a corrupt list is refused; after explicit deletion, a new story never reuses an id its facts name", (t) => {
  const p = project(t);
  const run = (...args) => { const done = story(p.wt, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("clone", "a");
  run("add", "First");
  run("add", "Second");
  fs.rmSync(path.join(p.main, ".trickster", "stories.json"));
  assert.match(run("add", "Third"), /Added Third \(#3\)/);
  fs.writeFileSync(path.join(p.main, ".trickster", "stories.json"), "{ torn");
  const again = story(p.wt, ["add", "Fourth"]);
  assert.equal(again.status, 1, again.stderr);
  assert.match(again.stderr.trimEnd().split(/\r?\n/).pop(), /^cause: /);
  assert.equal(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"), "{ torn");
  fs.rmSync(path.join(p.main, ".trickster", "stories.json"));
  assert.match(run("add", "Fourth"), /Added Fourth \(#4\)/);
});

test("review 2: a torn last line of the facts log never swallows the next fact", (t) => {
  const { appendFact, readFacts } = lib("facts");
  const p = project(t);
  const file = path.join(p.main, ".trickster", "facts.jsonl");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{"ts":"2026-11-24T10:00:00.000Z","story":"a-1","kind":"built","by":"t","data":{}}\n{"ts":"2026-11-24T10:00:01.000Z","sto');
  appendFact(file, { story: "a-1", kind: "approved", by: "t" }, NOW);
  const { facts, warnings } = readFacts(file);
  assert.deepEqual(facts.map((fact) => fact.kind), ["built", "approved"]);
  assert.equal(warnings.length, 1, "only the torn line is skipped");
});

test("review 3: a deleted or merged-away story leaves a fact; doctor --restore does not bring it back", (t) => {
  const p = project(t);
  const env = fakeGh(p.dir, []);
  const run = (...args) => { const done = spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, env }); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("story", "clone", "a");
  run("story", "add", "Keep");
  run("story", "add", "Delete me");
  run("story", "add", "Merge me");
  // the commands are gone (#1192); a list's old facts about them still replay
  lib("store").openStore(p.main).change((list) => lib("stories").removeStory(list, "2"));
  lib("facts").appendFact(path.join(p.main, ".trickster", "facts.jsonl"), { story: "a-3", kind: "merged-into", by: "you", data: { into: "a-1" } });
  const facts = fs.readFileSync(path.join(p.main, ".trickster", "facts.jsonl"), "utf8");
  assert.match(facts, /"story":"a-2","kind":"removed"/);
  assert.match(facts, /"story":"a-3","kind":"merged-into".+"into":"a-1"/);
  fs.rmSync(path.join(p.main, ".trickster", "stories.json"));
  run("doctor", "--restore");
  const list = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"));
  assert.deepEqual(list.items.map((item) => item.id), [1]);
  assert.equal(list.next, 4);
});

test("review 4: a clone without its letter never takes another clone's PR (b-1) for its own story #1", (t) => {
  const { openStore } = lib("store");
  const { tick } = lib("watcher");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.change((list) => lib("stories").addStory(list, { title: "mine" }, { now: NOW }));
  const done = tick(store, { env: fakeGh(p.dir, [mergedPr(9, "b-1: Theirs", "fix/b-1-theirs")]) });
  assert.equal(done.status, 200, done.error);
  const list = store.read();
  assert.equal(byId(list, 1).stage, "todo");
  assert.deepEqual(list.foreign.map((one) => one.ref), ["b-1"]);
});

test("review 5: a tick whose save is refused keeps its last sync, so the next one tries again", (t) => {
  const { openStore } = lib("store");
  const { tick } = lib("watcher");
  const p = project(t);
  const real = openStore(p.wt, { now: () => NOW });
  real.setClone("b");
  const store = { ...real, change: () => ({ status: 423, error: "stories.json is locked by pid 1" }) };
  const done = tick(store, { env: fakeGh(p.dir, [mergedPr(9, "a-1: Theirs", "feature/a-1-theirs")]) });
  assert.equal(done.status, 423);
  assert.match(done.error, /locked/);
  assert.equal(fs.existsSync(path.join(real.dir, "sync.json")), false);
});

test("review 6, 7: an unreadable last sync bootstraps the newest page and writes a valid last sync", (t) => {
  const { openStore } = lib("store");
  const { tick } = lib("watcher");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.setClone("a");
  const sync = path.join(store.dir, "sync.json");
  fs.mkdirSync(store.dir, { recursive: true });
  fs.writeFileSync(sync, JSON.stringify({ lastSync: "not a date" }));
  const many = Array.from({ length: 200 }, (_, at) => ({ number: at + 1, state: "CLOSED", title: "x", headRefName: `chore/x${at}`, closedAt: new Date().toISOString() }));
  const done = tick(store, { env: fakeGh(p.dir, many) });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.warning, undefined);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
  const calls = fs.readFileSync(path.join(p.dir, "prs.json.calls"), "utf8");
  assert.doesNotMatch(calls, /--search/, "an unreadable last sync asks for everything");
  const ok = tick(store, { env: fakeGh(p.dir, []) });
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
});

test("watcher backlog: first run with 450 closed PRs records only the newest 200 and writes lastSync", (t) => {
  const p = project(t);
  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const env = fakeGh(p.dir, backlogPrs(450));
  const done = lib("watcher").tick(store, { env });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.recorded, 200);
  assert.deepEqual(watcherPrs(store), Array.from({ length: 200 }, (_, i) => i + 251));
  assert.equal(done.warning, undefined);
  assert.equal(JSON.parse(fs.readFileSync(path.join(store.dir, "sync.json"), "utf8")).lastSync, new Date(NOW).toISOString());
  assert.equal(ghCalls(env).length, 1, "bootstrap intentionally reads one page");
});

test("watcher backlog: 450 PRs since lastSync are all recorded once, then lastSync advances", (t) => {
  const p = project(t);
  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const sync = path.join(store.dir, "sync.json");
  fs.writeFileSync(sync, JSON.stringify({ lastSync: new Date(NOW - 8 * 86400000).toISOString(), keep: "metadata" }));
  const prs = backlogPrs(450);
  const tooOld = { ...prs[0], number: 999, closedAt: "2026-10-01T00:00:00.000Z" };
  const env = fakeGh(p.dir, [...prs, tooOld]);
  const done = lib("watcher").tick(store, { env });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.warning, undefined);
  assert.equal(done.recorded, 450);
  assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
  assert.deepEqual(JSON.parse(fs.readFileSync(sync, "utf8")), { lastSync: new Date(NOW).toISOString(), keep: "metadata" });
  assert.ok(ghCalls(env).length >= 3, "reads beyond the newest 200");
  assert.ok(ghCalls(env).every((args) => args[args.indexOf("--json") + 1].split(",").includes("closedAt")), "closure times are requested from GitHub");
  const again = lib("watcher").tick(store, { env });
  assert.equal(again.status, 200, again.error);
  assert.equal(again.recorded, 0);
  assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
});

