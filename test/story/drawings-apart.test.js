// Journey drawings-apart (docs/specs/pictures-apart.md, Spec values 1 to 3 and 6, Test plan; story #1252): a new drawing is
// kept on the spec's shelf beside the main branch, never committed, and found again by its fingerprint. Real command, a temp
// project whose story #1 works on feature/x in p.wt. The spec is docs/specs/ready-1.md, so its shelf is "ready-1".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, bareRemote } = require("../helpers/project");
const { inbox, idea } = require("../helpers/inbox-work");
const { readySpec, specText, cardFile } = require("../helpers/spec-ready");
const { cleaning } = require("../helpers/own-cleanup");
const { PICS, at, png, draw, run, drawings, ok, save, entries, shelf, drawingRefs } = require("../helpers/drawings");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const HEAD_LINE = "Not included: a dashboard view";

/** p.spec(targets, more): the spec committed on feature/x, its head carrying `Targets: <targets>`; no Owner line unless `owner` */
function scene(t, { uxReviewer = false } = {}) {
  const config = { branches: { base: "main" }, ui: { screenshotLane: { command: "node screens.js", url: "http://localhost:1" }, uxReviewer, files: ["src/**/*.html"] } };
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })], { config, template: tpls });
  const main = p.git("rev-parse", "main").trim().slice(0, 9);
  p.spec = (targets, { confirmed = true, more = [], owner = null, touches = "src/cart.js" } = {}) => {
    let text = specText(1, { at: main, owner, parts: { Touches: `- \`${touches}\`` } });
    if (targets) {
      const first = targets.split("@")[0];
      text = text.replace(HEAD_LINE, [HEAD_LINE, `Targets: ${targets}${confirmed ? " (owner confirmed)" : ""}`, `States: full ${first}; empty none: never empty; narrow none: one column`, ...more].join("\n"));
    }
    return readySpec(p, 1, { branch: "feature/x", text });
  };
  p.yes = () => p.cli(["spec-ready", "1", "--agreed"]);
  p.cardSave = () => p.cli(["card", "save", "1", cardFile(p)]);
  p.status = () => p.git("-C", p.wt, "status", "--porcelain", "--untracked-files=all").trim();
  return p;
}
const empty = (root) => fs.rmSync(path.join(root, ...PICS.split("/")), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
const bytes = (root, name) => fs.readFileSync(at(root, name));

test("a saved drawing lies on the spec's shelf, git shows nothing, and its printed piece is agreed", { timeout: 120000 }, (t) => {
  const p = scene(t);
  p.spec();
  draw(p.wt, "menu.png", png("one é"));
  draw(p.wt, "menu.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]));
  draw(p.wt, "menu.html", "<link rel=\"stylesheet\" href=\"menu.css\"><p>é</p>\n");
  draw(p.wt, "menu.css", "p { margin: 0 }\n");
  const pieces = save(p.wt, "ready-1", ["menu.png", "menu.jpg", "menu.html", "menu.css"]);
  save(p.wt, "ready-1", ["menu.png"]);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(...Object.values(pieces)));
  assert.equal(p.git("rev-list", "--count", drawingRefs(p.wt)[0]).trim(), "1", "one commit without a parent");
  assert.equal(p.status(), "", "nothing for git to commit");
  const exclude = fs.readFileSync(path.join(p.main, ".git", "info", "exclude"), "utf8").split(/\r?\n/);
  assert.equal(exclude.filter((line) => line === `/${PICS}/`).length, 1, "the ignore line, once");
  p.spec(pieces["menu.png"]);
  ok(p.yes());
});

test("an emptied folder is filled again by card save and by a new story folder; a file with other bytes is never overwritten; a wrong fingerprint is missing", { timeout: 180000 }, (t) => {
  const p = scene(t);
  p.spec();
  draw(p.wt, "menu.png", png("one"));
  const piece = save(p.wt, "ready-1", ["menu.png"])["menu.png"];
  p.spec(piece);
  ok(p.yes());
  empty(p.wt);
  ok(p.cardSave());
  assert.deepEqual(bytes(p.wt, "menu.png"), png("one"), "card save brought it back");

  fs.writeFileSync(at(p.wt, "menu.png"), png("not saved yet"));
  p.cardSave();
  drawings(p.wt, ["get", piece]);
  assert.deepEqual(bytes(p.wt, "menu.png"), png("not saved yet"), "work that git does not hold stays");

  empty(p.wt);
  p.spec(`${PICS}/menu.png@0000000`, { touches: "src/menu.html" }); // a screen file: only then the ready check reads pictures
  const refused = p.yes();
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.match(`${refused.stdout}${refused.stderr}`, /menu\.png missing/);

  p.spec(piece);
  bareRemote(p);
  p.git("worktree", "remove", "--force", p.wt);
  const folder = path.join(p.dir, "new folder é");
  ok(run(p.main, ["worktree", "add", "1", "--at", folder], p.env));
  assert.deepEqual(bytes(folder, "menu.png"), png("one"), "the new story folder holds the picture");
});

test("a tracked drawing works as before, is still found after git rm, and a new one beside it goes to the shelf", { timeout: 120000 }, (t) => {
  const p = scene(t);
  p.spec();
  const sha = draw(p.wt, "old.png", png("tracked é"));
  p.git("-C", p.wt, "add", `${PICS}/old.png`);
  p.git("-C", p.wt, "commit", "-q", "-m", "drawing");
  p.spec(`${PICS}/old.png@${sha}`);
  ok(p.yes());
  ok(p.cardSave());
  assert.equal(p.status(), "", "a tracked drawing is left as it is");

  p.git("-C", p.wt, "rm", "-q", "-r", PICS);
  p.git("-C", p.wt, "commit", "-q", "-m", "drawings out of git");
  empty(p.wt);
  ok(p.cardSave());
  assert.deepEqual(bytes(p.wt, "old.png"), png("tracked é"), "the history still holds it");

  draw(p.wt, "new.png", png("new"));
  const fresh = save(p.wt, "ready-1", ["new.png"])["new.png"];
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(fresh));
  assert.equal(p.status(), "", "neither is something to commit");
});

test("the draft read holds by fingerprint: a changed target or component picture is refused, the same ones are agreed", { timeout: 180000 }, (t) => {
  const p = scene(t, { uxReviewer: true });
  p.spec();
  const one = (name, word) => { draw(p.wt, name, png(word)); return save(p.wt, "ready-1", [name])[name]; };
  const target = one("menu.png", "one"), part = one("row.png", "row one");
  const spec = (targets, component, confirmed = true) => p.spec(targets, { confirmed, more: [`Components: row ${component}`] });
  spec(target, part, false); // at the draft read the line is not confirmed yet
  p.record(1, "verdict", { role: "ux-reviewer", verdict: "APPROVED", sha: p.git("rev-parse", "feature/x").trim() });
  for (const [targets, component, name] of [[one("menu.png", "two"), part, "menu.png"], [target, one("row.png", "row two"), "row.png"]]) {
    spec(targets, component);
    const refused = p.yes();
    assert.notEqual(refused.status, 0, refused.stdout);
    assert.ok(refused.stderr.includes(name) && /draft read/i.test(refused.stderr), refused.stderr);
  }
  one("menu.png", "one");
  one("row.png", "row one");
  spec(target, part);
  ok(p.yes());
});

test("save refuses a link, a path outside the folder, a false picture, a page with a token, 11 MB and an unknown spec, and keeps the shelf", { timeout: 180000 }, (t) => {
  const p = scene(t);
  p.spec();
  draw(p.wt, "good.png", png("good"));
  const good = save(p.wt, "ready-1", ["good.png"])["good.png"];
  const outside = path.join(p.dir, "outside é");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "o.png"), png("outside"));
  fs.symlinkSync(outside, at(p.wt, "away"), "junction");
  fs.writeFileSync(path.join(p.wt, "docs", "specs", "x.png"), png("x"));
  draw(p.wt, "text.png", "only text é");
  const token = `<p>${"ghp_" + "a1B2".repeat(9)}</p>\n`; // built here: the repository's own scan must not see one
  draw(p.wt, "token.html", token);
  draw(p.wt, "hidden.html", `\0${token}`);
  draw(p.wt, "huge.png", Buffer.concat([png("huge"), Buffer.alloc(11 * 1024 * 1024)]));
  const cases = [["ready-1", "away/o.png", /link/i], ["ready-1", "../x.png", /outside|folder/i], ["ready-1", "text.png", /picture|png/i],
    ["ready-1", "token.html", /secret|token/i], ["ready-1", "hidden.html", /secret|zero|binary|not text/i], ["ready-1", "huge.png", /10 MB/i],
    ["nope", "good.png", /spec/i]];
  for (const [spec, name, why] of cases) {
    const done = drawings(p.wt, ["save", spec, `${PICS}/${name}`]);
    assert.notEqual(done.status, 0, `${name}: ${done.said}`);
    assert.match(done.stderr, why, `${spec} ${name}`);
  }
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(good));
  assert.equal(drawingRefs(p.wt).length, 1, "no other shelf");
});

test("worktree remove keeps a folder with a drawing never saved and names it; a picture git holds does not keep it", { timeout: 180000 }, (t) => {
  const p = cleaning(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), `/${PICS}/\n`); // the line of Spec value 1
  draw(p.tree, "never.png", png("never saved é"));
  p.mergedOnGitHub();
  p.age();
  const kept = p.run("worktree", ["remove", "1"]);
  assert.notEqual(kept.status, 0, p.say(kept));
  assert.match(p.say(kept), /never\.png/);
  assert.deepEqual(bytes(p.tree, "never.png"), png("never saved é"));

  fs.rmSync(at(p.tree, "never.png"));
  draw(p.tree, "held.png", png("held"));
  p.git("-C", p.tree, "hash-object", "-w", "--no-filters", at(p.tree, "held.png"));
  p.age();
  const gone = p.run("worktree", ["remove", "1"]);
  assert.equal(gone.status, 0, p.say(gone));
});
