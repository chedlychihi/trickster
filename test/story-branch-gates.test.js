// #408 story branches, part 1 (docs/specs/story-branches-gates.md Test plan 15, and the guard of Behaviour 4 / spec
// Test plan 7): an agent's `gh api` writes to refs, merges and story-branch contents, `git push` of a story ref, the
// settings deny rules, the git hooks on a `story/…` branch (by the name alone: no story list in the project, any
// case), and `ship` refusing a story branch as its own branch. Later parts add G1-G14 and G16 to this file.
// Not here: G1's "refused when written" (no entry point that writes link.storyBranch is named before the opening's
// code exists), G2-G14 and G16 (parts 2-4).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { refusesAll, allowsAll } = require("./helpers/git-flags");
const { ROOT, PIN, project, gitIn } = require("./helpers/project");
const { shipping } = require("./helpers/ship");

const T = { timeout: 120000 };
const GUARD = path.join(ROOT, "scripts", "git-guard.js");
const SHA = "1".repeat(40);

// --- G15: an agent's writes outside the gates -------------------------------------------------------------------

const REFUSED = [
  "gh api -X POST repos/acme/shop/git/refs -f ref=refs/heads/story/a-1-x -f sha=abc123",
  "gh api repos/acme/shop/git/refs --method POST -f ref=refs/heads/story/a-1-x -f sha=abc123",
  "gh api repos/acme/shop/merges -f base=story/a-1-x -f head=main",
  "gh api --input body.json repos/acme/shop/git/refs",
  "gh api -X PATCH repos/acme/shop/git/refs/heads/story/a-1-x -f sha=abc123",
  "gh api -X DELETE repos/acme/shop/git/refs/heads/story/a-1-x",
  "gh api graphql -f query='mutation { mergeBranch(input: {}) { clientMutationId } }'",
  "gh api graphql -f query='mutation { updateRef(input: {}) { clientMutationId } }'",
  "gh api graphql -f query='mutation { createRef(input: {}) { clientMutationId } }'",
  "gh api graphql -f query='mutation { deleteRef(input: {}) { clientMutationId } }'",
  "gh api -X PUT \"repos/acme/shop/contents/a.txt?branch=story/a-1-x\" -f message=x",
  "gh api -X PUT repos/acme/shop/contents/a.txt -f branch=story/a-1-x -f message=x",
  "git push origin :story/a-1-x",
  "git push origin :Story/a-1-x",
];
const ALLOWED = [
  "gh api repos/acme/shop/git/refs/heads/story/a-1-x",
  "gh api repos/acme/shop/pulls --jq .[].number",
  "gh api -X POST repos/acme/shop/issues -f title=x",
  "gh api graphql -f query='query { viewer { login } }'",
  "gh api -X PUT repos/acme/shop/contents/a.txt -f branch=feature/x -f message=x",
  "git push origin feature/x",
];

for (const tool of ["Bash", "PowerShell"]) {
  test(`G15 (${tool}): an agent's gh api write to refs, merges or a story branch's contents, and a push that deletes a story ref, are refused`, () => {
    refusesAll(REFUSED, tool, /\S/, true);
  });
  test(`G15 (${tool}): an agent's reads and writes that touch no ref or story branch stay allowed`, () => {
    allowsAll(ALLOWED, tool, true);
  });
}

test("G15: the deny rules list the story/* pushes and the story ref delete, for Bash and PowerShell", () => {
  const { denyRules } = require(path.join(ROOT, "scripts", "lib", "settings-deny.js"));
  const { withDefaults } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  const rules = denyRules(withDefaults({ version: 1, trickster: PIN }));
  for (const shell of ["Bash", "PowerShell"]) {
    for (const rule of [`${shell}(git push * story/*)`, `${shell}(git push * :story/*)`]) assert.ok(rules.includes(rule), rule);
    assert.ok(rules.some((rule) => rule.startsWith(`${shell}(`) && /--delete/.test(rule) && /story\/\*/.test(rule)), `${shell}: a --delete of a story/ ref`);
  }
});

// --- Behaviour 4 and spec Test plan 7: the git hooks know a story branch by its name ----------------------------------

/** git-guard's answer for a hook run in the project's worktree, which sits on `branch`; no story list exists */
function guard(p, hook, input = "") {
  const done = spawnSync(process.execPath, [GUARD, hook], { cwd: p.wt, input, encoding: "utf8", windowsHide: true, timeout: 60000 });
  return { code: done.status, text: `${done.stdout}${done.stderr}` };
}
const onBranch = (t, branch) => {
  const p = project(t);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "stories.json")), false, "no story list: the name alone decides");
  gitIn(p.wt, "switch", "-q", "-c", branch);
  return p;
};

test("guard: a commit on a story/ branch is refused, in any case, and one on a feature branch is not", T, (t) => {
  for (const branch of ["story/a-1-cart", "Story/a-1-cart", "STORY/a-2-cart"]) {
    const done = guard(onBranch(t, branch), "pre-commit");
    assert.equal(done.code, 1, `${branch}: ${done.text}`);
    assert.match(done.text, /story/i);
  }
  assert.equal(guard(onBranch(t, "feature/a-1-cart"), "pre-commit").code, 0);
});

test("guard: a local merge on a story/ branch is refused, in any case", T, (t) => {
  for (const branch of ["story/a-1-cart", "Story/a-1-cart"]) {
    const done = guard(onBranch(t, branch), "pre-merge-commit");
    assert.equal(done.code, 1, `${branch}: ${done.text}`);
    assert.match(done.text, /story/i);
  }
});

test("guard: a push to, or a delete of, a story/ ref is refused, in any case; a feature ref goes through", T, (t) => {
  const p = onBranch(t, "feature/a-1-cart");
  const push = (remote, local = "refs/heads/feature/a-1-cart", from = SHA) => `${local} ${from} ${remote} ${"0".repeat(40)}\n`;
  for (const remote of ["refs/heads/story/a-1-cart", "refs/heads/Story/a-1-cart"]) {
    const done = guard(p, "pre-push", push(remote));
    assert.equal(done.code, 1, `${remote}: ${done.text}`);
    assert.match(done.text, /story/i);
  }
  const removal = guard(p, "pre-push", push("refs/heads/story/a-1-cart", "(delete)", "0".repeat(40)));
  assert.equal(removal.code, 1, `a delete: ${removal.text}`);
  assert.equal(guard(p, "pre-push", push("refs/heads/feature/a-1-cart")).code, 0);
});

// --- Behaviour 4: ship never ships a story branch as its own branch ---------------------------------------------------

test("ship: refused on a story/ branch with a story-branch reason, nothing pushed and no PR opened", T, (t) => {
  const p = shipping(t);
  gitIn(p.wt, "switch", "-q", "-c", "story/cart-redesign"); // no story ref in the name: a ref's clone check is not what refuses here
  p.commit("A/input.txt", "story work");
  const done = p.run("ship", p.args);
  assert.equal(done.status, 2, done.stdout + done.stderr);
  assert.match(done.stderr + done.stdout, /story branch|story\//i);
  assert.equal(p.calls().some((args) => args[0] === "pr" && args[1] === "create"), false, "no PR opened");
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "story/*").trim(), "", "nothing pushed");
});
