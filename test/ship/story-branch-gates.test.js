// #408 story branches, part 1 (docs/specs/story-branches-gates.md Test plan 15, and the guard of Behaviour 4 / spec
// Test plan 7): an agent's `gh api` writes to refs, merges, commits and story-branch contents (every spelling, a
// query or endpoint that is not plain text), `git push` of a story ref, the settings deny rules (checked by what they
// match), the git hooks on a `story/…` branch (by the name alone, no env exception), and `ship` refusing a story
// branch as its own branch. Later parts add G1-G14 and G16 to this file.
// Not here: G1's "refused when written" (no entry point that writes link.storyBranch is named before the opening's
// code exists), G2-G14 and G16 (parts 2-4).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { refusesAll, allowsAll } = require("../helpers/git-flags");
const { ROOT, PIN, project, gitIn } = require("../helpers/project");
const { shipping } = require("../helpers/ship");

const T = { timeout: 120000 };
const GUARD = path.join(ROOT, "scripts", "git-guard.js");
const SHA = "1".repeat(40);
const MESSAGE = /story branch|refs|merge gate/i; // the refusal's own words (M4): "too complex" or a crash must not pass

// --- G15: an agent's writes outside the gates -------------------------------------------------------------------

const MUTATION = (name) => `'mutation { ${name}(input: {}) { clientMutationId } }'`;
const REFUSED = [
  // refs: implicit POST, every method and field spelling, every endpoint spelling
  "gh api -X POST repos/acme/shop/git/refs -f ref=refs/heads/story/a-1-x -f sha=abc123",
  "gh api repos/acme/shop/git/refs --method POST -f ref=refs/heads/story/a-1-x -f sha=abc123",
  "gh api repos/acme/shop/git/refs -f ref=refs/heads/story/x -f sha=1",
  "gh api repos/acme/shop/git/refs -F ref=refs/heads/story/x -f sha=1",
  "gh api repos/acme/shop/git/refs --field ref=refs/heads/story/x -f sha=1",
  "gh api repos/acme/shop/merges --raw-field base=story/x --raw-field head=main",
  "gh api --input body.json repos/acme/shop/git/refs",
  "gh api --input=body.json repos/acme/shop/git/refs",
  "gh api -XPATCH repos/acme/shop/git/refs/heads/story/x -f sha=1",
  "gh api -X=DELETE repos/acme/shop/git/refs/heads/story/x",
  "gh api --method=patch repos/acme/shop/git/refs/heads/story/x -f sha=1",
  "gh api -X delete repos/acme/shop/git/refs/heads/story/x",
  "gh api -X POST /repos/acme/shop/git/refs -f ref=refs/heads/story/x -f sha=1",
  "gh api -X POST https://api.github.com/repos/acme/shop/git/refs -f ref=refs/heads/story/x -f sha=1",
  "gh api -X POST repos/{owner}/{repo}/git/refs -f ref=refs/heads/story/x -f sha=1",
  "gh api -X PATCH repos/acme/shop/git/refs/heads/story/x/ -f sha=1",
  "gh api -X PATCH repos/acme/shop/git/refs/heads/main -f sha=1 -F force=true",
  "gh api -X PATCH repos/acme/shop/git/refs/tags/v1.0.0 -f sha=1",
  "gh.exe api -X POST repos/acme/shop/git/refs -f ref=refs/heads/story/x -f sha=1",
  "gh alias set x 'api -X POST repos/acme/shop/git/refs'",
  // merges: any write, the base included
  "gh api repos/acme/shop/merges -f base=story/a-1-x -f head=main",
  "gh api repos/acme/shop/merges -f base=main -f head=feature/x",
  // contents on a story branch, any spelling of the branch
  "gh api -X PUT \"repos/acme/shop/contents/a.txt?branch=story/a-1-x\" -f message=x",
  "gh api -X PUT \"repos/acme/shop/contents/a.txt?branch=Story/x\" -f message=x",
  "gh api -X PUT \"repos/acme/shop/contents/a.txt?branch=story%2Fx\" -f message=x",
  "gh api -X PUT repos/acme/shop/contents/a.txt -f branch=story/a-1-x -f message=x",
  "gh api -X PUT repos/acme/shop/contents/a.txt -f branch=refs/heads/story/x -f message=x",
  "gh api -X DELETE repos/acme/shop/contents/a.txt -f branch=story/x -f message=x",
  // graphql: every ref or branch writing mutation, and a query that is not plain text
  ...["mergeBranch", "updateRef", "updateRefs", "createRef", "deleteRef", "createCommitOnBranch", "updatePullRequestBranch"].map((name) => `gh api graphql -f query=${MUTATION(name)}`),
  "gh api graphql -F query=@m.graphql",
  "gh api graphql --input m.json",
  "gh api graphql -f query=\"$(cat m.graphql)\"",
  // a push that names a story ref
  "git push origin :story/a-1-x",
  "git push origin :Story/a-1-x",
  "git push origin --delete story/a-1-x",
  "git push -d origin Story/a-1-x",
  "git push origin HEAD:story/a-1-x",
  "git push origin x:refs/heads/story/a-1-x",
];
// a variable or substitution stands for text the hook cannot read: Bash and PowerShell spell it differently
const VARIABLE = {
  Bash: ["Q='mutation { mergeBranch(input: {}) { x } }'; gh api graphql -f query=\"$Q\"", "E=repos/acme/shop/git/refs; gh api -X POST \"$E\" -f ref=refs/heads/story/x -f sha=1"],
  PowerShell: ["$q = 'mutation { mergeBranch(input: {}) { x } }'; gh api graphql -f query=$q", "$e = 'repos/acme/shop/git/refs'; gh api -X POST $e -f ref=refs/heads/story/x -f sha=1", "& gh api -X POST repos/acme/shop/git/refs -f ref=refs/heads/story/x -f sha=1"],
};
// security round 1 (#408): the agent gate was a deny list; each of these slipped through. One test per hole.
const HOLES = {
  "update-branch by REST (PUT .../pulls/N/update-branch)": "gh api -X PUT repos/acme/shop/pulls/5/update-branch",
  "gh pr update-branch": "gh pr update-branch 5",
  "gh pr -R update-branch": "gh pr -R acme/shop update-branch 5",
  "gh pr close --delete-branch": "gh pr close 5 --delete-branch",
  "gh pr close -d": "gh pr close -d 5",
  "branch rename by REST": "gh api -X POST repos/acme/shop/branches/part/rename -f new_name=story/a-1-x",
  "merge-upstream": "gh api -X POST repos/acme/shop/merge-upstream -f branch=story/x",
  "gh repo sync -b": "gh repo sync acme/shop -b story/x",
  "graphql enqueuePullRequest": `gh api graphql -f query=${MUTATION("enqueuePullRequest")}`,
  "graphql any other mutation": `gh api graphql -f query=${MUTATION("deleteBranchProtectionRule")}`,
  "dot segment in the refs path": "gh api -X POST repos/acme/shop/git/./refs -f ref=refs/heads/story/x -f sha=1",
  "dot-dot segment in the refs path": "gh api -X POST repos/acme/shop/branches/../git/refs -f ref=refs/heads/story/x -f sha=1",
  "any other non-GET gh api call": "gh api -X DELETE repos/acme/shop/branches/story/x/protection",
};
// security round 2 (#408): spellings the round 1 fix still let through
Object.assign(HOLES, {
  "gh pr close --delete-branch=true": "gh pr close 5 --delete-branch=true",
  "gh pr close --delete-branch=1": "gh pr close 5 --delete-branch=1",
  "gh pr close -d=true": "gh pr close 5 -d=true",
  "a listed graphql call hiding an unlisted one behind a comma": `gh api graphql -f query='mutation { addComment(input: {}) { x } enqueuePullRequest(,input: {}) { x } }'`,
  "a graphql call after a comment or a string": `gh api graphql -f query='mutation { addComment(input: {body: "x # y"}) { x } enqueuePullRequest(,input: {}) { x } }'`,
  "a path with a segment named contents (branch rename)": "gh api -X POST repos/acme/shop/branches/contents/rename -f new_name=story/x",
  "a path with a contents segment (update-branch)": "gh api -X PUT repos/acme/contents/pulls/5/update-branch",
  "an approving review": "gh api repos/acme/shop/pulls/5/reviews -f body=x -f event=APPROVE",
  "an approving graphql review": `gh api graphql -f query='mutation { addPullRequestReview(input: {event: APPROVE}) { x } }'`,
});
for (const tool of ["Bash", "PowerShell"]) {
  for (const [hole, command] of Object.entries(HOLES)) {
    test(`G15 round 1 (${tool}): an agent's ${hole} is refused`, () => { refusesAll([command], tool, MESSAGE, true); });
  }
  test(`G15 round 1 (${tool}): comments, reviews and a plain gh pr close stay allowed`, () => {
    allowsAll(["gh api -X POST repos/acme/shop/issues/5/comments -f body=x", "gh api repos/acme/shop/pulls/5/reviews -f body=x -f event=COMMENT",
      "gh pr close 5", "gh pr view 5", `gh api graphql -f query='mutation { addComment(input: {}) { clientMutationId } }'`], tool, true);
  });
}

const ALLOWED = [
  "gh api repos/acme/shop/git/refs/heads/story/a-1-x",
  "gh api repos/acme/shop/pulls --jq .[].number",
  "gh api -X POST repos/acme/shop/issues -f title=x",
  "gh api graphql -f query='query { viewer { login } }'",
  "gh api -X PUT repos/acme/shop/contents/a.txt -f branch=feature/x -f message=x",
  "git push origin feature/x",
  "git push origin feature/story-cart",
];

for (const tool of ["Bash", "PowerShell"]) {
  test(`G15 (${tool}): an agent's gh api write to refs, merges, commits or a story branch's contents, in any spelling, is refused`, () => {
    refusesAll(REFUSED, tool, MESSAGE, true);
  });
  test(`G15 (${tool}): a query or endpoint read from a variable is refused`, () => {
    refusesAll(VARIABLE[tool], tool, MESSAGE, true);
  });
  test(`G15 (${tool}): an agent's reads and writes that touch no ref or story branch stay allowed`, () => {
    allowsAll(ALLOWED, tool, true);
  });
}

/** Claude Code's matcher for a Bash(...) rule: `*` any run of characters, a trailing `:*` a prefix */
const denies = (rules, shell, command) => rules.some((rule) => {
  const body = rule.startsWith(`${shell}(`) ? rule.slice(shell.length + 1, -1) : null;
  if (body === null) return false;
  const source = body.replace(/:\*$/, "*").split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${source}$`).test(command);
});

test("G15: the deny rules match every push form that names a story ref, for Bash and PowerShell", () => {
  const { denyRules } = require(path.join(ROOT, "scripts", "lib", "settings-deny.js"));
  const { withDefaults } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  const rules = denyRules(withDefaults({ version: 1, trickster: PIN }));
  const pushes = ["git push origin story/x", "git push -u origin story/x", "git push origin HEAD:story/x", "git push origin x:refs/heads/story/x",
    "git push origin :story/x", "git push origin --delete story/x", "git push -d origin story/x", "git push --force origin story/x", "git push origin Story/x"];
  for (const shell of ["Bash", "PowerShell"]) for (const command of pushes) assert.ok(denies(rules, shell, command), `${shell}: ${command}`);
  assert.equal(denies(rules, "Bash", "git push origin feature/x"), false, "a feature push is not denied");
});

// --- Behaviour 4 and spec Test plan 7: the git hooks know a story branch by its name ----------------------------------

// every TRICKSTER_* variable the scripts read: none may open the guard (G14: no env var, flag or marker)
const ESCAPES = Object.fromEntries(["AGENT", "AUTO_SHIP_EXEC", "BASE_BRANCH", "HEAVY_HELD", "RELOAD", "SWEEP", "UPDATE_HELD", "HOOK_NOW", "PARENT_PID", "TREE_KILL"].map((name) => [`TRICKSTER_${name}`, "1"]));

/** git-guard's answer for a hook run in the project's worktree, which sits on its current branch; no story list exists */
function guard(p, hook, input = "", env = {}) {
  const done = spawnSync(process.execPath, [GUARD, hook], { cwd: p.wt, input, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, ...env } });
  assert.equal(done.error, undefined, `the guard ran: ${done.error?.message}`);
  return { code: done.status, text: `${done.stdout}${done.stderr}` };
}
/** one project for a test, moved to `branch`: no story list exists, so the name alone decides */
const onBranch = (p, branch) => { gitIn(p.wt, "switch", "-q", "-C", branch); return p; };
const guarded = (t) => {
  const p = project(t);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "stories.json")), false, "no story list: the name alone decides");
  return p;
};

test("guard: a commit on a story/ branch is refused, in any case, and one on a feature branch is not", T, (t) => {
  const p = guarded(t);
  for (const branch of ["story/a-1-cart", "Story/a-2-cart", "STORY/a-3-cart"]) {
    const done = guard(onBranch(p, branch), "pre-commit");
    assert.equal(done.code, 1, `${branch}: ${done.text}`);
    assert.match(done.text, /story/i);
  }
  assert.equal(guard(onBranch(p, "feature/a-1-cart"), "pre-commit").code, 0);
});

test("guard: a story/ branch is refused even when a tag of the same name exists", T, (t) => {
  const p = guarded(t);
  gitIn(p.wt, "tag", "story/a-1-cart");
  const done = guard(onBranch(p, "story/a-1-cart"), "pre-commit");
  assert.equal(done.code, 1, done.text);
  assert.equal(guard(p, "pre-merge-commit").code, 1, "a merge as well");
});

test("guard: a local merge on a story/ branch is refused, in any case", T, (t) => {
  const p = guarded(t);
  for (const branch of ["story/a-1-cart", "Story/a-2-cart"]) {
    const done = guard(onBranch(p, branch), "pre-merge-commit");
    assert.equal(done.code, 1, `${branch}: ${done.text}`);
    assert.match(done.text, /story/i);
  }
});

test("guard: a push to, or a delete of, a story/ ref is refused, in any case; a feature ref goes through", T, (t) => {
  const p = onBranch(guarded(t), "feature/a-1-cart");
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

test("guard: every hook still refuses a story/ branch with every trickster environment variable set", T, (t) => {
  const p = onBranch(guarded(t), "story/a-1-cart");
  const refs = `refs/heads/feature/x ${SHA} refs/heads/story/a-1-cart ${"0".repeat(40)}\n`;
  for (const [hook, input] of [["pre-commit", ""], ["pre-merge-commit", ""], ["pre-push", refs]]) {
    const done = guard(p, hook, input, ESCAPES);
    assert.equal(done.code, 1, `${hook}: ${done.text}`);
  }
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
