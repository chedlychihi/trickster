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
