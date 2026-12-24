// Journey drawings-shared (docs/specs/pictures-apart.md, Spec values 2, 5 and 6, Test plan; story #1252): ship sends the shelves
// of the specs its branch changes, a removed picture stays removed, and nothing is lost on a push in between or a refused ref.
// A real local origin (a bare repository) and real clones; gh is the fake node script, never GitHub.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT, gitIn, tryGit, templateSet, project, bareRemote } = require("../helpers/project");
const { shipping, put } = require("../helpers/ship");
const { seed } = require("../helpers/lanes");
const { specText } = require("../helpers/spec-ready");
const Shelf = require("../../scripts/lib/shelf");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");
const { PICS, at, png, draw, run, drawings, ok, save, entry, entries, shelf, refOf, drawingRefs } = require("../helpers/drawings");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const HEAD_LINE = "Not included: a dashboard view";

/** Story #1 on feature/x of a ship fixture with its bare origin; p.spec(name, id, pieces) commits docs/specs/<name>.md */
function scene(t, config = {}) {
  const p = shipping(t, { template: tpls, prGate: { testsFirst: [] }, ...config });
  openStore(p.wt).change((list) => addStory(list, { title: "Menu é", kind: "chore", branch: "feature/x" }));
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n\n## How it was tested\nRan the tests.\n");
  const main = gitIn(p.main, "rev-parse", "main").trim().slice(0, 9);
  p.text = (id, pieces = [], { owner = null, note = "" } = {}) => specText(id, { at: main, owner })
    .replace(HEAD_LINE, [HEAD_LINE, ...(pieces.length ? [`Targets: ${pieces.join(", ")} (owner confirmed)`] : []), ...(note ? [note] : [])].join("\n"));
  p.spec = (name, id, pieces, options) => p.commit(`docs/specs/${name}.md`, p.text(id, pieces, options), `spec ${name}`);
  p.keep = (root, spec, files, env = p.env) => {
    for (const [name, data] of files) draw(root, name, data);
    return save(root, spec, files.map(([name]) => name), env);
  };
  p.shipped = () => { const done = p.run("ship", p.args); assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); return `${done.stdout}${done.stderr}`; };
  /** a story command in p.wt that must succeed */
  p.story = (...args) => ok(p.run("story", args));
  p.sent = (spec) => shelf(p.dir, spec, "--git-dir", p.remote);
  /** a clone over a real transport: it holds only what branches and tags reach */
  p.clone = (name, branch = "feature/x") => {
    const dir = path.join(p.dir, name);
    gitIn(p.dir, "clone", "-q", "--no-local", "-c", "core.autocrlf=false", "-b", branch, p.remote, dir);
    for (const [key, value] of [["user.email", "b@example.com"], ["user.name", "b"], ["commit.gpgsign", "false"]]) gitIn(dir, "config", key, value);
    return dir;
  };
  return p;
}

test("ship saves a forgotten drawing and sends the shelves; a fresh clone downloads none until get, which fetches that spec's only", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec("menu", 1);
  p.spec("other", 2);
  const menu = p.keep(p.wt, "menu", [["menu.png", png("menu é")]])["menu.png"];
  const other = p.keep(p.wt, "other", [["other.png", png("other")]])["other.png"];
  const forgotten = `${PICS}/forgot.png@${draw(p.wt, "forgot.png", png("never saved"))}`;
  p.spec("menu", 1, [menu, forgotten]);
  p.spec("other", 2, [other]);
  p.shipped();
  assert.deepEqual(p.sent("menu"), entries(menu, forgotten));
  assert.deepEqual(p.sent("other"), entries(other));
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "ls-tree", "-r", "--name-only", "feature/x", "--", PICS).trim(), "", "the branch holds no picture");

  const fresh = p.clone("fresh é");
  const has = (piece) => tryGit(fresh, "cat-file", "-e", piece.split("@")[1]).status === 0;
  assert.deepEqual(drawingRefs(fresh), []);
  assert.ok(!has(menu) && !has(other), "a clone downloads no drawing");
  ok(drawings(fresh, ["get", "menu"]));
  assert.deepEqual(fs.readFileSync(at(fresh, "menu.png")), png("menu é"));
  assert.deepEqual(fs.readFileSync(at(fresh, "forgot.png")), png("never saved"));
  assert.ok(!has(other) && !fs.existsSync(at(fresh, "other.png")), "no other spec's picture");
});

test("two clones both add a picture and both stay; a look one removed stays removed when the other ships an older shelf", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec("menu", 1);
  const a = p.keep(p.wt, "menu", [["kept.png", png("kept")], ["look.png", png("look")]]);
  p.spec("menu", 1, [a["kept.png"]]);
  p.shipped();

  const b = p.clone("clone é b");
  gitIn(b, "checkout", "-q", "-b", "feature/b");
  gitIn(b, "config", `url.${p.remote}.insteadOf`, `https://github.com/${p.repo}.git`);
  gitIn(b, "remote", "set-url", "origin", `https://github.com/${p.repo}.git`);
  seed(p, undefined, path.join(b, ".git", "trickster"));
  put(p.dir, "github-b.json", "[]");
  const env = { ...p.env, FAKE_GH_FILE: path.join(p.dir, "github-b.json") };
  const shipB = () => ok(run(b, ["ship", ...p.args], env));
  const own = p.keep(b, "menu", [["b.png", png("from b")]], env)["b.png"];
  put(b, "docs/specs/menu.md", p.text(1, [a["kept.png"]], { note: "A note from b é" }));
  gitIn(b, "commit", "-q", "-am", "b's spec");
  shipB();
  assert.deepEqual(p.sent("menu"), entries(a["kept.png"], a["look.png"], own), "both clones' pictures");
  assert.deepEqual(shelf(b, "menu"), p.sent("menu"), "b holds the joined shelf");

  p.story("spec-ready", "1", "--agreed");
  assert.deepEqual(shelf(p.wt, "menu"), entries(a["kept.png"]), "the yes removed the look");
  p.shipped();
  assert.deepEqual(p.sent("menu"), entries(a["kept.png"], own), "the look is gone, b's picture stays");
  shipB();
  assert.deepEqual(p.sent("menu"), entries(a["kept.png"], own), "an older shelf brings nothing back");
  assert.deepEqual(shelf(b, "menu"), entries(a["kept.png"], own));
});

test("a push in between is joined once more and nothing is lost", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec("menu", 1);
  const first = p.keep(p.wt, "menu", [["a.png", png("a")]])["a.png"];
  p.spec("menu", 1, [first]);
  p.shipped();
  const ref = refOf(p.dir, "menu", "--git-dir", p.remote);
  assert.ok(ref, "the origin has the shelf");
  // someone else's version: the same files and one more, waiting on the origin outside drawings/
  const input = (args, text) => execFileSync("git", args, { cwd: p.main, input: text, encoding: "utf8", windowsHide: true }).trim();
  const theirs = `${PICS}/c.png@${draw(p.main, "c.png", png("c"))}`;
  const blob = input(["hash-object", "-w", "--no-filters", at(p.main, "c.png")]);
  const tree = input(["mktree"], `${gitIn(p.main, "ls-tree", refOf(p.wt, "menu"))}100644 blob ${blob}\t${entry(theirs)}\n`);
  p.git("push", "-q", p.remote, `${input(["commit-tree", tree, "-m", "in between"])}:refs/prepared/in-between`);
  fs.rmSync(at(p.main, "c.png"));

  const second = p.keep(p.wt, "menu", [["b.png", png("b")]])["b.png"];
  p.spec("menu", 1, [first, second]);
  const mark = path.join(p.dir, "pushed in between").replace(/\\/g, "/");
  const hook = path.join(p.main, ".git", "hooks", "pre-push");
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, `#!/bin/sh\ncase "$(cat)" in *refs/trickster/drawings/*)\n  if [ ! -f "${mark}" ]; then : > "${mark}"; git --git-dir "${p.remote.replace(/\\/g, "/")}" update-ref ${ref} refs/prepared/in-between; fi ;;\nesac\nexit 0\n`, { mode: 0o755 });
  p.shipped();
  assert.ok(fs.existsSync(mark), "the other push happened during ship");
  assert.deepEqual(p.sent("menu"), entries(first, second, theirs));
});

// the merge's removal side without the yes (part C): the older shelf is the state another clone would still hold
test("a removed entry goes from the server, and an older shelf with the older seen version does not bring it back", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec("menu", 1);
  const saved = p.keep(p.wt, "menu", [["kept.png", png("kept")], ["look.png", png("look")]]);
  p.spec("menu", 1, [saved["kept.png"]]);
  p.shipped();
  const ref = refOf(p.wt, "menu"), seen = ref.replace("/drawings/", "/drawings-seen/");
  const older = gitIn(p.wt, "rev-parse", ref).trim();
  Shelf.write(p.wt, ref, Shelf.entries(p.wt, ref).filter((one) => one.file !== "look.png"));
  p.spec("menu", 1, [saved["kept.png"]], { note: "the look goes é" });
  p.shipped();
  assert.deepEqual(p.sent("menu"), entries(saved["kept.png"]));
  p.git("update-ref", ref, older);
  p.git("update-ref", seen, older);
  const own = p.keep(p.wt, "menu", [["own.png", png("own")]])["own.png"];
  p.spec("menu", 1, [saved["kept.png"]], { note: "an older clone ships é" });
  p.shipped();
  assert.deepEqual(p.sent("menu"), entries(saved["kept.png"], own));
  assert.deepEqual(shelf(p.wt, "menu"), entries(saved["kept.png"], own));
});

test("a refused ref never stops ship: it says so, doctor notes it, and the upkeep sends the shelves later", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec("menu", 1);
  p.spec("other", 2);
  const menu = p.keep(p.wt, "menu", [["menu.png", png("menu")]])["menu.png"];
  const other = p.keep(p.wt, "other", [["other.png", png("other")]])["other.png"];
  p.spec("menu", 1, [menu]);
  p.spec("other", 2, [other]);
  const hook = path.join(p.remote, "hooks", "update");
  fs.writeFileSync(hook, "#!/bin/sh\ncase \"$1\" in refs/trickster/*) echo refused >&2; exit 1 ;; esac\n", { mode: 0o755 });
  assert.match(p.shipped(), /drawings.*only on this computer/i);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "feature/x").trim(), gitIn(p.wt, "rev-parse", "HEAD").trim(), "the branch went");
  assert.deepEqual(drawingRefs(p.dir, "--git-dir", p.remote), []);
  assert.match(p.run("doctor").stdout, /note: drawings of 2 specs are only on this computer/);

  fs.rmSync(hook);
  p.story("watch", "--once");
  assert.deepEqual(p.sent("menu"), entries(menu));
  assert.deepEqual(p.sent("other"), entries(other));
  assert.doesNotMatch(p.run("doctor").stdout, /only on this computer/);
});

test("ship's question for the After picture names `drawings built` until the spec has its Built: line", { timeout: 300000 }, (t) => {
  const p = scene(t, { ui: { files: ["web/**"] } });
  p.spec("menu", 1);
  const drawing = p.keep(p.wt, "menu", [["menu.png", png("drawing")]])["menu.png"];
  p.spec("menu", 1, [drawing], { owner: "agreed" });
  p.commit("web/page.html", "<p>é</p>");
  const before = p.run("ship", p.args);
  assert.notEqual(before.status, 0, before.stdout);
  const shot = path.join(p.dir, "shot é.png");
  fs.writeFileSync(shot, png("real screen"));
  p.story("picture", "1", shot, "--label", "After: menu 1440");
  const after = p.run("ship", p.args);
  assert.match(`${before.stderr}${after.stderr}`, /drawings built menu/);
  p.story("drawings", "built", "menu");
  gitIn(p.wt, "commit", "-q", "-am", "built");
  assert.doesNotMatch(p.shipped(), /drawings built/);
});

test("the README's plain git line fetches every shelf in a clone without trickster", { timeout: 120000 }, (t) => {
  const p = project(t);
  const remote = bareRemote(p);
  const commit = p.git("commit-tree", "4b825dc642cb6eb9a060e54bf8d69288fbee4904", "-m", "shelf").trim();
  p.git("push", "-q", "origin", `${commit}:refs/trickster/drawings/menu`, `${commit}:refs/trickster/drawings/other`);
  const line = /git fetch origin '(\+?refs\/trickster\/drawings\/\*:refs\/trickster\/drawings\/\*)'/.exec(fs.readFileSync(path.join(ROOT, "README.md"), "utf8"));
  assert.ok(line, "README.md names the git line that fetches all drawings");
  assert.ok(!line[1].startsWith("+"), "without a plus: a shelf not sent yet is never overwritten");
  const fresh = path.join(p.dir, "plain é");
  gitIn(p.dir, "clone", "-q", "--no-local", remote, fresh);
  gitIn(fresh, "fetch", "-q", "origin", line[1]);
  assert.deepEqual(drawingRefs(fresh), ["refs/trickster/drawings/menu", "refs/trickster/drawings/other"]);
});
