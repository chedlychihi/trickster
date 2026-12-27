// The row a person clicked stays where it is on the screen, also when another one above it closes (docs/specs/board-hotfix.md, value 1)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

test("a click on a row's head scrolls the list back under it while the row above closes; the user's own scroll ends it", async (t) => {
  const listeners = {}, frames = [];
  const before = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame, getComputedStyle: globalThis.getComputedStyle };
  t.after(() => Object.assign(globalThis, before));
  globalThis.document = { addEventListener: (type, run) => { listeners[type] = run; }, removeEventListener: () => {} };
  globalThis.requestAnimationFrame = (run) => frames.push(run);
  globalThis.getComputedStyle = (el) => ({ overflowY: el.overflowY });
  await import(pathToFileURL(path.join(__dirname, "..", "..", "dashboard-src", "shared", "stay.js")).href);
  const list = { overflowY: "auto", scrollTop: 900, scrollHeight: 3000, clientHeight: 600, parentElement: null };
  let above = 1400; // what stands over the clicked row
  const head = { parentElement: list, getBoundingClientRect: () => ({ top: above - list.scrollTop }) };
  const frame = () => frames.splice(0).forEach((run) => run());
  const click = () => listeners.click({ target: { closest: () => head } });

  click();
  above -= 400; frame();
  assert.equal(head.getBoundingClientRect().top, 500, "the row stays");
  above -= 100; frame();
  assert.equal(head.getBoundingClientRect().top, 500, "also while the other row is still closing");

  listeners.wheel?.();
  click();
  listeners.wheel();
  above -= 200; frame();
  assert.equal(head.getBoundingClientRect().top, 300, "a scroll by hand is not fought");

  // a resting list is `hidden` and still a box: its mark says so
  Object.assign(list, { overflowY: "hidden", hasAttribute: (name) => name === "data-wheel" });
  click();
  above -= 100; frame();
  assert.equal(head.getBoundingClientRect().top, 300, "a resting wheel box follows too");
  listeners.wheel();
  frames.length = 0;

  // a page whose clock stands still (the test pages): the following ends by itself
  const now = Date.now;
  t.after(() => { Date.now = now; });
  Date.now = () => 0;
  click();
  let ran = 0;
  while (frames.length && ran < 1000) { frame(); ran += 1; }
  assert.equal(frames.length, 0, "no frame is left asked for");
});
