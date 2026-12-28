// #1230 (the merge reads any setup): a playbook outside the repository and a very large output are read by pathOf, the
// reader merge asks; a diff git cannot read still refuses. The rule itself: test/unit/short-path.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { templateSet, minimalConfig, gitIn } = require("../helpers/project");
const { shortOf } = require("../helpers/lost-worktree");
const { openStore } = require("../../scripts/story/store");
const { pathOf } = require("../../scripts/checks/short-path");

const T = { timeout: 120000 };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
/** 34 lines of 1 MiB: past the 32 MiB a git read was bounded to */
const huge = (tail) => `${"a".repeat(1 << 20)}${tail}\n`.repeat(34);

/** main holds `base`, feature/x changes `change`; → { p, verdict() } */
function scene(t, { base = {}, change, playbook }) {
  const p = tpls.copy(t, { config: minimalConfig({ branches: { base: "main" }, ...(typeof playbook === "object" ? { playbook } : {}) }) });
  for (const [file, text] of Object.entries({ "rules/house.md": "# House\n", ...base })) put(p.main, file, text);
  if (typeof playbook === "function") put(p.main, "trickster.config.json", minimalConfig({ branches: { base: "main" }, playbook: playbook(p, t) }));
  p.git("add", "-A"); p.git("commit", "-qm", "base");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  for (const [file, text] of Object.entries(change)) if (text === null) fs.rmSync(path.join(p.wt, file)); else put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
  return { p, verdict: () => pathOf(p.main, openStore(p.main), "feature/x") };
}
const RULE = { "rules/house.md": "# House\n\nkeep it small\n" };
const short = (got) => assert.equal(got.path, "short", got.why);

for (const [name, playbook] of [
  ["an absolute path", { team: path.join(os.tmpdir(), "outside é", "team.md"), owner: path.join(os.tmpdir(), "outside é", "owner.md") }],
  ["a ../ path", { team: "../shared notes/team.md" }],
  ["another drive", { team: "Q:\\playbooks\\team.md" }],
]) test(`a playbook outside the repository is left out of the question: ${name}`, T, (t) => {
  short(scene(t, { change: RULE, playbook }).verdict());
});

test("beside an outside playbook, an inside one still counts as steering with what it imports", T, (t) => {
  const got = scene(t, {
    playbook: { team: "notes/team.txt", owner: "../owner.md" },
    base: { "notes/team.txt": "see @house-more.md\n", "notes/house-more.md": "# More\n" },
    change: { "notes/house-more.md": "# More\n\nnew\n" },
  }).verdict();
  assert.equal(got.steering, true, got.why);
});

const TEAM = "notes/team.txt";
const inMain = (p) => path.join(p.main, TEAM);
const inTree = (p) => path.join(p.wt, TEAM);
const inThirdTree = (p) => {
  const at = path.join(p.dir, "wt two");
  p.git("worktree", "add", "-q", "--detach", at);
  return path.join(at, TEAM);
};
const throughJunction = (p, t) => {
  const at = path.join(p.dir, "linked notes");
  fs.symlinkSync(path.join(p.main, "notes"), at, process.platform === "win32" ? "junction" : "dir");
  t.after(() => { try { fs.unlinkSync(at); } catch { /* left in temp */ } });
  return path.join(at, "team.txt");
};
const EDIT = { [TEAM]: "be kind\n" };
const DELETE = { [TEAM]: null };
for (const [name, spelled, change = EDIT, skip] of [
  ["an absolute path into the main checkout", inMain],
  ["an absolute path into the worktree", inTree],
  ["an absolute path into another worktree", inThirdTree],
  ["other letter case", (p) => inMain(p).toUpperCase(), EDIT, process.platform !== "win32" && "names are case-sensitive here"],
  ["its 8.3 name", (p) => shortOf(p.main) && path.join(shortOf(p.main), TEAM)],
  ["a junction outside that points inside", throughJunction],
  ["a file the pull request deletes, in the main checkout", inMain, DELETE],
  ["a file the pull request deletes, in the worktree", inTree, DELETE],
]) test(`a changed playbook is steering when the config names it by ${name}`, { ...T, skip }, (t) => {
  let team;
  const { p, verdict } = scene(t, { base: { [TEAM]: "be good\n" }, change, playbook: (made) => ({ team: (team = spelled(made, t)) || TEAM }) });
  if (!team) return t.skip("this volume makes no 8.3 names");
  assert.equal(verdict().steering, true, "asked from the main checkout");
  assert.equal(pathOf(p.wt, openStore(p.wt), "feature/x").steering, true, "asked from the worktree");
});

test("a search output over 32 MiB is read whole", T, (t) => {
  const got = scene(t, { base: { "docs/big.md": huge(" x@y") }, change: RULE }).verdict();
  short(got);
});

test("a diff over 32 MiB is read whole", T, (t) => {
  short(scene(t, { change: { "docs/huge.md": huge("") } }).verdict());
});

test("a frontmatter change in a text over 32 MiB is seen", T, (t) => {
  const skill = (description) => `---\ndescription: ${description}\n---\n${huge("")}`;
  const got = scene(t, { base: { "skills/x/SKILL.md": skill("one") }, change: { "skills/x/SKILL.md": skill("two") } }).verdict();
  assert.equal(got.path, "normal", got.why);
  assert.match(got.why, /changes its frontmatter/);
});

test("a diff git cannot read still refuses, outside playbook or not", T, (t) => {
  const { p, verdict } = scene(t, { change: RULE, playbook: { team: "../team.md" } });
  const blob = gitIn(p.wt, "rev-parse", "feature/x:rules/house.md").trim();
  fs.rmSync(path.join(p.main, ".git", "objects", blob.slice(0, 2), blob.slice(2)), { force: true });
  const got = verdict();
  assert.equal(got.path, "normal");
  assert.match(got.why, /^diff not read: /);
});
