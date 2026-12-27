// Journey light-weight (docs/specs/keep-light.md, values 1, 2 and 10, #1175): the Weight test. Work is counted (git starts, clones,
// bytes, files read), never seconds. The fixture: 100 open and 1,000 done stories, 20,000 facts, 60 check records of 100 KB,
// 5 branches with specs and one without, 2 finished Codex jobs and a third without the saved answer. The two rows about
// archived stories are in test/story/light-archive.test.js.
const { counted } = require("../helpers/git-count"); // first: it wraps child_process before anything takes its functions
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig } = require("../helpers/project");
const { lib, serve, ask, json } = require("../helpers/dashboard-live");
const { fixture: codexFixture } = require("../helpers/codex");
const { addDone } = require("../helpers/light");
const { gitPrint } = require("../../scripts/codex/tree");
const { writeText } = require("../../scripts/lib/artifacts");

const OPEN = 100;
const WITH_SPEC = [1, 2, 3, 4, 5], PLAIN_BRANCH = 6, JOBS = { changed: 7, unchanged: 8, unsaved: 9 };
const branchOf = (id) => `feature/a-${id}-work`;
const put = (file, body) => writeText(file, body); // by rename, as the product writes records (#1412)
const rename = (store, title) => {
  const result = store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === 50 ? { ...one, title } : one)) } }), { why: "fixture" });
  assert.equal(result.status, 200, JSON.stringify(result.error));
};

/** A project with `done` finished stories beside the 100 open ones; `git` adds the branches and the Codex jobs */
function weight(t, { done = 1000, git = false, records = 60, facts = 20000 } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, branches: { base: "main" }, codex: { enabled: true } }) });
  const store = lib("story", "store.js").openStore(where.main);
  const { addStory } = lib("story", "stories.js");
  const made = store.change((list) => {
    let next = list;
    for (let n = 1; n <= OPEN; n++) next = addStory(next, { title: `Open story ${n} with a title of the usual length`, details: "What it is for, and why it matters now.", doneWhen: ["x"], kind: n % 2 ? "feature" : "fix" }, { by: "you" }).list;
    return { status: 200, list: { ...next, items: next.items.map((one) => (git && one.id <= PLAIN_BRANCH ? { ...one, link: { branch: branchOf(one.id) } } : one)) } };
  }, { placement: { agent: false } });
  assert.equal(made.status, 200, JSON.stringify(made.error));
  addDone(store, done);
  const at = Date.now(), ref = (id) => (store.clone() ? `${store.clone()}-${id}` : String(id));
  fs.writeFileSync(store.factsFile, Array.from({ length: facts }, (_, n) => `${JSON.stringify({ ts: new Date(at - (facts - n) * 1000).toISOString(), story: ref(1 + (n % OPEN)), kind: n % 2 ? "agent-stopped" : "agent-started", by: "claude", data: { role: "builder" } })}\n`).join(""));
  for (let n = 0; n < records; n++) {
    put(path.join(store.dir, "checks", `${1000 + n}-run.json`), JSON.stringify({ at: new Date(at - (records - n) * 60000).toISOString(), branch: branchOf(1 + (n % 5)), story: 1 + (n % 5),
      lanes: [{ name: "unit", status: "green", seconds: 4, output: "o".repeat(60000), attempts: [{ output: "a".repeat(40000) }] }] }));
  }
  const out = { ...where, store };
  if (git) branches(out);
  return out;
}

/** Five branches with a spec each, one without, and the three finished Codex jobs */
function branches(where) {
  const commit = (branch, file, body) => {
    where.git("switch", "-q", "-c", branch, "main");
    put(path.join(where.main, file), body);
    where.git("add", "--", file);
    where.git("commit", "-qm", branch);
    where.git("switch", "-q", "main");
  };
  where.git("branch", "-M", "main");
  for (const id of WITH_SPEC) commit(branchOf(id), `docs/specs/s${id}.md`, `# Feature spec: s (#${id})\n\n## Touches\n\n- \`scripts/s${id}.js\`\n`);
  commit(branchOf(PLAIN_BRANCH), "plain.txt", "no spec here\n");
  const base = where.git("rev-parse", "main").trim();
  for (const [name, id] of Object.entries(JOBS)) {
    const worktree = path.join(where.dir, `job ${name} é`);
    where.git("clone", "-q", "--no-hardlinks", where.main, worktree);
    if (name !== "unchanged") put(path.join(worktree, "job.txt"), "the job's change\n");
    put(path.join(where.store.dir, "codex", `${id}.json`), JSON.stringify({ id, branch: branchOf(id), base, worktree, gitPrint: gitPrint(worktree), state: "done",
      startedAt: "2026-12-01T10:00:00.000Z", finishedAt: "2026-12-01T10:30:00.000Z", ...(name === "unsaved" ? {} : { changed: name === "changed" }) }));
  }
}

/** What GET /api/state works out, in this process, so its git starts are counted */
function draw(where) {
  const { readState } = lib("dashboard", "data.js"), rows = lib("dashboard", "rows.js"), { newState } = lib("dashboard", "numbers.js");
  const { boardExtras } = lib("dashboard", "new", "state.js");
  const state = readState(where.main);
  const registry = lib("dashboard", "registry.js").loadRegistry(where.main, state.config);
  return boardExtras(state, registry, newState(state, rows.stateData(state, new Date().toISOString())));
}
const work = (starts) => {
  const of = (word, about = "") => starts.filter((args) => args.includes(word) && args.join(" ").includes(about)).length;
  return { listings: of("for-each-ref", "refs/heads"), searches: of("grep", "docs/specs"), reads: of("show", "docs/specs") + of("cat-file"), clones: of("clone") };
};
const codexRows = (data) => data.status.needsList.filter((one) => one.kind === "codex").map((one) => one.id).sort((a, b) => a - b);

test("the first read lists and reads no spec (the To do order is the list's, #965) and clones only the job without a saved answer; a change starts nothing", { timeout: 120000 }, (t) => {
  const where = weight(t, { done: 20, git: true, records: 0, facts: 200 });
  const at = Date.now();
  t.mock.method(Date, "now", () => at); // a loaded PC must not spend the planner's 2 s git budget: the counts are of work, never of time
  const first = counted(() => draw(where));
  assert.deepEqual(codexRows(first.value), [JOBS.changed, JOBS.unsaved], "Needs: the jobs with changes");
  assert.deepEqual(work(first.starts), { listings: 0, searches: 0, reads: 0, clones: 1 }, "the board reads no spec branch");

  rename(where.store, "Renamed");
  const second = counted(() => draw(where));
  assert.deepEqual(work(second.starts), { listings: 0, searches: 0, reads: 0, clones: 0 }, "nothing new");
  const todo = (data) => Object.entries(data.views).filter(([, one]) => one.stage === "todo").map(([id, one]) => [id, one.group, one.place]);
  assert.deepEqual([todo(second.value), codexRows(second.value)], [todo(first.value), codexRows(first.value)], "To do order and Needs as before");

  where.git("switch", "-q", branchOf(1));
  put(path.join(where.main, "docs/specs/s1.md"), "# Feature spec: s (#1)\n\n## Touches\n\n- `scripts/other.js`\n");
  where.git("commit", "-qam", "the spec changes");
  where.git("switch", "-q", "main");
  rename(where.store, "Renamed again");
  const third = counted(() => draw(where));
  assert.deepEqual(work(third.starts), { listings: 0, searches: 0, reads: 0, clones: 0 }, "a commit to a spec is not the board's to read");
});

test("/api/state is at most 120 KB, and one /api/done answer at most 30 KB", { timeout: 120000 }, async (t) => {
  const where = weight(t);
  const dashboard = await serve(t, where.main);
  const state = await ask(dashboard, "/api/state");
  assert.equal(state.status, 200);
  assert.ok(Buffer.byteLength(state.body) <= 120 * 1024, `/api/state: ${Math.round(Buffer.byteLength(state.body) / 1024)} KB`);
  const done = await ask(dashboard, "/api/done?list=closed&since=0"); // the fixture's finished stories were closed without a merge (#1194)
  assert.equal(done.status, 200);
  assert.equal(json(done).rows.length, 20);
  assert.ok(Buffer.byteLength(done.body) <= 30 * 1024, `/api/done: ${Math.round(Buffer.byteLength(done.body) / 1024)} KB`);
});

test("1,000 more finished stories add at most 1 KB to /api/state", { timeout: 120000 }, async (t) => {
  const where = weight(t, { records: 0, facts: 200 });
  const dashboard = await serve(t, where.main);
  const size = async () => Buffer.byteLength((await ask(dashboard, "/api/state")).body);
  const before = await size();
  addDone(where.store, 1000, { age: 2000 * 60000 });
  const grew = (await size()) - before;
  assert.ok(grew <= 1024, `${grew} bytes more`);
});

test("unchanged check records are not read again for the next state or its version, and a changed one moves the version", { timeout: 120000 }, (t) => {
  const where = weight(t, { done: 5, facts: 200 });
  const { readState } = lib("dashboard", "data.js"), { versionIn } = lib("dashboard", "state-cache.js");
  const version = () => versionIn({ ...readState(where.main), drawn: new Map() });
  const first = version();
  const read = fs.readFileSync;
  let bytes = 0;
  fs.readFileSync = function counting(file, ...rest) {
    const got = read.call(this, file, ...rest);
    if (/[\\/]checks[\\/][^\\/]+\.json$/.test(String(file))) bytes += got.length;
    return got;
  };
  t.after(() => { fs.readFileSync = read; });
  assert.equal(version(), first);
  fs.readFileSync = read;
  assert.equal(bytes, 0, "bytes read from unchanged check records");
  put(path.join(where.store.dir, "checks", "1000-run.json"), JSON.stringify({ at: new Date().toISOString(), lanes: [{ name: "unit", status: "red" }] }));
  assert.notEqual(version(), first);
});

test("a kept check record drops the attempts and the output of parts that are not red", { timeout: 120000 }, (t) => {
  const where = weight(t, { done: 0, records: 0, facts: 0 });
  put(path.join(where.store.dir, "checks", "1000-run.json"), JSON.stringify({ at: new Date().toISOString(),
    lanes: [{ name: "unit", status: "green", output: "long", attempts: [{ output: "long" }] }, { name: "docs", status: "red", output: "why it failed", attempts: [{ output: "long" }] }] }));
  const [run] = lib("lib", "check-runs.js").readChecks(where.store.dir);
  assert.deepEqual(run.lanes, [{ name: "unit", status: "green" }, { name: "docs", status: "red", output: "why it failed" }]);
});

test("a search that failed is run again; its later answer, and 'no match', are kept for the commit", { timeout: 120000 }, (t) => {
  const where = weight(t, { done: 0, records: 0, facts: 0 });
  branches(where);
  const { specSources, runGit } = lib("story", "specs.js");
  const items = [{ id: 1, title: "With", stage: "todo", link: { branch: branchOf(1) } }, { id: 6, title: "Without", stage: "todo", link: { branch: branchOf(PLAIN_BRANCH) } }];
  let broken = true, searches = 0;
  const git = (args, options) => {
    if (args.includes("grep")) {
      searches += 1;
      if (broken && args.includes(branchOf(1))) return { status: 2, stdout: "", stderr: "fatal: unable to read tree" };
    }
    return runGit(args, options);
  };
  const look = () => { searches = 0; const found = specSources(where.store, items, { git }); return { specs: found.get(1).specs, searches }; };
  assert.deepEqual(look(), { specs: [], searches: 2 });
  broken = false;
  assert.deepEqual(look(), { specs: ["docs/specs/s1.md"], searches: 1 }, "only the failed one again");
  assert.deepEqual(look(), { specs: ["docs/specs/s1.md"], searches: 0 });
});

/** A fake Codex that writes its report; `act` runs first, in the job's clone */
function codexThat(t, act = "") {
  const p = codexFixture(t);
  fs.writeFileSync(path.join(p.bin, "codex"), `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\nprocess.stdin.on('end', () => {\n ${act}\n fs.writeFileSync(args[args.indexOf('-o') + 1], 'DONE 1/1');\n});\n`);
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, ran.stderr + ran.stdout);
  return JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8"));
}

test("a finished Codex job saves whether it changed anything", { timeout: 120000 }, (t) => {
  const job = codexThat(t, "fs.writeFileSync('value.js', 'module.exports = 42;\\n');");
  assert.deepEqual([job.state, job.changed], ["done", true]);
});

test("a finished job with no change saves that; one whose changes cannot be read saves no answer", { timeout: 120000 }, (t) => {
  const none = codexThat(t);
  assert.deepEqual([none.state, none.changed], ["done", false]);
  const tampered = codexThat(t, "require('node:child_process').execFileSync('git', ['config', 'x.y', 'z']);");
  assert.deepEqual([tampered.state, "changed" in tampered], ["done", false], "the diff is refused: Needs still reads this job");
});

test("a tick on an unchanged state costs the same with 20 and 200 records: one look per report, no git start", { timeout: 120000 }, (t) => {
  const where = weight(t, { done: 0, records: 0, facts: 0 });
  const { readState } = lib("dashboard", "data.js"), { createStateCache } = lib("dashboard", "state-cache.js");
  for (const name of ["one", "two", "three"]) put(path.join(where.main, ".trickster", "handoffs", `${name}.md`), "# Report\n");
  let at = Date.now(), built = 0;
  t.mock.method(Date, "now", () => at); // the clock moves instead of a wait
  const cache = createStateCache({ root: where.main, now: () => at, build: () => { built += 1; return readState(where.main); } });
  const tick = () => { at += 5000; return cache.get({ timer: true }); };
  const costWith = (from, to) => {
    for (let n = from; n < to; n++) {
      const folder = ["checks", "codex", "cards", "handoffs"][n % 4];
      put(path.join(where.store.dir, folder, folder === "checks" ? `${1000 + n}-run.json` : `${n + 1}.json`), JSON.stringify({ id: n + 1, state: "done", at: new Date(at).toISOString(), lanes: [] }));
    }
    cache.drop();
    cache.get();
    tick(); // the first tick may still fill what is kept
    built = 0;
    const stat = fs.statSync, lstat = fs.lstatSync;
    let stats = 0, reports = 0;
    fs.statSync = (...args) => { stats += 1; return stat(...args); };
    fs.lstatSync = (file, ...rest) => { if (/\.md$/.test(String(file))) reports += 1; return lstat(file, ...rest); };
    let starts;
    try { starts = counted(tick).starts; } finally { fs.statSync = stat; fs.lstatSync = lstat; }
    assert.equal(built, 0, "nothing changed: no rebuild");
    return { stats, reports, starts };
  };
  const small = costWith(0, 20), large = costWith(20, 200);
  assert.deepEqual({ moreStats: large.stats - small.stats, reports: large.reports, git: large.starts }, { moreStats: 0, reports: 3, git: [] });
});

test("one Plan rebuild reads the story list, the facts and the check records no extra time", { timeout: 120000 }, (t) => {
  const where = weight(t, { done: 5, records: 3, facts: 200 });
  const { readState } = lib("dashboard", "data.js"), { planData } = lib("dashboard", "status-band.js");
  const state = readState(where.main);
  const read = fs.readFileSync, list = fs.readdirSync;
  const reads = { stories: 0, facts: 0, checks: 0 };
  const note = (target) => {
    const file = String(target);
    if (/[\\/]stories\.json$/.test(file)) reads.stories += 1;
    if (/[\\/]facts\.jsonl$/.test(file)) reads.facts += 1;
    if (/[\\/]checks([\\/][^\\/]+\.json)?$/.test(file)) reads.checks += 1; // a listing of the folder reads the records too
  };
  fs.readFileSync = (file, ...rest) => { note(file); return read(file, ...rest); };
  fs.readdirSync = (folder, ...rest) => { note(folder); return list(folder, ...rest); };
  try { planData(state); } finally { fs.readFileSync = read; fs.readdirSync = list; }
  assert.deepEqual(reads, { stories: 0, facts: 0, checks: 0 });
});
