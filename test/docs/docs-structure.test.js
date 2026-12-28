// #906 part 1 (docs/specs/docs-structure.md, Spec values 1-3 and 6; Test plan journey docs-fold, lines 1 and 2).
// The choices of these tests (the spec leaves them open) are the interface the builder follows:
//   scripts/docs/pages.js
//     readPage(file, text) -> { file, covers: [pattern], folded: [{ spec, ids: [n], commit }], problems: [line] }
//       covers: the `Covers:` line, which must be line 2 (CRLF too), split on commas; folded: the lines of `## Folded specs`
//       shaped `<spec file> (#<id>, #<id>) <commit>`; a page with no Covers on line 2 or a broken folded line puts
//       one line naming the file in `problems`, never throws.
//     pagesOf(root) -> [readPage(...)] for every docs/features/*.md of the working tree
//     coveringPages(pages, file) -> [page file] sorted; a folder pattern ends in "/", a pattern may hold "*"; "\" in file = "/"
//   scripts/docs/fold.js
//     foldList(root, { base = "main", stories = [], branches = [] }) -> { mode, fold, kept, changed, proposal, problems }
//       stories: [{ id, merged: bool, spec?: "docs/specs/x.md", text?: "", parent?: id }] (the caller reads the story store)
//       branches: open branch names; a branch changes a spec when `git diff base...branch` lists it
//       a spec's stories: every `#<n>` in its first line; its Touches files: the backticked paths of its `## Touches`
//       fold: [{ spec, ids, page }] what can be folded now; page = the page covering most of its Touches files
//       kept: [{ spec, reason }] the rest, one line each: `story #3 is not merged`, `part #10 is open`,
//         `open story #7 has it as its spec`, `open story #5 names it`, `branch feature/other changes it`
//       changed: [{ page, files }] pages whose covered files changed by merges (first-parent) since the last commit
//         that touched docs/features on base, merges without a spec included
//       mode / proposal: see test/unit/docs-structure.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, minimalConfig, gitIn, copyTree } = require("../helpers/project");

const spec = (title, touches, extra = "") => `<!-- template: spec v4 -->\n# ${title}\n\nFeature: x\n${extra}\n## Touches\n\n**Files**: ${touches.map((one) => `\`${one}\``).join(", ")}\n\n## Status\nagreed\n`;
const SPECS = {
  "a-spec": spec("Alpha (story #1)", ["scripts/ship/a.js"]),
  "b-spec": spec("Beta (story #2)", ["scripts/merge/b.js", "scripts/merge/c.md", "scripts/merge/d.md"]),
  "open-story": spec("Gamma (story #3)", ["scripts/ship/g.js"]),
  "named": spec("Delta (story #4)", ["scripts/ship/d.js"]),
  "chosen": spec("Epsilon (story #6)", ["scripts/ship/e.js"]),
  "branched": spec("Zeta (story #8)", ["scripts/ship/z.js"]),
  "parts": spec("Eta (stories #9, #11)", ["scripts/ship/h.js"]),
};
const files = {
  "trickster.config.json": minimalConfig({ project: { name: "x", owner: "t", brief: "A shop." }, branches: { base: "main" } }),
  "docs/features/ship.md": "# Ship\r\nCovers: scripts/ship/, scripts/merge/*.js\r\n\r\n## Folded specs\r\n",
  "docs/features/merge.md": "# Merge\nCovers: scripts/merge/\n\n## Folded specs\n",
  "scripts/ship/a.js": "// see docs/specs/a-spec.md\nmodule.exports = 1;\n",
  ...Object.fromEntries(Object.entries(SPECS).map(([name, text]) => [`docs/specs/${name}.md`, text])),
};
const write = (dir, name, text) => { const full = path.join(dir, name); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, text); };

let built = null;
/** Built once per file: main with a docs commit in its middle, three merges after it, and two open branches */
function sample() {
  if (built) return built;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é docs fold "));
  const main = path.join(dir, "my project");
  fs.mkdirSync(main);
  const g = (...args) => gitIn(main, ...args);
  g("init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"], ["core.autocrlf", "false"], ["maintenance.auto", "false"]]) g("config", key, value);
  const commit = (message) => { g("add", "-A"); g("commit", "-q", "-m", message); };
  const merged = (n, name, text) => { g("switch", "-q", "-c", `feature/${name}`); write(main, name, text); commit(`work ${name}`); g("switch", "-q", "main"); g("merge", "-q", "--no-ff", "-m", `Merge pull request #${n} from x/feature/${name}`, `feature/${name}`); };
  for (const [name, text] of Object.entries(files)) write(main, name, text);
  commit("start");
  merged(90, "scripts/merge/old.js", "// before the last docs PR\n");
  write(main, "docs/features/merge.md", `${files["docs/features/merge.md"]}\nUpdated by the docs PR.\n`);
  commit("Docs: living pages (#900)");
  merged(91, "scripts/ship/a.js", "// see docs/specs/a-spec.md\nmodule.exports = 2;\n");
  merged(92, "scripts/merge/b.js", "module.exports = 3;\n");
  merged(93, "scripts/ship/fix.js", "// a fix with no spec\n");
  g("switch", "-q", "-c", "feature/other"); write(main, "docs/specs/branched.md", `${SPECS.branched}\nmore\n`); commit("change a spec"); g("switch", "-q", "main");
  g("switch", "-q", "-c", "feature/comment"); write(main, "scripts/ship/c.js", "// docs/specs/a-spec.md\n"); commit("a comment"); g("switch", "-q", "main");
  built = { dir, main };
  return built;
}
test.after(() => { if (built) try { fs.rmSync(built.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é docs fold copy "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  copyTree(sample().main, path.join(dir, "my project"));
  return path.join(dir, "my project");
}
const STORIES = [
  { id: 1, merged: true, spec: "docs/specs/a-spec.md" }, { id: 2, merged: true, spec: "docs/specs/b-spec.md" },
  { id: 3, merged: false, spec: "docs/specs/open-story.md" }, { id: 4, merged: true },
  { id: 5, merged: false, text: "Builds on docs/specs/named.md and adds a screen." },
  { id: 6, merged: true }, { id: 7, merged: false, spec: "docs/specs/chosen.md" }, { id: 8, merged: true },
  { id: 9, merged: true }, { id: 10, merged: false, parent: 9 }, { id: 11, merged: true },
];
const list = (root) => require(path.join(ROOT, "scripts", "docs", "fold.js")).foldList(root, { base: "main", stories: STORIES, branches: ["feature/other", "feature/comment"] });

test("docs-fold 1: two merged stories and a fix: the list names both specs with their pages and the page the fix changed", { timeout: 120000 }, (t) => {
  const out = list(repo(t));
  assert.deepEqual(out.problems, []);
  assert.deepEqual(out.fold.map((one) => [one.spec, one.ids, one.page]), [
    ["docs/specs/a-spec.md", [1], "docs/features/ship.md"],
    ["docs/specs/b-spec.md", [2], "docs/features/merge.md"], // both pages cover b.js, only merge covers the two .md files: the page covering most
  ]);
  const changed = Object.fromEntries(out.changed.map((one) => [one.page, one.files.slice().sort()]));
  assert.deepEqual(changed, {
    "docs/features/ship.md": ["scripts/merge/b.js", "scripts/ship/a.js", "scripts/ship/fix.js"], // the fix has no spec: listed all the same
    "docs/features/merge.md": ["scripts/merge/b.js"], // two pages cover b.js; scripts/merge/old.js merged before the docs PR is left out
  });
});

test("docs-fold 2: a spec an open story or an open branch names stays, one line of reason each; a code comment keeps nothing", { timeout: 120000 }, (t) => {
  const out = list(repo(t));
  const why = Object.fromEntries(out.kept.map((one) => [one.spec, one.reason]));
  assert.match(why["docs/specs/open-story.md"], /story #3 is not merged/);
  assert.match(why["docs/specs/named.md"], /open story #5 names it/);
  assert.match(why["docs/specs/chosen.md"], /open story #7 has it as its spec/);
  assert.match(why["docs/specs/branched.md"], /branch feature\/other changes it/);
  assert.match(why["docs/specs/parts.md"], /part #10 is open/);
  for (const reason of Object.values(why)) assert.ok(!reason.includes("\n"), `one line: ${reason}`);
  assert.ok(!("docs/specs/a-spec.md" in why), "a-spec has a comment in code and a branch naming it in a comment: not kept");
  assert.equal(out.fold.length + out.kept.length, Object.keys(SPECS).length);
});

// ---- #1306 journey area-pages (docs/specs/area-specs.md, Spec values 3-6) ----
// The page covers B/ (story #1's card names B/only.txt, on its own branch: a shared one would be moved by card brief); lane B would run for it, so a lane run is visible.
const { parallel, put } = require("../helpers/parallel-builds");
const { count } = require("../helpers/lanes");
const { templateSet } = require("../helpers/project");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });
const PAGE = "docs/features/board.md";
const page = (covers = "Covers: B/", more = "") => `<!-- template: module-note -->\n${covers}\n# Board\n\n## What it does\nx\n${more}\n## Agreed values\nx\n\n## Settings\nnone\n\n## Data\nnone\n\n## Why it is so\nx\n\n## Tests\nnone\n\n## Folded specs\nNone yet\n`;
const REFUSED = /docs\/features\/board\.md: B\/only\.txt changed and the page did not/;
const WAYS = /fix: write the new line in docs\/features\/board\.md, or git commit --allow-empty -m "Area: none, <why, 4 words or more>"/;
const T = { timeout: 180000 };

/** files (null: deleted) committed in `dir` */
function commitIn(dir, files, subject = "change") {
  for (const [file, text] of Object.entries(files)) if (text === null) fs.rmSync(path.join(dir, file)); else put(path.join(dir, file), text);
  gitIn(dir, "add", "-A"); gitIn(dir, "commit", "-q", "--allow-empty", "-m", subject);
}
/** main holds `base` (pushed); the story branch starts there; story #1 declares B/only.txt */
function area(t, base = { [PAGE]: page() }) {
  const p = parallel(t, { template: templates, work: { profiles: { normal: { builderCheck: "related" } } } });
  gitIn(p.wt, "branch", "-m", "feature/a-1-area");
  p.story({ files: ["B/only.txt"], branch: "feature/a-1-area", tree: false });
  p.onMain = (files, subject) => { commitIn(p.main, files, subject); p.git("push", "-q", "origin", "main"); };
  p.onMain({ "docs/specs/.keep": "", ...base }, "base");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.work = (files, subject) => commitIn(p.wt, files, subject);
  p.text = (run) => p.say(run).replace(/\\/g, "/");
  p.end = () => { const done = p.run("check", ["--no-post", "--story", "1"]); return { status: done.status, out: p.text(done) }; };
  p.passes = () => { const done = p.end(); assert.equal(done.status, 0, done.out); return done.out; };
  p.refuses = (...lines) => { const done = p.end(); assert.equal(done.status, 1, done.out); for (const line of lines) assert.match(done.out, line); };
  /** the knob, on both branches */
  p.fold = (value) => {
    const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));
    config.work.profiles.normal.docs = { fold: value };
    p.onMain({ "trickster.config.json": JSON.stringify(config, null, 2) }, `knob ${value}`);
    gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  };
  return p;
}

test("area-pages 1: card brief, the start line and card review name the page; the related card asks for the end check", T, (t) => {
  const p = area(t);
  const story = (...args) => p.run("story", args, { cwd: p.main });
  const named = (run) => assert.match(p.text(run), /Area page: docs\/features\/board\.md/);
  named(story("card", "brief", "1"));
  named(p.run("next", [], { cwd: p.main }));
  p.work({ "B/only.txt": "changed\n" }, "Tests first: x");
  const card = path.join(p.dir, "review card.md"), stat = path.join(p.dir, "stat.txt");
  fs.writeFileSync(card, story("card", "show", "1").stdout);
  fs.writeFileSync(stat, gitIn(p.wt, "diff", "--stat", "main...HEAD"));
  named(story("card", "review", card, stat, "--base", "main", "--branch", "feature/a-1-area"));
  assert.match(story("card", "rules", "builder").stdout, /after your last commit[^\n]*trickster check --no-post --story <id>/);
});

test("area-pages 2: a Codex job on covered files gets the page in its input", T, (t) => {
  const p = require("../helpers/codex").fixture(t);
  commitIn(p.main, { [PAGE]: page("Covers: value.js") }, "the page");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, `${done.stdout}\n${done.stderr}`);
  const job = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8"));
  assert.match(JSON.parse(fs.readFileSync(path.join(job.worktree, ".trickster", "capture.json"), "utf8")).input, /Area page: docs\/features\/board\.md/);
});

test("area-pages 3: covered code without a new line is refused by the related end check, check and ship; a 4-word reason or the line passes", T, (t) => {
  const p = area(t);
  p.work({ "B/only.txt": "changed\n" });
  p.refuses(REFUSED, WAYS);
  for (const [command, args] of [["check", []], ["ship", p.args]]) {
    const done = p.run(command, args);
    assert.notEqual(done.status, 0, p.say(done));
    assert.match(p.text(done), REFUSED, command);
  }
  p.work({}, "Area: none, moves code");
  p.refuses(REFUSED);
  p.work({}, "Area: none, <why, 4 words or more>"); // the printed example, pasted as it is
  p.refuses(REFUSED);
  const lanes = count(p, "B");
  p.work({}, "Area: none, only moves code around");
  p.passes();
  assert.equal(count(p, "B"), lanes, "related starts no lane on the PC route");
  const shipped = p.run("ship", p.args);
  assert.equal(shipped.status, 0, p.say(shipped));
  gitIn(p.wt, "reset", "-q", "--hard", "HEAD~2");
  p.work({ [PAGE]: page("Covers: B/", "the new line\n") });
  p.passes();
});

test("area-pages 4: the page is read at the merge base: a line written on main does not count, deleting the page does not silence it", T, (t) => {
  const p = area(t);
  p.work({ "B/only.txt": "changed\n" });
  p.onMain({ [PAGE]: page("Covers: B/", "another branch's line\n") }, "another branch writes a line");
  p.refuses(REFUSED);
  p.work({ [PAGE]: null }, "delete the page");
  p.refuses(REFUSED);
});

test("area-pages 5: the branch that broke a page is refused, Area: none or not", T, (t) => {
  const p = area(t);
  const fix = /fix: correct line 2 of docs\/features\/board\.md/;
  p.work({ [PAGE]: page("The Board") }, "Area: none, only tries a thing");
  p.refuses(/docs\/features\/board\.md: line 2 is no valid Covers: line/, fix);
  p.work({ [PAGE]: page("Covers: B/, nowhere/") });
  p.refuses(/docs\/features\/board\.md: nowhere\/ matches no file/, fix);
});

test("area-pages 6: a page already broken on main is printed and an unrelated branch passes", T, (t) => {
  const p = area(t, { [PAGE]: page("Covers: nowhere/") });
  p.work({ "A/input.txt": "changed\n" });
  assert.match(p.passes(), /docs\/features\/board\.md: nowhere\/ matches no file/);
});

test("area-pages 7: a plain note or knob off asks nothing; knob ask prints and passes", T, (t) => {
  const p = area(t, { "docs/features/notes.md": "# Notes\nabout B/\n" });
  p.work({ "B/only.txt": "changed\n" });
  assert.doesNotMatch(p.passes(), /docs\/features/);
  p.onMain({ [PAGE]: page() }, "the page arrives");
  gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  p.work({ "B/only.txt": "changed again\n" });
  p.fold("off");
  assert.doesNotMatch(p.passes(), /changed and the page did not/);
  p.fold("ask");
  assert.match(p.passes(), REFUSED);
});

test("area-pages 8: narrowing Covers cannot excuse a covered change", { timeout: 120000 }, (t) => {
  const p = area(t);
  p.work({ "B/only.txt": "changed\n", [PAGE]: page("Covers: A/") });
  p.refuses(REFUSED, WAYS);
});

test("area-pages 9: deleting or renaming the last matched file refuses without crashing, even with Area: none", { timeout: 120000 }, (t) => {
  for (const renamed of [false, true]) {
    const p = area(t, { [PAGE]: page("Covers: B/only.txt"), "B/only.txt": "original\n" });
    p.work({ "B/only.txt": null, ...(renamed ? { "A/renamed.txt": "original\n" } : {}) }, "Area: none, only moves code around");
    p.refuses(/docs\/features\/board\.md: B\/only\.txt matches no file/, /fix: correct line 2 of docs\/features\/board\.md/);
  }
});
