// Journey drawings-current (docs/specs/pictures-apart.md, Spec values 4 and 5, pictures-apart-builder.md; story #1252): only the
// current picture is kept. At the yes a shelf holds what the lines name; after the merge the real screen takes the drawing's
// place. Real commands, a temp project whose story #1 works on feature/x in p.wt; the upkeep case adds a real local origin.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, bareRemote, gitIn } = require("../helpers/project");
const { inbox, idea, story } = require("../helpers/inbox-work");
const { readySpec, specText } = require("../helpers/spec-ready");
const { cardText } = require("../helpers/card");
const { PICS, at, png, draw, ok, save, entries, shelf } = require("../helpers/drawings");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const HEAD_LINE = "Not included: a dashboard view";
const UI = { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, uxReviewer: false, files: ["src/**/*.html"] };
const empty = (root) => fs.rmSync(path.join(root, ...PICS.split("/")), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
const head = (targets, built) => [HEAD_LINE, `Targets: ${targets} (owner confirmed)`, ...(built ? [`Built: ${built} (#1)`] : []),
  `States: full ${targets.split("@")[0]}; empty none: never empty; narrow none: one column`].join("\n");

/** Story #1 on feature/x; p.spec(targets, { built, owner }) commits docs/specs/ready-1.md there */
function scene(t, items = [idea(1, { kind: "feature", link: { branch: "feature/x" } })], config = {}) {
  const p = inbox(t, items, { config: { branches: { base: "main" }, ...config }, template: tpls });
  const main = p.git("rev-parse", "main").trim().slice(0, 9);
  p.text = (id, targets, { built, owner = null } = {}) => {
    const text = specText(id, { at: main, owner });
    return targets ? text.replace(HEAD_LINE, head(targets, built)) : text;
  };
  p.spec = (targets, options) => readySpec(p, 1, { branch: "feature/x", text: p.text(1, targets, options) });
  p.file = path.join(p.wt, "docs", "specs", "ready-1.md");
  /** each [name, data] written into the folder and saved on the shelf of `spec` → { name: piece } */
  p.keep = (spec, files) => {
    for (const [name, data] of files) draw(p.wt, name, data);
    return save(p.wt, spec, files.map(([name]) => name));
  };
  return p;
}
const page = (css) => `<link rel="stylesheet" href="${css}"><p>é</p>\n`;
/** A card with one screen file whose Spec row names ready-1 → its path */
const screenCard = (p, branch) => {
  const file = path.join(p.dir, `card ${branch.replace("/", " ")}.md`);
  fs.writeFileSync(file, cardText({ steps: [["The menu row", "`src/menu.html`", "`test/menu.test.js`"]],
    know: [["Spec", "`docs/specs/ready-1.md`"], ["Don't touch", "`src/core/`"], ["Work in", `branch \`${branch}\`, worktree \`<scratchpad>/x\``]] }));
  return file;
};

test("nothing goes at a save; at the yes only the named picture and its page stay, not the other looks or the version before", { timeout: 120000 }, (t) => {
  const p = scene(t);
  p.spec();
  const first = p.keep("ready-1", [["menu-1.png", png("1")], ["menu-2.png", png("2")], ["menu-3.png", png("3")], ["menu-1.html", "<p>1</p>\n"], ["menu-2.html", "<p>2</p>\n"]]);
  const next = p.keep("ready-1", [["menu-1.png", png("1 again")], ["menu-1.html", "<p>1 again</p>\n"]]);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(...Object.values(first), ...Object.values(next)), "a save removes nothing");
  p.spec(next["menu-1.png"]);
  ok(p.cli(["spec-ready", "1", "--unattended"]));
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(next["menu-1.png"], next["menu-1.html"]));
});

test("at the yes a style sheet that a kept page names stays, one only a removed page names goes", { timeout: 120000 }, (t) => {
  const p = scene(t);
  p.spec();
  const saved = p.keep("ready-1", [["menu-1.png", png("1")], ["menu-1.html", page("tracks-open.css")], ["tracks-open.css", "p { margin: 0 }\n"],
    ["menu-2.png", png("2")], ["menu-2.html", page("other.css")], ["other.css", "p { margin: 1px }\n"]]);
  p.spec(saved["menu-1.png"]);
  ok(p.cli(["spec-ready", "1", "--agreed"]));
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["menu-1.png"], saved["menu-1.html"], saved["tracks-open.css"]));
});

test("built puts the real screen on the shelf and in the spec; the spec's own story reads the drawing, a later fix the built screen", { timeout: 180000 }, (t) => {
  const p = scene(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } }), story(2, { kind: "chore", link: { branch: "feature/a-2-fix" } })], { ui: UI });
  p.spec();
  const drawing = p.keep("ready-1", [["menu.png", png("drawing")]])["menu.png"];
  p.spec(drawing);
  ok(p.cli(["spec-ready", "1", "--agreed"]));
  const after = (word) => {
    const shot = path.join(p.dir, `shot ${word} é.png`);
    fs.writeFileSync(shot, png(word));
    ok(p.cli(["picture", "1", shot, "--label", "After: menu 1440"]));
    return gitIn(p.wt, "hash-object", "--no-filters", shot).trim().slice(0, 7);
  };
  const values = () => /^## Spec values[\s\S]*?(?=^## )/m.exec(fs.readFileSync(p.file, "utf8").replace(/\r/g, ""))[0];
  const before = values();
  const lines = () => fs.readFileSync(p.file, "utf8").split(/\r?\n/).filter((line) => line.startsWith("Built:"));
  const built = (sha) => `${PICS}/ready-1-built-1.png@${sha}`;

  const old = after("screen one");
  assert.match(ok(p.cli(["drawings", "built", "ready-1"])).stdout, /commit/i, "says to commit the spec");
  assert.deepEqual(lines(), [`Built: ${built(old)} (#1, for ${drawing.split("@")[1]})`], "names the drawing it replaces");
  const sha = after("screen two");
  ok(p.cli(["drawings", "built", "ready-1"]));
  assert.deepEqual(lines(), [`Built: ${built(sha)} (#1, for ${drawing.split("@")[1]})`], "the line is replaced");
  assert.equal(values(), before, "outside Spec values: the yes holds");
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(drawing, built(sha)), "both pictures, the older screen gone");
  p.git("-C", p.wt, "commit", "-q", "-m", "built", "--", "docs/specs/ready-1.md");

  ok(p.cli(["card", "save", "2", screenCard(p, "feature/a-2-fix")]));
  empty(p.wt);
  ok(p.cli(["card", "brief", "2"]));
  assert.deepEqual(fs.readFileSync(at(p.wt, "ready-1-built-1.png")), png("screen two"), "a later fix reads Built:");
  assert.ok(!fs.existsSync(at(p.wt, "menu.png")), "not the drawing");
  empty(p.wt);
  ok(p.cli(["card", "save", "1", screenCard(p, "feature/x")]));
  ok(p.cli(["card", "brief", "1"]));
  assert.deepEqual(fs.readFileSync(at(p.wt, "menu.png")), png("drawing"), "the own story reads Targets:");
});

test("the own story reads Built: when its drawing is gone", { timeout: 120000 }, (t) => {
  const p = scene(t, undefined, { ui: UI });
  p.spec();
  const real = p.keep("ready-1", [["ready-1-built-1.png", png("screen")]])["ready-1-built-1.png"];
  p.spec(`${PICS}/menu.png@abcdef1`, { built: real, owner: "agreed" });
  empty(p.wt);
  ok(p.cli(["card", "save", "1", screenCard(p, "feature/x")]));
  ok(p.cli(["card", "brief", "1"]));
  assert.deepEqual(fs.readFileSync(at(p.wt, "ready-1-built-1.png")), png("screen"));
});

test("the upkeep after a merge made elsewhere takes the drawing and keeps the built screen; no Built: line or an open branch on the spec keeps all", { timeout: 180000 }, (t) => {
  const when = new Date().toISOString();
  const done = story(1, { kind: "chore", stage: "done", doneAt: when, resolution: { kind: "done", by: "claude", at: when } });
  const p = scene(t, [done, story(3, { kind: "chore", link: { branch: "feature/y" } })]);
  const specs = path.join(p.wt, "docs", "specs");
  fs.mkdirSync(specs, { recursive: true });
  for (const id of [1, 2, 3]) fs.writeFileSync(path.join(specs, `ready-${id}.md`), p.text(id));
  const one = p.keep("ready-1", [["a.png", png("a")], ["a.html", "<p>a</p>\n"], ["a-built.png", png("a real")], ["a-next.png", png("a next")]]);
  const two = p.keep("ready-2", [["b.png", png("b")]]);
  const three = p.keep("ready-3", [["c.png", png("c")], ["c-built.png", png("c real")]]);
  fs.writeFileSync(path.join(specs, "ready-1.md"), p.text(1, one["a.png"], { built: one["a-built.png"], owner: "agreed" }));
  fs.writeFileSync(path.join(specs, "ready-2.md"), p.text(2, two["b.png"], { owner: "agreed" }));
  fs.writeFileSync(path.join(specs, "ready-3.md"), p.text(3, three["c.png"], { built: three["c-built.png"], owner: "agreed" }));
  p.git("-C", p.wt, "add", "docs/specs");
  p.git("-C", p.wt, "commit", "-q", "-m", "specs");
  const remote = bareRemote(p);
  p.git("push", "-q", "origin", "feature/x");

  // a squash merge and a second branch, made on another computer: this clone's origin/main is stale
  const other = path.join(p.dir, "other é");
  const git = (...args) => gitIn(other, ...args);
  gitIn(p.dir, "clone", "-q", "--no-local", "-c", "core.autocrlf=false", remote, other);
  git("config", "user.email", "o@example.com");
  git("config", "user.name", "o");
  git("config", "commit.gpgsign", "false");
  git("checkout", "-q", "-B", "main", "origin/main");
  git("merge", "-q", "--squash", "origin/feature/x");
  git("commit", "-q", "-m", "squash");
  git("push", "-q", "origin", "main");
  git("checkout", "-q", "-b", "feature/y");
  fs.appendFileSync(path.join(other, "docs", "specs", "ready-3.md"), "\nchanged again é\n");
  git("commit", "-q", "-am", "the spec again");
  git("push", "-q", "origin", "feature/y");
  p.git("fetch", "-q", "origin", "feature/y:feature/y");
  fs.writeFileSync(path.join(p.state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));

  ok(p.cli(["watch", "--once"]));
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(one["a-built.png"], one["a-next.png"]), "drawing and page gone; the real screen and a newer draft stay");
  assert.deepEqual(shelf(p.wt, "ready-2"), entries(two["b.png"]), "no Built: line: the drawing stays");
  assert.deepEqual(shelf(p.wt, "ready-3"), entries(three["c.png"], three["c-built.png"]), "an open branch changes the spec: untouched");
});

/** docs/specs/ready-1.md committed on main and pushed, as a commit straight on main leaves it */
const onMain = (p, text) => {
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "specs", "ready-1.md"), text);
  p.git("add", "docs/specs/ready-1.md");
  p.git("commit", "-q", "-m", "spec on main");
  p.git("push", "-q", "origin", "main");
};

test("a redesign of a built screen keeps its new drawing at the upkeep", { timeout: 180000 }, (t) => {
  const when = new Date().toISOString();
  const p = scene(t, [story(1, { kind: "chore", stage: "done", doneAt: when, resolution: { kind: "done", by: "claude", at: when } })]);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["a-built.png", png("a real")], ["b.png", png("b redesign")]]);
  bareRemote(p);
  const built = saved["a-built.png"];
  onMain(p, p.text(1, saved["a.png"], { built, owner: "agreed" }));
  onMain(p, p.text(1, saved["b.png"], { built, owner: "agreed" }));
  fs.writeFileSync(path.join(p.state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));
  ok(p.cli(["watch", "--once"]));
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(built, saved["b.png"], saved["a.png"]), "the new drawing stays");
});

test("a redesign without a yes that reaches main in one squash commit with the Built: line keeps its drawing", { timeout: 180000 }, (t) => {
  const when = new Date().toISOString();
  const p = scene(t, [story(1, { kind: "chore", link: { branch: "feature/x" } })], { ui: UI });
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["b.png", png("b redesign")]]);
  bareRemote(p);
  p.spec(saved["a.png"]);
  ok(p.cli(["spec-ready", "1", "--agreed"]));
  const shot = path.join(p.dir, "shot é.png");
  fs.writeFileSync(shot, png("real"));
  ok(p.cli(["picture", "1", shot, "--label", "After: menu 1440"]));
  ok(p.cli(["drawings", "built", "ready-1"]));
  // the redesign, committed without a yes: the Built: line written for the drawing before it stays
  onMain(p, fs.readFileSync(p.file, "utf8").split(saved["a.png"]).join(saved["b.png"]));
  const stored = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(stored, "utf8"));
  Object.assign(list.items[0], { stage: "done", doneAt: when, resolution: { kind: "done", by: "claude", at: when } });
  fs.writeFileSync(stored, JSON.stringify(list));
  fs.writeFileSync(path.join(p.state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));
  ok(p.cli(["watch", "--once"]));
  assert.ok(shelf(p.wt, "ready-1").includes(entries(saved["b.png"])[0]), "the unbuilt drawing stays");
  assert.ok(!shelf(p.wt, "ready-1").includes(entries(saved["a.png"])[0]), "the built one goes");
});

test("the yes on a redesign drops the Built: line of the screen before", { timeout: 120000 }, (t) => {
  const p = scene(t);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["a-built.png", png("a real")], ["b.png", png("b redesign")]]);
  p.spec(saved["a.png"]);
  p.spec(saved["a.png"], { built: saved["a-built.png"] });
  p.spec(saved["b.png"], { built: saved["a-built.png"] });
  ok(p.cli(["spec-ready", "1", "--agreed"]));
  assert.doesNotMatch(fs.readFileSync(p.file, "utf8"), /^Built:/m);
  assert.ok(shelf(p.wt, "ready-1").includes(entries(saved["b.png"])[0]));
});

test("a yes and drawings built on a branch behind main keep the built screen that main's spec names", { timeout: 180000 }, (t) => {
  const p = scene(t, undefined, { ui: UI });
  p.spec();
  const saved = p.keep("ready-1", [["d.png", png("d")], ["main-built.png", png("main real")]]);
  bareRemote(p);
  onMain(p, p.text(1, saved["d.png"], { built: saved["main-built.png"], owner: "agreed" }));
  p.spec(saved["d.png"]);
  ok(p.cli(["spec-ready", "1", "--agreed"]));
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["d.png"], saved["main-built.png"]), "at the yes");
  p.spec(saved["d.png"], { built: saved["main-built.png"], owner: "agreed" });
  const shot = path.join(p.dir, "shot é.png");
  fs.writeFileSync(shot, png("new real"));
  ok(p.cli(["picture", "1", shot, "--label", "After: menu 1440"]));
  ok(p.cli(["drawings", "built", "ready-1"]));
  assert.ok(shelf(p.wt, "ready-1").includes(entries(saved["main-built.png"])[0]), "at drawings built");
});
