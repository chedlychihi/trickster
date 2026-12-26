// Journey board-openers (docs/specs/board-one-parts.md, values 4 and 5, #1346). Each title names the part that turns it green.
// early: the second test reads every .jsx file of dashboard-src
const { world, open, need, section, live } = require("../helpers/board-sections-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { Element } = require("../helpers/fake-dom");

test("#1346 A: a click on a section's head opens it and the next closes it, said by aria-expanded on the head and data-open on the box", { timeout: 120000 }, async (t) => {
  const page = await open(t, await world(t).server());
  const box = need(page, '[data-section="plan"]'), head = need(page, '[data-section="plan"] summary');
  const said = () => [head.getAttribute("aria-expanded"), box.hasAttribute("data-open"), box.hasAttribute("open")].join();
  head.click();
  await page.until(() => said() === "true,true,true", 6000, `opened: ${said()}`);
  head.click();
  await page.until(() => said() === "false,false,false", 6000, `closed: ${said()}`);
});

/** A second version of a shared part, by its mark in a line of .jsx */
const SECOND = [["<details", /<details\b/], ["aria-expanded", /^(?!.*aria-haspopup).*aria-expanded/], ['name="right"', /name="right"/], ["data-list-foot", /data-list-foot/], ["lfb", /\blfb\b/]];

test("#1346 D: outside dashboard-src/shared no screen has its own opener or list foot", () => {
  const src = path.join(ROOT, "dashboard-src");
  const files = fs.readdirSync(src, { recursive: true }).map(String).filter((name) => name.endsWith(".jsx") && !/^shared[\\/]/.test(name));
  const found = files.flatMap((name) => fs.readFileSync(path.join(src, name), "utf8").split("\n")
    .flatMap((line, at) => SECOND.filter(([, mark]) => mark.test(line)).map(([word]) => `${name.replaceAll("\\", "/")}:${at + 1} ${word}`)));
  assert.deepEqual(found, []);
});

test("#1405: an opening track grows from its closed height, never from its open one", { timeout: 120000 }, async (t) => {
  const real = Element.prototype.getBoundingClientRect, had = Element.prototype.animate, grown = [];
  Element.prototype.getBoundingClientRect = function at() { // a track is 50 high, its drawn stories 100 more
    if (!this.hasAttribute("data-track")) return real.call(this);
    const height = this.querySelector(".op-body").hasAttribute("hidden") ? 50 : 150;
    return { x: 0, y: 0, left: 0, top: 0, right: 100, bottom: height, width: 100, height };
  };
  Element.prototype.animate = function animate(frames) { if (this.hasAttribute("data-track")) grown.push(Array.from(frames, (one) => one.height).join(" to ")); return { cancel() {} }; };
  t.after(() => { Element.prototype.getBoundingClientRect = real; if (had) Element.prototype.animate = had; else delete Element.prototype.animate; });
  const w = world(t);
  w.track("Speed", w.add("one"), w.add("two"));
  const page = await open(t, await w.server());
  await section(page, "plan", "[data-track-toggle]");
  await page.until(() => !page.$("[data-plan-skeleton]"), 6000, "the plan read");
  need(page, "[data-track-toggle]").click();
  await page.until(() => live(page, "[data-track-story]"), 6000, "the stories");
  assert.equal(grown[0], "50px to 150px");
});
