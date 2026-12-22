// Existing regression cases, loaded by test/story/phase3-stories.test.js.
const { test, assert, fs, path, spawn, spawnSync, ROOT, project, lib, CLI, story, NOW, at, listOf, byId, ok, DAY, FAKE_GH, fakeGh, mergedPr, backlogPrs, ghCalls, watcherPrs } = require("./legacy-phase3-shared");

test("watcher backlog: a capped walk resumes older pages next tick and does not skip new arrivals", (t) => {
  const p = project(t);
  let now = NOW;
  const store = lib("store").openStore(p.wt, { now: () => now });
  store.setClone("b");
  const sync = path.join(store.dir, "sync.json");
  const lastSync = new Date(NOW - 8 * 86400000).toISOString();
  fs.writeFileSync(sync, JSON.stringify({ lastSync }));
  const prs = backlogPrs(4050);
  const env = fakeGh(p.dir, prs);
  const first = lib("watcher").tick(store, { env });
  assert.equal(first.status, 200, first.error);
  assert.ok(first.warning, "the walk is bounded");
  assert.ok(ghCalls(env).length <= 20, "at most 20 pages in a tick");
  assert.ok(first.recorded > 0 && first.recorded < prs.length);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, lastSync, "the oldest gap is still unread");
  now += 2 * 86400000;
  const arrival = { ...backlogPrs(1)[0], number: 4051, closedAt: new Date(NOW + 60000).toISOString(), mergedAt: new Date(NOW + 60000).toISOString() };
  fs.writeFileSync(env.FAKE_GH_FILE, JSON.stringify([...prs, arrival]));
  const second = lib("watcher").tick(store, { env });
  assert.equal(second.status, 200, second.error);
  assert.equal(second.warning, undefined, "the next tick reaches the oldest gap");
  assert.deepEqual(watcherPrs(store).filter((pr) => pr !== arrival.number), prs.map((pr) => pr.number));
  const third = lib("watcher").tick(store, { env });
  assert.equal(third.status, 200, third.error);
  assert.deepEqual(watcherPrs(store), [...prs.map((pr) => pr.number), arrival.number]);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(now).toISOString());
});

test("watcher backlog: 450 PRs sharing a closure timestamp are recorded once across overlapping pages", (t) => {
  const p = project(t);
  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const sync = path.join(store.dir, "sync.json");
  fs.writeFileSync(sync, JSON.stringify({ lastSync: new Date(NOW - 8 * 86400000).toISOString() }));
  const closedAt = new Date(NOW - 60000).toISOString();
  const prs = backlogPrs(450).map((pr) => ({ ...pr, closedAt }));
  const env = fakeGh(p.dir, prs);
  const done = lib("watcher").tick(store, { env });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.warning, undefined);
  assert.equal(done.recorded, 450);
  assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
});

// merged and closed facts are appended inside `change` (#1111), so a refused write is a refused change
for (const method of ["change", "reconcile"]) {
  test(`watcher backlog: a refused ${method} leaves lastSync untouched and retries without duplicate facts`, (t) => {
    const p = project(t);
    const store = lib("store").openStore(p.wt, { now: () => NOW });
    store.setClone("b");
    const sync = path.join(store.dir, "sync.json");
    const before = JSON.stringify({ lastSync: new Date(NOW - 8 * 86400000).toISOString() });
    fs.writeFileSync(sync, before);
    const prs = backlogPrs(450);
    const env = fakeGh(p.dir, prs);
    let calls = 0;
    const refused = { ...store, [method]: (...args) => ++calls === 1 ? { status: 423, error: "refused test write" } : store[method](...args) };
    const done = lib("watcher").tick(refused, { env });
    assert.equal(done.status, 423);
    assert.match(done.error, /refused test write/);
    assert.equal(fs.readFileSync(sync, "utf8"), before);
    const retry = lib("watcher").tick(store, { env });
    assert.equal(retry.status, 200, retry.error);
    assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
    assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
  });
}

test("review 8: a forced fact names a real stage, a PR number and an agent", (t) => {
  const { openStore } = lib("store");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.change((list) => lib("stories").addStory(list, { title: "x" }, { now: NOW }));
  const forced = (fields) => store.record({ story: "1", kind: "forced", data: { fields, reason: "test" } });
  assert.match(forced({ stage: "shipping" }).error, /stage is one of/);
  assert.match(forced({ pr: "abc" }).error, /PR is its number/);
  assert.match(forced({ color: "red" }).error, /stage, agent or pr/);
  assert.equal(forced({ stage: "merge", pr: 12, agent: "builder" }).status, 200);
  const item = byId(store.read(), 1); // the stage is derived since #438: a forced stage moves nothing, the PR and the agent are set
  assert.deepEqual([item.stage, item.link.pr, item.agent], ["todo", 12, "builder"]);
});

test("review 10: a bad config is one line and exit 1, never a stack", (t) => {
  const p = project(t, { config: JSON.stringify({ version: 1, trickster: "0.1.0", nope: 1 }) });
  const run = story(p.main, ["list"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /nope: unknown key/);
  assert.doesNotMatch(run.stderr, /\n\s+at /);
});

test("review 11: an echo in front never hides a chained PR merge", () => {
  const { stateChange } = require(path.join(ROOT, "scripts", "hooks", "story-state.js"));
  assert.equal(stateChange("echo merging && gh pr merge 12"), "a PR merged");
  assert.equal(stateChange("echo hi; git worktree add ../w"), "a branch made");
  assert.equal(stateChange("echo gh pr merge 12"), null);
});

test("review 12: lead time from each merged PR's first commit (else its opening), never always 0", () => {
  const { gatherDelivery } = lib("retro-lenses");
  const iso = (minutes) => new Date(at(minutes)).toISOString();
  const prs = [{ number: 5, title: "a-1: x", base: "dev", createdAt: iso(0), mergedAt: iso(60) }, { number: 6, title: "a-2: y", base: "dev", firstCommitAt: iso(0), createdAt: iso(50), mergedAt: iso(120) }];
  assert.deepEqual(gatherDelivery({ prs, stories: [], facts: [], since: iso(-10), now: at(200) }).lead, { median: 90, p90: 120 });
});

test("review 12: retro gather asks GitHub for each PR's opening time", (t) => {
  const p = project(t);
  const env = fakeGh(p.dir, [{ number: 5, state: "MERGED", title: "x", headRefName: "fix/x", baseRefName: "main", createdAt: new Date(Date.now() - 3600e3).toISOString(), mergedAt: new Date().toISOString() }]);
  const done = spawnSync(process.execPath, [CLI, "story", "retro", "gather"], { cwd: p.wt, encoding: "utf8", windowsHide: true, env });
  assert.equal(done.status, 0, done.stderr);
  assert.match(fs.readFileSync(path.join(p.dir, "prs.json.calls"), "utf8"), /createdAt/);
  const gathered = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "retros", "gathered.json"), "utf8"));
  assert.equal(gathered.numbers.leadMedian, 60);
});

test("review 13: a report's finding ids are unique", () => {
  const { valid, SECTIONS } = lib("retro");
  const sections = Object.fromEntries(SECTIONS.map((name) => [name, [{ line: "none found" }]]));
  const finding = (id) => ({ id, title: "t", evidence: ["e"], proposal: "p" });
  assert.match(valid(["f1", "f2", "f2", "f4", "f5"].map(finding), sections), /finding ids are unique/i);
});

test("the story check in a clone with no letter: another clone's branch (b-1) is never its #1", () => {
  const { storyFor } = lib("check-story");
  const list = listOf({ title: "mine" });
  assert.equal(storyFor(list.items, { branch: "fix/b-1-theirs" }, null), null);
});

test("tiny route: tests-written --by builder is recorded on a tiny-route story, and on the normal route (the small route since #438)", (t) => {
  const p = project(t);
  const card = path.join(p.dir, "card.md");
  fs.writeFileSync(card, ["Problem", "Files", "Build", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"]
    .map((name) => `## ${name}\n- \`docs/cart.md\`\n`).join("\n"));
  for (const title of ["Fix the cart total", "Fix the cart badge"]) assert.equal(story(p.main, ["add", title, "--kind", "fix", "--size", "S"]).status, 0);
  const tiny = story(p.main, ["card", "save", "1", card]);
  assert.equal(tiny.status, 0, tiny.stderr);
  const data = JSON.stringify({ branch: "fix/cart", commit: "abc1234", failing: 2 });
  const written = () => fs.readFileSync(path.join(p.main, ".trickster", "facts.jsonl"), "utf8").trim().split("\n")
    .map((line) => JSON.parse(line)).filter((fact) => fact.kind === "tests-written").map((fact) => [String(fact.story).replace(/^\w+-/, ""), fact.by]);
  const builder = story(p.main, ["fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", data]);
  assert.equal(builder.status, 0, builder.stderr);
  // the normal route is the small route since #438 (the builder writes the failing tests first): its builder records tests-written too
  const normal = story(p.main, ["fact", "2", "tests-written", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", data]);
  assert.equal(normal.status, 0, normal.stderr);
  assert.deepEqual(written(), [["1", "builder"], ["2", "builder"]]);
  assert.equal(story(p.main, ["fact", "2", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", data]).status, 0, "the test-writer as today");
});

