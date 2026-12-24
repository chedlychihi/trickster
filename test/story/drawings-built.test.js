// What a Built: line may and may not take (docs/specs/pictures-apart-builder.md, story #1252): only what `drawings built`
// listed on it, never for a line in prose, and it never covers a redrawn target. Real commands, temp projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, bareRemote } = require("../helpers/project");
const { PICS, png, draw, ok, entry, entries, shelf } = require("../helpers/drawings");
const { UI, scene, page, onMain, PROSE, doneStory, upkeep } = require("../helpers/drawings-current-scene");
const { readTargets } = require("../../scripts/lib/ui-targets");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

test("a prose line \"Built: tests pass.\" is never the built screen: the upkeep keeps the drawing", { timeout: 180000 }, (t) => {
  const p = scene(t, tpls, [doneStory()]);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")]]);
  bareRemote(p);
  onMain(p, p.text(1, saved["a.png"], { owner: "agreed" }) + PROSE);
  upkeep(p);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["a.png"]));
});

test("built keeps a prose Built: line and lists the drawing with its page", { timeout: 180000 }, (t) => {
  const p = scene(t, tpls, undefined, { ui: UI });
  p.spec();
  const saved = p.keep("ready-1", [["menu.png", png("drawing")], ["menu.html", "<p>é</p>\n"]]);
  p.spec(saved["menu.png"]);
  ok(p.cli(["spec-ready", "1", "--agreed"]));
  fs.appendFileSync(p.file, PROSE);
  const shot = path.join(p.dir, "shot é.png");
  fs.writeFileSync(shot, png("real"));
  ok(p.cli(["picture", "1", shot, "--label", "After: menu 1440"]));
  ok(p.cli(["drawings", "built", "ready-1"]));
  const text = fs.readFileSync(p.file, "utf8");
  assert.match(text, /^Built: tests pass\.\r?$/m, "the prose line stays");
  const listed = /^Built: docs\/specs\/pictures\/.*\(#1, replaces (.*)\)\r?$/m.exec(text);
  assert.ok(listed, text);
  assert.deepEqual(listed[1].split(", ").sort(), entries(saved["menu.png"], saved["menu.html"]));
});

test("a redraw under the same name after the upkeep keeps its picture and its page, also an unchanged one", { timeout: 180000 }, (t) => {
  const p = scene(t, tpls, [doneStory()]);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["a.html", "<p>a</p>\n"], ["real.png", png("real")]]);
  bareRemote(p);
  onMain(p, p.text(1, saved["a.png"], { built: saved["real.png"], replaces: `${entry(saved["a.png"])}, ${entry(saved["a.html"])}`, owner: "agreed" }));
  upkeep(p);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["real.png"]));
  const next = p.keep("ready-1", [["a.png", png("a again")], ["a.html", "<p>a</p>\n"]]);
  upkeep(p);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["real.png"], next["a.png"], next["a.html"]));
});

test("a listed style sheet that a page outside the list names stays at the upkeep", { timeout: 180000 }, (t) => {
  const p = scene(t, tpls, [doneStory()]);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["a.html", page("shared.css")], ["shared.css", "p {}\n"], ["next.html", page("shared.css")], ["real.png", png("real")]]);
  bareRemote(p);
  const replaces = [saved["a.png"], saved["a.html"], saved["shared.css"]].map(entry).join(", ");
  onMain(p, p.text(1, saved["a.png"], { built: saved["real.png"], replaces, owner: "agreed" }));
  upkeep(p);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["real.png"], saved["next.html"], saved["shared.css"]));
});

test("a Built: line that lists nothing removes nothing, and the upkeep says so", { timeout: 180000 }, (t) => {
  const p = scene(t, tpls, [doneStory()]);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["real.png", png("real")]]);
  bareRemote(p);
  onMain(p, p.text(1, saved["a.png"], { built: saved["real.png"], replaces: false, owner: "agreed" }));
  assert.match(upkeep(p), /ready-1\.md kept: its Built: line lists nothing it replaces/);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["a.png"], saved["real.png"]));
});

test("a confirmed drawing that was redrawn stays refused when a Built: line stands there; only a missing one reads Built:", { timeout: 120000 }, (t) => {
  const p = scene(t, tpls);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["real.png", png("real")]]);
  const text = p.text(1, saved["a.png"], { built: saved["real.png"] });
  draw(p.wt, "a.png", png("redrawn"));
  assert.match(readTargets(text, p.wt, { story: 1 }).reason, /a\.png changed since confirmed/);
  const two = text.replace(`Targets: ${saved["a.png"]}`, `Targets: ${PICS}/gone.png@abcdef1, ${saved["a.png"]}`);
  assert.match(readTargets(two, p.wt, { story: 1 }).reason, /a\.png changed since confirmed/, "a missing one first hides nothing");
  const outside = text.replace(`Targets: ${saved["a.png"]}`, "Targets: ../out.png@abcdef1");
  assert.ok(readTargets(outside, p.wt, { story: 1 }).reason, "a path outside stays refused");
});

test("what a Built: line names stays, also when its own list names it", { timeout: 180000 }, (t) => {
  const p = scene(t, tpls, [doneStory()]);
  p.spec();
  const saved = p.keep("ready-1", [["a.png", png("a")], ["real.png", png("real")]]);
  bareRemote(p);
  onMain(p, p.text(1, saved["a.png"], { built: saved["real.png"], replaces: `${entry(saved["real.png"])}, ${entry(saved["a.png"])}`, owner: "agreed" }));
  upkeep(p);
  assert.deepEqual(shelf(p.wt, "ready-1"), entries(saved["real.png"]));
});
