// #1208 part F (docs/features/reviews-and-building.md value 6, Test plan "Journey review-copy"): a reviewer reads in a detached
// folder of its own, `<ref>-review-<role>[-<lens>]`, so the builder can go on committing. The own-cleanup fixture: story
// #1 on feature/pr1, `node_modules` linked, temp repositories only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { cleaning, age } = require("../helpers/own-cleanup");

/** p.copy(role, lens) → the folder `worktree add --review` made; p.drop(role, lens) → the remove's run */
function reviewing(t) {
  const p = cleaning(t, { worktree: false });
  p.sha = p.git("rev-parse", "feature/pr1").trim();
  const flags = (role, lens) => ["--review", p.sha, "--as", role, ...(lens ? ["--lens", lens] : [])];
  const trees = path.join(p.dir, "trees é");
  p.folders = () => (fs.existsSync(trees) ? fs.readdirSync(trees).map((name) => path.join(trees, name)) : []);
  p.copy = (role, lens) => {
    const run = p.run("worktree", ["add", "1", ...flags(role, lens)]);
    assert.equal(run.status, 0, p.say(run));
    const name = new RegExp(`(^|-)1-review-${role}${lens ? `-${lens}` : ""}$`);
    const found = p.folders().find((folder) => name.test(path.basename(folder)));
    assert.ok(found, `no folder ${name} under ${trees}: ${p.folders()}\n${p.say(run)}`);
    return found;
  };
  p.drop = (role, lens) => p.run("worktree", ["remove", "1", ...flags(role, lens)]);
  return p;
}
const headOf = (folder) => gitIn(folder, "rev-parse", "HEAD").trim();
const detached = (folder) => gitIn(folder, "rev-parse", "--abbrev-ref", "HEAD").trim() === "HEAD";

test("a reviewer's copy is detached at the sha it read, linked folders in it, and stays there while the builder commits", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  const copy = p.copy("card-reviewer");
  assert.equal(headOf(copy), p.sha);
  assert.ok(detached(copy), "no branch is checked out");
  assert.ok(fs.lstatSync(path.join(copy, "node_modules")).isSymbolicLink(), "devEnv.linkDirs is linked");
  const work = path.join(p.dir, "builder é");
  assert.equal(p.run("worktree", ["add", "1", "--at", work]).status, 0, "the branch is still free for the builder");
  fs.writeFileSync(path.join(work, "later é.txt"), "later\n");
  gitIn(work, "add", "-A");
  gitIn(work, "commit", "-qm", "the builder goes on");
  assert.equal(headOf(copy), p.sha);
});

test("two lenses of one role have two folders; removing one leaves the other and the linked content", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  const safety = p.copy("security-reviewer", "safety");
  const speed = p.copy("security-reviewer", "speed");
  assert.notEqual(safety, speed);
  const next = gitIn(p.main, "commit-tree", `${p.sha}^{tree}`, "-p", p.sha, "-m", "a later head").trim();
  gitIn(safety, "switch", "-q", "--detach", next);
  assert.deepEqual([headOf(safety), headOf(speed)], [next, p.sha]);
  gitIn(safety, "switch", "-q", "--detach", p.sha);
  const done = p.drop("security-reviewer", "safety");
  assert.equal(done.status, 0, p.say(done));
  assert.equal(fs.existsSync(safety), false);
  assert.equal(headOf(speed), p.sha);
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n");
});

test("a copy with a changed file or a commit no branch has is not removed", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  const changed = p.copy("card-reviewer");
  fs.writeFileSync(path.join(changed, "note é.txt"), "mine\n");
  const dirty = p.drop("card-reviewer");
  assert.notEqual(dirty.status, 0, p.say(dirty));
  assert.ok(fs.existsSync(path.join(changed, "note é.txt")));
  const ahead = p.copy("security-reviewer");
  gitIn(ahead, "commit", "-q", "--allow-empty", "-m", "only here");
  const kept = p.drop("security-reviewer");
  assert.notEqual(kept.status, 0, p.say(kept));
  assert.ok(fs.existsSync(ahead));
});

test("a copy with a drawing never saved is not removed, and it is named", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "/docs/specs/pictures/\n");
  const copy = p.copy("ux-reviewer");
  const drawing = path.join(copy, "docs", "specs", "pictures", "never é.png");
  fs.mkdirSync(path.dirname(drawing), { recursive: true });
  fs.writeFileSync(drawing, "only copy é");
  const kept = p.drop("ux-reviewer");
  assert.notEqual(kept.status, 0, p.say(kept));
  assert.match(p.say(kept), /never é\.png[^]*drawings save/);
  assert.ok(fs.existsSync(drawing));
});

test("trickster cleanup takes a forgotten copy", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  const copy = p.copy("card-reviewer");
  age(copy);
  const done = p.run("cleanup", []);
  assert.equal(done.status, 0, p.say(done));
  assert.equal(fs.existsSync(copy), false, p.say(done));
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n");
});

test("a copy that stands at another commit is refused with both shas and the ways out, never moved", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  const copy = p.copy("card-reviewer");
  const next = gitIn(p.main, "commit-tree", `${p.sha}^{tree}`, "-p", p.sha, "-m", "a later head").trim();
  gitIn(p.main, "update-ref", "refs/heads/feature/pr1", next);
  const run = p.run("worktree", ["add", "1", "--review", next, "--as", "card-reviewer"]);
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), new RegExp(p.sha.slice(0, 9)));
  assert.match(p.say(run), new RegExp(next.slice(0, 9)));
  assert.match(p.say(run), /switch --detach/);
  assert.match(p.say(run), /worktree remove/);
  assert.equal(headOf(copy), p.sha, "not moved");
});

test("remove moves the copy's hand-offs to the main checkout, never over one, counts other ignored files and says the next step", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "*.log\n.trickster/\n");
  const copy = p.copy("card-reviewer");
  const main = path.join(p.main, ".trickster", "handoffs");
  fs.mkdirSync(main, { recursive: true });
  fs.writeFileSync(path.join(main, "1-card-reviewer.md"), "round one\n");
  fs.mkdirSync(path.join(copy, ".trickster", "handoffs"), { recursive: true });
  fs.writeFileSync(path.join(copy, ".trickster", "handoffs", "1-card-reviewer.md"), "round two\n");
  fs.writeFileSync(path.join(copy, "note é.txt"), "mine\n");
  const dirty = p.drop("card-reviewer");
  assert.notEqual(dirty.status, 0, p.say(dirty));
  assert.match(p.say(dirty), /commit|delete/, "changed files: the next step");
  assert.equal(fs.existsSync(path.join(main, "1-card-reviewer-2.md")), false, "a refused remove moves nothing");
  fs.rmSync(path.join(copy, "note é.txt"));
  fs.writeFileSync(path.join(copy, "run.log"), "log\n");
  const done = p.drop("card-reviewer");
  assert.equal(done.status, 0, p.say(done));
  assert.equal(fs.existsSync(copy), false);
  assert.equal(fs.readFileSync(path.join(main, "1-card-reviewer.md"), "utf8"), "round one\n");
  assert.equal(fs.readFileSync(path.join(main, "1-card-reviewer-2.md"), "utf8"), "round two\n");
  assert.match(p.say(done), /1-card-reviewer-2\.md/);
  assert.match(p.say(done), /1 ignored file/);
});

test("a hand-off that cannot be moved refuses the remove, names it and removes nothing", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), ".trickster/\n");
  const copy = p.copy("card-reviewer");
  const handoff = path.join(copy, ".trickster", "handoffs", "1-card-reviewer.md");
  fs.mkdirSync(path.dirname(handoff), { recursive: true });
  fs.writeFileSync(handoff, "findings\n");
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  fs.rmSync(path.join(p.main, ".trickster", "handoffs"), { recursive: true, force: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "handoffs"), "a file where the folder belongs\n");
  const kept = p.drop("card-reviewer");
  assert.notEqual(kept.status, 0, p.say(kept));
  assert.match(p.say(kept), /1-card-reviewer\.md/);
  assert.equal(fs.readFileSync(handoff, "utf8"), "findings\n");
});

test("both reviewer files say the remove takes the hand-off along", () => {
  for (const name of ["card-reviewer", "security-reviewer"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", "..", "agents", `${name}.md`), "utf8");
    assert.match(text, /hand-off.{0,80}remove/i, name);
    assert.doesNotMatch(text, /main checkout's folder/i, name);
  }
});

test("trickster cleanup takes a forgotten copy the same way: hand-offs moved, ignored files counted", { timeout: 300000 }, (t) => {
  const p = reviewing(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "*.log\n.trickster/\n");
  const copy = p.copy("card-reviewer");
  fs.mkdirSync(path.join(copy, ".trickster", "handoffs"), { recursive: true });
  fs.writeFileSync(path.join(copy, ".trickster", "handoffs", "1-card-reviewer.md"), "findings\n");
  fs.writeFileSync(path.join(copy, "run.log"), "log\n");
  age(copy);
  let done = p.run("cleanup", []);
  if (fs.existsSync(copy)) done = p.run("cleanup", []); // the first sweep in a clone may only print its list
  assert.equal(done.status, 0, p.say(done));
  assert.equal(fs.existsSync(copy), false, p.say(done));
  assert.equal(fs.readFileSync(path.join(p.main, ".trickster", "handoffs", "1-card-reviewer.md"), "utf8"), "findings\n");
  assert.match(p.say(done), /1-card-reviewer\.md.*1 ignored file|1 ignored file.*1-card-reviewer\.md/);
});

const handoffIn = (folder, at, name, text) => { fs.mkdirSync(path.join(folder, at), { recursive: true }); fs.writeFileSync(path.join(folder, at, name), text); };
const ignore = (p, line) => fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), `${line}\n`);

test("the hand-off folder is the profile's handoffDir, not a fixed one", { timeout: 60000 }, (t) => {
  const p = cleaning(t, { worktree: false, config: { work: { profiles: { normal: { handoffDir: "reports é/agents" } } } } });
  ignore(p, "reports é/");
  const sha = p.git("rev-parse", "feature/pr1").trim(), flags = ["1", "--review", sha, "--as", "card-reviewer"];
  assert.equal(p.run("worktree", ["add", ...flags]).status, 0);
  const trees = path.join(p.dir, "trees é"), copy = path.join(trees, fs.readdirSync(trees).find((name) => name.endsWith("card-reviewer")));
  handoffIn(copy, "reports é/agents", "1-card-reviewer.md", "findings\n");
  const done = p.run("worktree", ["remove", ...flags]);
  assert.equal(done.status, 0, p.say(done));
  assert.equal(fs.readFileSync(path.join(p.main, "reports é", "agents", "1-card-reviewer.md"), "utf8"), "findings\n");
});

for (const [form, link, inside] of [["the .trickster folder linked to the main checkout's", ".trickster", ".trickster"], ["the hand-off folder linked elsewhere", ".trickster/handoffs", null]]) {
  test(`nothing is moved or deleted through a link: ${form}`, { timeout: 60000 }, (t) => {
    const p = reviewing(t);
    ignore(p, ".trickster"); // no slash: on Linux the link is a symlink, which `.trickster/` does not match
    const copy = p.copy("card-reviewer");
    const target = inside ? path.join(p.main, inside) : path.join(p.dir, "elsewhere é");
    const real = inside ? path.join(target, "handoffs") : target;
    handoffIn(real, ".", "1-builder.md", "mine\n");
    fs.mkdirSync(path.dirname(path.join(copy, link)), { recursive: true });
    fs.symlinkSync(target, path.join(copy, link), "junction");
    const done = p.drop("card-reviewer");
    assert.equal(done.status, 0, p.say(done));
    assert.equal(fs.existsSync(copy), false);
    assert.deepEqual(fs.readdirSync(real).filter((name) => name.startsWith("1-builder")), ["1-builder.md"], "not copied beside itself");
    assert.equal(fs.readFileSync(path.join(real, "1-builder.md"), "utf8"), "mine\n");
  });
}

test("a remove that fails after the move still says where each hand-off went", { timeout: 60000 }, (t) => {
  const p = reviewing(t);
  ignore(p, ".trickster/");
  const copy = p.copy("card-reviewer");
  handoffIn(copy, ".trickster/handoffs", "1-card-reviewer.md", "findings\n");
  p.git("worktree", "lock", copy);
  const done = p.drop("card-reviewer");
  assert.notEqual(done.status, 0, p.say(done));
  assert.match(p.say(done), /Moved \.trickster\/handoffs\/1-card-reviewer\.md to /);
});
