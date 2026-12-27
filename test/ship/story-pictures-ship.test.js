// #1086 (docs/specs/story-pictures.md, Spec value 3, Test plan "Journey story-pictures-ship"): `trickster ship` asks for the
// After picture of a screen change, in every work profile; only the branch's own screen commits age a picture.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { shipping } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");

const tpls = templateSet(); // each config's fixture built once (#711)
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const HOUR = 3600000;
const UI = { ui: { files: ["web/**"] } };

/** Story #1 on feature/x in a ship fixture; screen files are web/** */
function screen(t, config = UI) {
  const p = shipping(t, { template: tpls, ...config, prGate: { testsFirst: [] } }); // the chore story holds screen code: no tests-first here
  openStore(p.wt).change((list) => addStory(list, { title: "Cart page é", kind: "chore", branch: "feature/x" }));
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n\n## How it was tested\nRan the tests.\n");
  const shot = path.join(p.dir, "shot é.png");
  fs.writeFileSync(shot, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]));
  const story = (...args) => { const done = p.run("story", args); assert.equal(done.status, 0, done.stderr); };
  p.pic = (label) => story("picture", "1", shot, "--label", label);
  p.note = (text) => story("log", "1", "--kind", "note", text);
  /** edits story #1 as stored */
  p.edit = (change) => {
    const file = path.join(p.state, "stories.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    change(data.items[0]);
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  };
  p.age = () => p.edit((item) => { for (const one of [...(item.pictures || []), ...(item.log || [])]) one.at = new Date(Date.now() - HOUR).toISOString(); });
  p.ship = () => p.run("ship", p.args);
  p.passes = (why) => { const done = p.ship(); assert.equal(done.status, 0, `${why}: ${done.stdout}${done.stderr}`); return done; };
  p.refused = (why) => {
    const done = p.ship();
    assert.notEqual(done.status, 0, `${why}: shipped: ${done.stdout}`);
    assert.match(done.stderr, /After: /, `${why}: names the picture: ${done.stderr}`);
    assert.match(done.stderr, /trickster story picture 1 /, `${why}: carries the command`);
    assert.match(done.stderr, /no picture:/, `${why}: carries the line that passes instead`);
    return done;
  };
  return p;
}

/** `run` with every commit it makes dated one hour ahead: newer than any picture taken during the test */
function ahead(run) {
  process.env.GIT_COMMITTER_DATE = new Date(Date.now() + HOUR).toISOString();
  try { return run(); } finally { delete process.env.GIT_COMMITTER_DATE; }
}

test("with 1 builder, on a clone still on light, ship refuses a screen change without its After, naming each final screen, before any push", { timeout: 120000 }, (t) => {
  const p = screen(t, { ...UI, work: { profiles: { normal: { builderCheck: "related", builders: 1 } } } });
  p.pic("Board 1440: final");
  p.commit("web/page.html", "<p>é</p>");
  assert.match(p.refused("no After").stderr, /After: Board 1440/);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim(), "", "nothing pushed");
  p.pic("After: Board 390");
  p.refused("another screen's After");
  p.pic("After: Board 1440");
  p.passes("the named After");
});

test("an After older than the branch's last screen commit does not count; main's commits and other files never age one", { timeout: 120000 }, (t) => {
  const p = screen(t);
  p.pic("After: home");
  p.age();
  p.commit("web/page.html", "<p>é</p>");
  p.refused("an old After");
  p.pic("After: home");
  p.git("checkout", "-q", "main");
  ahead(() => {
    fs.mkdirSync(path.join(p.main, "web"), { recursive: true });
    fs.writeFileSync(path.join(p.main, "web", "other.html"), "<p>main</p>");
    p.git("add", "web");
    p.git("commit", "-qm", "main's screen");
    p.commit("A/input.txt", "text only, later é");
  });
  p.git("push", "-q", "origin", "main");
  p.passes("fresh After");
});

test("a `no picture:` line newer than the last screen change passes and is written once into the PR body; an older one does not", { timeout: 120000 }, (t) => {
  const p = screen(t);
  p.note("no picture: the page needs a login é");
  p.age();
  p.commit("web/page.html", "<p>é</p>");
  p.refused("an old line");
  p.note("no picture: no visible change é");
  p.passes("a newer line");
  p.passes("shipped again");
  const body = fs.readFileSync(p.body, "utf8");
  assert.equal(body.split("no picture: no visible change é").length - 1, 1, body);
  assert.ok(body.indexOf("no picture:") > body.indexOf("## How it was tested"), body);
});

test("only a screen change is asked: a text-only change, a project without ui and the tiny route ship without one", { timeout: 120000 }, (t) => {
  const p = screen(t);
  p.commit("A/input.txt", "text only é");
  p.passes("text only");
  p.commit("web/page.html", "<p>é</p>");
  p.refused("a screen change");
  p.edit((item) => { item.route = { path: "tiny" }; });
  p.passes("the tiny route");
  const plain = screen(t, {});
  plain.commit("web/page.html", "<p>é</p>");
  plain.passes("no ui in the config");
});
