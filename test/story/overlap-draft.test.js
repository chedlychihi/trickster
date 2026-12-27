// Story #1367 (docs/specs/draft-no-block.md): a story with nothing built warns and refuses no other story. Rule tests on
// scan, startCheck and undeclaredChanges with a small store and a fake git and gh, then one real journey.
// Assumed: every git read about the other story (diff, worktree list, status, remote) goes through the `git` option.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { scan, startCheck, undeclaredChanges } = require("../../scripts/story/overlap");
const Cards = require("../../scripts/story/cards");
const { cardText } = require("../helpers/planner-specs");
const { parallel, put } = require("../helpers/parallel-builds");

const T = { timeout: 120000 };
const specOf = (id, files) => ["<!-- template: spec v4 -->", `# Spec: draft é (story #${id})`, "", "## Touches", "", ...files.map((file) => `- \`${file}\``), "", "## Test plan", "", "- none", ""].join("\n");
const warningOf = (id, file) => `#${id} has nothing built and declares ${file}; it must look again before it starts`;
// the CLI puts the title in front of a story number
const shown = (id, file) => new RegExp(`^Warning: [^\\n]*#${id}\\)? has nothing built and declares ${file.replace(".", "\\.")}; it must look again before it starts$`);
const ok = (stdout = "") => ({ status: 0, stdout, stderr: "" });
const failed = { status: 128, stdout: "", stderr: "fatal: no" };
const gitStatus = (args, entries) => ok(entries.map(([code, file, from]) => (args.includes("-z")
  ? `${code} ${file}\0${from ? `${from}\0` : ""}` : `${code} ${from ? `${from} -> ` : ""}${file}\n`)).join(""));

/**
 * The checking story #9 (no branch) beside the drafts `others`, one per story: { files, branch, changed, status, freed, card, remoteOnly, noTree, pushed (files origin/<branch> changes) }.
 * fail: git subcommands that fail; origin: false means no `origin` remote; prs: what gh answers (null: unread).
 */
function scene(t, others, { fail = [], origin = true, prs = new Map(), kind = "chore", answer } = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "draft é ")));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch {} });
  const stories = others.map((one, at) => ({ id: at + 1, files: ["src/a.js"], branch: `feature/a-${at + 1}-draft`, ...one }));
  const items = [...stories.map((one) => ({ id: one.id, title: `Draft ${one.id}`, kind: "chore", stage: "spec", link: { branch: one.branch }, ...(one.freed ? { freed: { at: "2026-12-01", why: "x" } } : {}) })),
    { id: 9, title: "The built one", kind, stage: "building" }];
  const store = { root, dir: path.join(root, "state"), config: { branches: { base: "main" }, planner: {} }, read: () => ({ items }) };
  const save = (id, ...files) => Cards.saveCard(store.dir, id, cardText(...files), { for: "either", now: Date.now() });
  const tree = (one) => path.join(root, `tree ${one.id} ü`);
  for (const one of stories) { fs.mkdirSync(tree(one)); if (one.card) save(one.id, ...one.files); }
  const byRef = (ref) => stories.find((one) => ref === one.branch || ref === `origin/${one.branch}`);
  const asked = [], calls = [];
  const git = (args, { cwd } = {}) => {
    let at = 0, dir = cwd;
    while (["-c", "-C", "--no-optional-locks"].includes(args[at])) { if (args[at] === "-C") dir = args[at + 1]; at += args[at].startsWith("--") ? 1 : 2; }
    const [command, ...rest] = args.slice(at);
    asked.push(command);
    calls.push(args);
    const said = answer?.(command, args);
    if (said) return said;
    if (fail.includes(command)) return failed;
    if (command === "for-each-ref") return ok(["main 1", ...stories.flatMap((one) => [`${one.remoteOnly ? "origin/" : ""}${one.branch} 2`, ...(one.pushed ? [`origin/${one.branch} 3`] : [])])].join("\n"));
    if (command === "grep") {
      const ref = rest.at(-3), one = byRef(ref);
      return one ? ok(`${ref}:docs/specs/d${one.id}.md\x001\x00# Spec: draft é (story #${one.id})\n`) : { ...failed, status: 1 };
    }
    if (command === "show") { const one = byRef(rest.at(-1).split(":")[0]); return one ? ok(specOf(one.id, one.files)) : failed; }
    if (command === "diff") {
      const one = byRef(rest.at(-1).split("...")[1]);
      const copy = rest.at(-1).includes("...origin/") && one?.pushed;
      if (!one || copy === "unread") return failed;
      const list = copy || one.changed || [`docs/specs/d${one.id}.md`, `test/d${one.id}.test.js`];
      // a move is [from, to]: git names only `to` without --no-renames
      return ok(list.flatMap((name) => (Array.isArray(name) && !rest.includes("--no-renames") ? name.slice(1) : name)).join("\n"));
    }
    if (command === "worktree") {
      return ok([`worktree ${root}\nHEAD 1\nbranch refs/heads/main\n`, ...stories.filter((one) => !one.noTree && !one.remoteOnly)
        .map((one) => `worktree ${tree(one)}\nHEAD 2\nbranch refs/heads/${one.branch}\n`)].join("\n"));
    }
    if (command === "status") {
      const one = stories.find((each) => fs.realpathSync.native(dir) === tree(each));
      return one ? gitStatus(args, one.status || []) : failed;
    }
    if (command === "remote") return rest[0] === "get-url" ? (origin ? ok("x\n") : failed) : ok(origin ? "origin\n" : "");
    if (command === "config") return origin ? ok("x\n") : { ...failed, status: 1 };
    return failed;
  };
  const options = { git, readOnly: true, ...(prs ? { prs } : { prsUnread: true }) };
  return { store, save, asked, calls, options, check: (id = 9, files = ["src/a.js"]) => startCheck(store, id, files, options) };
}
const warned = (result, file = "src/a.js") => {
  assert.deepEqual(result.refuse, []);
  assert.deepEqual(result.warn, [`Warning: ${warningOf(1, file)}`]);
};
const refused = (result) => {
  assert.ok(result.refuse.includes("refused: #1 declares src/a.js"), JSON.stringify(result));
  assert.ok(!result.warn.some((line) => /nothing built/.test(line)), JSON.stringify(result));
};
const PR = (state) => new Map([["feature/a-1-draft", { base: "main", state }]]);

for (const [name, one, world] of [
  ["spec and tests committed, no card", {}],
  ["no worktree", { noTree: true }],
  ["only spec and test files on origin's copy of the branch", { pushed: ["docs/specs/d1.md", "test/more.test.js"] }],
  ["only spec and test files uncommitted", { status: [["??", "docs/specs/n.md"], [" M", "test/a.test.js"], ["R ", "test/b.js", "test/a.js"]] }],
  ["no origin remote, so no pull request", {}, { origin: false, prs: null }],
  ["an old card and the freed mark", { card: true, freed: true }],
]) {
  test(`a draft with ${name} warns and does not refuse`, T, (t) => warned(scene(t, [one], world).check()));
}

for (const [name, one, world] of [
  ["a saved card", { card: true }],
  ["committed code", { changed: ["docs/specs/d1.md", "src/a.js"] }],
  ["uncommitted code", { status: [["??", "src/new é.js"]] }],
  ["an uncommitted rename from code to test", { status: [["R ", "test/a.js", "src/a.js"]] }],
  ["a branch only on origin", { remoteOnly: true }],
  ["code only on origin's copy of the branch", { pushed: ["docs/specs/d1.md", "src/a.js"] }],
  ["an unread diff of origin's copy", { pushed: "unread" }],
  ["a committed move of code into test/", { changed: ["docs/specs/d1.md", ["src/a.js", "test/a.js"]] }],
  ["an open pull request", {}, { prs: PR("OPEN") }],
  ["an origin that gh cannot read", {}, { prs: null }],
  ["a failed git worktree list", {}, { fail: ["worktree"] }],
  ["a failed git status", {}, { fail: ["status"] }],
  ["a diff git cannot run", {}, { fail: ["diff"] }],
  ["the freed mark and code on its branch", { card: true, freed: true, changed: ["src/a.js"] }],
]) {
  test(`guard: a story with ${name} still refuses`, T, (t) => refused(scene(t, [one], world).check()));
}

test("git status in another story's worktree takes no index lock", T, (t) => {
  const s = scene(t, [{}]);
  warned(s.check());
  const status = s.calls.filter((args) => args.includes("status"));
  assert.equal(status.length, 1);
  assert.equal(status[0][status[0].indexOf("status") - 1], "--no-optional-locks", status[0].join(" "));
});

for (const state of ["MERGED", "CLOSED"]) {
  test(`guard: a draft whose pull request is ${state.toLowerCase()} gives neither a refusal nor a warning`, T, (t) => {
    const result = scene(t, [{}], { prs: PR(state) }).check();
    assert.deepEqual([result.refuse, result.warn], [[], []]);
  });
}

test("scan lists a draft in drafts, not in hits, the freed one too", T, (t) => {
  const s = scene(t, [{}, { card: true, freed: true }]);
  const found = scan(s.store, 9, ["src/a.js"], s.options);
  assert.deepEqual(found.hits, []);
  assert.deepEqual([...new Set(found.drafts?.map((hit) => hit.other))], [1, 2]);
});

test("of two drafts neither stops the other until the first saved card, which wins", T, (t) => {
  const s = scene(t, [{}, {}]);
  warned(s.check(2));
  s.save(1, "src/a.js");
  refused(s.check(2));
  const first = s.check(1);
  assert.deepEqual([first.refuse, first.warn], [[], [`Warning: ${warningOf(2, "src/a.js")}`]]);
});

test("guard: without a clashing file nothing asks whether a story has anything built", T, (t) => {
  const s = scene(t, [{}], { prs: null });
  const gh = path.join(s.store.root, "gh.js");
  fs.writeFileSync(gh, `require("node:fs").writeFileSync(${JSON.stringify(`${gh}.asked`)}, "x"); process.stdout.write("[]");`);
  const result = startCheck(s.store, 9, ["src/other.js"], { git: s.options.git, readOnly: true, env: { ...process.env, TRICKSTER_GH: gh } });
  assert.deepEqual([result.refuse, result.warn], [[], []]);
  assert.deepEqual(s.asked.filter((command) => ["worktree", "status", "remote"].includes(command)), []);
  assert.ok(!fs.existsSync(`${gh}.asked`), "no gh call");
});

test("ship and end check: a file only a draft declares is one bare warning naming my file, no stop, no note", T, (t) => {
  const s = scene(t, [{ files: ["src/**"] }]);
  s.save(9, "lib/own.js");
  const result = undeclaredChanges(s.store, 9, ["src/a.js"], { ...s.options, tree: s.store.root });
  assert.deepEqual(result, { lines: [], warnings: [warningOf(1, "src/a.js")], notes: [] });
  assert.ok(!s.asked.includes("merge-tree"), "no trial merge");
});

// #1408 (docs/specs/ship-false-stops.md): what the trial merge's pass may read. Which diffs pass as short change or
// hotfix is tested elsewhere, so those two answers are stubbed here.
const STOPPED = /^Undeclared change: src\/a\.js is declared by #1; #9 did not declare it/;
const CLEAN = "Undeclared change: src/a.js is declared by #1; a trial merge of feature/a-1-draft is clean";
const differs = { status: 1, stdout: "", stderr: "" }; // exit 1: differs, not there, not held
const onBase = (args) => args.some((arg) => /(^|\/)main$/.test(arg));
/** story #9 changes the file #1 declares; `copies`: what rev-parse says of the local and origin's copy (both there by default) */
function atShip(t, how, { copies = {}, one = {}, diff, mergeBase, read, originBase, held, numstat } = {}) {
  t.mock.method(require("../../scripts/checks/short-path"), "pathOf", () => ({ path: how === "short change" ? "short" : "normal" }));
  t.mock.method(require("../../scripts/checks/hotfix"), "hotfixOf", () => (how === "hotfix" ? { fits: true } : { fits: false, why: "this story is stubbed" }));
  const answer = (command, args) => {
    if (command === "rev-parse") return /origin\/main\^/.test(args.at(-1)) ? originBase || ok("x\n") : copies[args.at(-1).startsWith("origin/") ? "origin" : "local"] || ok("x\n");
    // the copied-work read; by default the file differs between any two
    if (command === "diff" && args.includes("--quiet")) return read?.(args) || differs;
    // the merged tree adds as much of the file as the other branch changed
    if (command === "merge-tree") return ok("tree\n");
    if (command === "diff" && args.includes("--numstat")) return numstat || ok("1\t1\tsrc/a.js\n");
    // the one shared commit is in the base
    if (command === "merge-base") return args.includes("--is-ancestor") ? held?.(args.at(-1)) || ok() : mergeBase || ok("x\n");
    return command === "diff" ? diff : undefined;
  };
  const s = scene(t, [{ card: true, ...one }], { answer, kind: how === "short change" ? "chore" : "fix" });
  return undeclaredChanges(s.store, 9, ["src/a.js"], { ...s.options, tree: s.store.root });
}
const stops = (result) => {
  assert.equal(result.lines.length, 1, JSON.stringify(result));
  assert.match(result.lines[0], STOPPED);
  assert.deepEqual(result.warnings, []);
};
const goes = (result) => assert.deepEqual([result.lines, result.warnings], [[], [CLEAN]]);

test("a fix passes a branch whose commits are only its spec and tests", { timeout: 120000 }, (t) => goes(atShip(t, "fix")));
test("a copy whose rev-parse exits 1 is absent: the other copy decides", { timeout: 120000 }, (t) => goes(atShip(t, "fix", { copies: { origin: { status: 1, stdout: "", stderr: "" } } })));
const noOrigin = (held) => ({ originBase: differs, held });
test("with no origin/<base>, a shared commit in the local base passes", { timeout: 120000 }, (t) => goes(atShip(t, "fix", noOrigin((ref) => (ref === "main" ? ok() : failed)))));
test("refused: with no origin/<base>, a shared commit the local base lacks", { timeout: 120000 }, (t) => stops(atShip(t, "fix", noOrigin(() => differs))));
for (const how of ["fix", "short change", "hotfix"]) {
  for (const [name, world] of [
    ["a rev-parse that times out", { copies: { origin: { status: null, stdout: "", stderr: "", error: new Error("ETIMEDOUT") } } }],
    ["a rev-parse that exits 128", { copies: { origin: failed } }],
    ["a merge-base that fails", { mergeBase: failed }],
    ["a read of the file that fails", { read: () => failed }],
    ["a numstat read that fails", { numstat: failed }],
    ["a read of the base's file that fails", { read: (args) => (onBase(args) ? failed : ok()) }],
    ["the same file on origin's copy only, not the base's", { read: (args) => (!onBase(args) && args.includes("origin/feature/a-1-draft") ? ok() : differs) }],
    ["a branch whose diff fails", { diff: failed }],
    ["origin's copy whose diff fails", { one: { pushed: "unread" } }],
  ]) test(`refused: a ${how} past ${name}`, { timeout: 120000 }, (t) => stops(atShip(t, how, world)));
}

test("journey draft: the built story saves and ships past a draft, the draft then gets main, and of two drafts one card wins", { timeout: 240000 }, async (t) => {
  const p = parallel(t);
  const draft = (files) => p.story({ branch: `feature/a-${p.count + 1}-draft`, changed: { [`docs/specs/d${p.count + 1}.md`]: specOf(p.count + 1, files), [`test/d${p.count + 1}.test.js`]: "test\n" } });
  const d = draft(["src/a.js", "docs/b.md"]);
  const built = p.story({ branch: "feature/x", tree: false });

  const save = p.save(built, "src/a.js");
  assert.equal(save.status, 0, p.say(save));
  const warnings = save.stderr.split(/\r?\n/).filter((line) => line.startsWith("Warning:"));
  assert.equal(warnings.length, 1, p.say(save));
  assert.match(warnings[0], shown(d, "src/a.js"));

  p.commit("docs/b.md", "built\n");
  const ship = p.run("ship", [...p.args, "--story", String(built)]);
  assert.equal(ship.status, 0, p.say(ship));
  assert.equal(ship.stderr.split(/\r?\n/).filter((line) => shown(d, "docs/b.md").test(line)).length, 1, p.say(ship));
  assert.doesNotMatch(p.say(ship), /Warning: Warning:|outside #\d+'s declared Touches/);

  const sync = p.catchUp(p.land({ "src/a.js": "landed\n" }));
  assert.equal(sync.status, 0, p.say(sync));
  assert.equal(fs.readFileSync(path.join(p.trees[d], "src", "a.js"), "utf8").trim(), "landed", p.say(sync));

  const two = [draft(["src/c.js"]), draft(["src/c.js"])];
  const runs = await Promise.all(two.map((id) => {
    const file = path.join(p.dir, `race ${id} é.md`);
    put(file, cardText("src/c.js"));
    return p.start("story", ["card", "save", String(id), file]).done;
  }));
  assert.deepEqual(runs.map((run) => run.code).sort(), [0, 1], runs.map((run) => run.output).join("\n"));
});
