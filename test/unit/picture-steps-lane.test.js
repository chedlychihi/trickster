// Picture steps (docs/features/screen-work.md, story #670), Test plan 3 and 4 for the screenshot lane: `ui.screenshotLane.pages`
// entries { name, path, steps } through the fake screenshotter (test/helpers/fake-shooter.js, called `fake(urls, stepsPerUrl)`;
// it fails a click on "[data-missing]" on both sides and on "[data-missing-before]" on the base side only).
// Lines the tests fix: a failed page on the base side is one line "screenshots: before <name>: <step error>", on the branch
// side the lane is "screenshots: red (…)" naming each failed page and its step error; the lane keeps the pictures it has.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { uiProject, pictures } = require("../helpers/ui-project");

const menu = (name, path, steps) => ({ name, path, steps });
const labels = (p) => pictures(p).map((one) => one.label);
const texts = (p) => pictures(p).map((one) => fs.readFileSync(one.path).subarray(8).toString());

test("lane: an entry's name labels its pictures, and the fake screenshotter gets its steps beside each url", async (t) => {
  const steps = [{ click: "summary" }, { key: "Escape" }];
  const p = await uiProject(t, { ui: { pages: ["/", menu("needs menu", "/cart", steps), { path: "/other" }] } });
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stdout, /screenshots: green/);
  assert.deepEqual(labels(p), ["before /", "before needs menu", "before /other", "after /", "after needs menu", "after /other"]);
  assert.deepEqual(texts(p), ["before /", `before /cart steps=${JSON.stringify(steps)}`, "before /other", "after /", `after /cart steps=${JSON.stringify(steps)}`, "after /other"],
    "a page without steps gets [], the page with steps its steps");
});

test("lane: a page whose steps fail on the base side is one logged line; the lane stays green with every other picture", async (t) => {
  const p = await uiProject(t, { ui: { pages: ["/", menu("needs menu", "/cart", [{ click: "[data-missing-before]" }])] } });
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stdout, /screenshots: green/);
  const lines = run.stdout.split("\n").filter((line) => line.includes('step 1 (click "[data-missing-before]"): no element'));
  assert.equal(lines.length, 1, run.stdout);
  assert.match(lines[0], /^screenshots: .*needs menu/);
  assert.deepEqual(labels(p), ["before /", "after /", "after needs menu"]);
});

test("lane: a page whose steps fail on the branch side makes the lane red naming each failed page, and keeps the other pictures", async (t) => {
  const pages = ["/", menu("menu a", "/cart", [{ click: "[data-missing]" }]), menu("menu b", "/other", [{ waitMs: 0 }, { click: "[data-missing]" }])];
  const p = await uiProject(t, { ui: { pages } });
  const run = p.run("check");
  assert.equal(run.status, 1, run.stderr + run.stdout);
  const red = run.stdout.split("\n").find((line) => line.startsWith("screenshots: red")) || "";
  assert.match(red, /menu a.*step 1 \(click "\[data-missing\]"\): no element/, run.stdout);
  assert.match(red, /menu b.*step 2 \(click "\[data-missing\]"\): no element/, run.stdout);
  assert.deepEqual(labels(p), ["before /", "after /"], "the pictures the lane has stay on the story");
  assert.equal(p.worktrees(), 2, "the base worktree is removed");
});

test("lane: an object entry's path on another origin is red before anything starts", async (t) => {
  const p = await uiProject(t, { ui: { pages: ["/", menu("menu", "//evil.test/x", [{ waitMs: 0 }])] } });
  const run = p.run("check");
  assert.equal(run.status, 1, run.stderr + run.stdout);
  assert.match(run.stdout, /screenshots: red .*origin/);
  assert.deepEqual(p.started(), []);
});
