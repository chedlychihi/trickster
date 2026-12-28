// Picture steps (docs/features/screen-work.md, story #670), Test plan 1, 2 and 4: the config check of
// ui.screenshotLane.pages, the step validator and runner (scripts/lib/browser-steps.js) against a recording send(),
// the lane's page entries (pageUrls) and the readers of ui.reference.pages.
// Interfaces the tests fix (the spec leaves the names; see the hand-off 670-test-writer.md):
//   scripts/lib/browser-steps.js: validateSteps(steps, at) -> ["<at>[i]: <problem>", …] ([] when valid);
//     runSteps(send, sessionId, steps) -> resolves, or rejects with Error("step <n> (<kind> <json value>): <problem>"), n from 1
//   scripts/lanes/screenshots.js: pageUrls(lane) -> { entries: [{ name, path, steps, url }] } or { error }
// The shot CLI and shoot.js: test/unit/picture-steps-shot.test.js; the lane: test/unit/picture-steps-lane.test.js; a real browser:
// test/unit/picture-steps-journey.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");

// Required inside each test: a module not built yet fails its own tests, never the whole file
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const PAGES = "ui.screenshotLane.pages";
const lane = (pages) => ({ command: "node server.js", url: "http://127.0.0.1:4000", pages });
const errorsOf = (pages) => lib("lib", "config").validateConfig({ version: 1, trickster: PIN, ui: { screenshotLane: lane(pages) } });
const click = (selector) => ({ click: selector });

// ---------- 1. Config check

test("config: a string, { path } and { name, path, steps } entries are accepted, and so are repeated strings", () => {
  assert.deepEqual(errorsOf(["/", "/"]), [], "a string config stays valid, repeats included");
  assert.deepEqual(errorsOf([{ path: "/" }]), []);
  assert.deepEqual(errorsOf(["/", { name: "needs menu", path: "/cart", steps: [click("[data-ui=menu] summary"), { key: "Escape" }, { waitMs: 100 }] }]), []);
  assert.deepEqual(errorsOf([{ path: "/", steps: [] }, { name: "x".repeat(100), path: "/b", steps: [{ key: "a", ctrl: true }, { key: "Tab", shift: true }] }]), []);
});

const REFUSED = [
  ["an unknown key", [{ path: "/", colour: "red" }], `${PAGES}[0].colour: unknown key`],
  ["a missing path", [{ name: "menu" }], `${PAGES}[0].path: missing`],
  ["a path that is no string", [{ path: 5 }], `${PAGES}[0].path`],
  ["an empty path", ["/", { path: "" }], `${PAGES}[1].path`],
  ["a duplicate name", [{ name: "menu", path: "/" }, { name: "menu", path: "/b" }], new RegExp(`^${PAGES.replace(/\./g, "\\.")}\\[1\\]\\.name: .*twice`)],
  ["a name that repeats another entry's default (its path)", [{ path: "/a" }, { name: "/a", path: "/b" }], new RegExp(`^${PAGES.replace(/\./g, "\\.")}\\[1\\]\\.name: .*twice`)],
  ["a name with a quote", [{ name: 'say "hi"', path: "/" }], `${PAGES}[0].name`],
  ["a name with a line break", [{ name: "two\nlines", path: "/" }], `${PAGES}[0].name`],
  ["a name of 101 characters", [{ name: "x".repeat(101), path: "/" }], `${PAGES}[0].name`],
  ["an empty name", [{ name: "", path: "/" }], `${PAGES}[0].name`],
  ["21 steps", ["/", "/b", { path: "/c", steps: Array.from({ length: 21 }, () => ({ waitMs: 1 })) }], new RegExp(`^${PAGES.replace(/\./g, "\\.")}\\[2\\]\\.steps: .*20`)],
  ["a step of two kinds", [{ path: "/", steps: [{ click: "a", key: "Enter" }] }], new RegExp(`\\.steps\\[0\\]: .*exactly one`)],
  ["a step of no kind", [{ path: "/", steps: [{}] }], new RegExp(`\\.steps\\[0\\]: .*exactly one`)],
  ["a step that is no object", [{ path: "/", steps: ["click"] }], `${PAGES}[0].steps[0]`],
  ["an unknown key name", ["/", "/b", { path: "/c", steps: [{ waitMs: 0 }, { key: "F13" }] }], `${PAGES}[2].steps[1]: unknown key "F13"`],
  ["waitMs 5001", [{ path: "/", steps: [{ waitMs: 5001 }] }], new RegExp(`\\.steps\\[0\\]: .*waitMs.*0 to 5000`)],
  ["waitMs -1", [{ path: "/", steps: [{ waitMs: -1 }] }], new RegExp(`\\.steps\\[0\\]: .*waitMs.*0 to 5000`)],
  ["waitMs 1.5", [{ path: "/", steps: [{ waitMs: 1.5 }] }], new RegExp(`\\.steps\\[0\\]: .*waitMs.*0 to 5000`)],
  ["a 201-character selector", [{ path: "/", steps: [click("a".repeat(201))] }], new RegExp(`\\.steps\\[0\\]: .*click.*200`)],
  ["an empty selector", [{ path: "/", steps: [click("")] }], `${PAGES}[0].steps[0]`],
];
for (const [name, pages, expected] of REFUSED) {
  test(`config: refuses ${name}, naming the entry`, () => {
    const errors = errorsOf(pages);
    const found = errors.some((error) => (expected instanceof RegExp ? expected.test(error) : error.startsWith(expected)));
    assert.ok(found, `${String(expected)} in ${JSON.stringify(errors)}`);
  });
}

test("config: a 200-character selector and 20 steps are accepted", () => {
  const steps = Array.from({ length: 20 }, () => click("a".repeat(200)));
  assert.deepEqual(errorsOf([{ path: "/", steps }]), []);
});

test("validateSteps: names each bad step by its index under the given prefix", () => {
  const { validateSteps } = lib("lib", "browser-steps");
  assert.deepEqual(validateSteps([click("a"), { key: "F13" }], "steps"), ['steps[1]: unknown key "F13"']);
  assert.deepEqual(validateSteps([{ key: "Escape" }, { key: "a", shift: true }, { waitMs: 5000 }], "steps"), []);
  assert.match(validateSteps("no list", "steps").join("\n"), /^steps: /, "a file that holds no list is refused too");
});

// ---------- 2. The runner

/** A recording send(): evaluate(params) answers the Runtime.evaluate calls, every other call answers {} */
function recorder(evaluate = () => ({ result: { type: "object", value: { x: 40, y: 60 } } })) {
  const calls = [];
  const send = async (method, params, sessionId) => { calls.push({ method, params, sessionId }); return method === "Runtime.evaluate" ? evaluate(params) : {}; };
  return { calls, send };
}
const methods = (calls) => calls.map((call) => call.method);

test("runSteps: a click is one lookup (selector as a JSON string, scrolled into view, rect centre) then three mouse events", async () => {
  const { runSteps } = lib("lib", "browser-steps");
  const { calls, send } = recorder();
  const selector = "[data-ui=menu] summary";
  await runSteps(send, "s1", [click(selector)]);
  assert.deepEqual(methods(calls), ["Runtime.evaluate", ...Array(3).fill("Input.dispatchMouseEvent")]);
  const { expression, returnByValue } = calls[0].params;
  assert.equal(returnByValue, true);
  assert.ok(expression.includes(`document.querySelector(${JSON.stringify(selector)})`), expression);
  assert.match(expression, /scrollIntoView\(\s*\{\s*block:\s*"center"\s*\}\s*\)/);
  assert.match(expression, /getBoundingClientRect\(\)/);
  assert.deepEqual(calls.slice(1).map((call) => call.params.type), ["mouseMoved", "mousePressed", "mouseReleased"]);
  for (const call of calls.slice(1)) assert.deepEqual([call.params.x, call.params.y], [40, 60]);
  for (const call of calls.slice(2)) assert.deepEqual([call.params.button, call.params.clickCount], ["left", 1]);
  assert.ok(calls.every((call) => call.sessionId === "s1"), "every call goes to the page's session");
});

test("runSteps: a key is a keyDown then a keyUp with key, code, windowsVirtualKeyCode and modifiers", async () => {
  const { runSteps } = lib("lib", "browser-steps");
  const { calls, send } = recorder();
  await runSteps(send, "s1", [{ key: "Escape" }, { key: "Tab", shift: true }, { key: "a" }, { key: "a", ctrl: true }]);
  assert.deepEqual(methods(calls), Array(8).fill("Input.dispatchKeyEvent"));
  const [esc, escUp, tab, tabUp, a, aUp, ctrlA] = calls.map((call) => call.params);
  assert.deepEqual([esc.type, escUp.type], ["keyDown", "keyUp"]);
  assert.deepEqual([esc.key, esc.code, esc.windowsVirtualKeyCode, esc.modifiers], ["Escape", "Escape", 27, 0]);
  assert.equal(esc.text, undefined, "a named key carries no text");
  assert.deepEqual([tab.key, tab.windowsVirtualKeyCode, tab.modifiers, tabUp.modifiers], ["Tab", 9, 8, 8], "shift is modifier bit 8");
  assert.deepEqual([a.key, a.text, a.modifiers, aUp.type], ["a", "a", 0, "keyUp"], "a printable character carries text");
  assert.equal(ctrlA.modifiers, 2, "ctrl is modifier bit 2");
});

test("runSteps: a wait sends nothing; click, key and wait run in the order given", async () => {
  const { runSteps } = lib("lib", "browser-steps");
  const wait = recorder();
  await runSteps(wait.send, "s1", [{ waitMs: 0 }]);
  assert.deepEqual(wait.calls, []);
  const { calls, send } = recorder();
  await runSteps(send, "s1", [click("a"), { waitMs: 0 }, { key: "Enter" }]);
  assert.deepEqual(methods(calls), ["Runtime.evaluate", ...Array(3).fill("Input.dispatchMouseEvent"), ...Array(2).fill("Input.dispatchKeyEvent")]);
});

test("runSteps: a selector with quotes and \");alert(1)// is one JSON string and fails as an invalid selector", async () => {
  const { runSteps } = lib("lib", "browser-steps");
  const selector = `[data-x="a'b"]");alert(1)//`;
  const { calls, send } = recorder(() => ({ result: { type: "object", subtype: "error" }, exceptionDetails: { text: "Uncaught", exception: { description: "SyntaxError: not a valid selector" } } }));
  await assert.rejects(runSteps(send, "s1", [click(selector)]), { message: `step 1 (click ${JSON.stringify(selector)}): invalid selector` });
  assert.deepEqual(methods(calls), ["Runtime.evaluate"], "no mouse event after a failed lookup");
  const outside = calls[0].params.expression.split(JSON.stringify(selector)).join("");
  assert.ok(!outside.includes("alert"), `the selector's text outside its JSON string: ${outside}`);
});

test("runSteps: a click on a missing element fails naming the step, and sends no mouse event", async () => {
  const { runSteps } = lib("lib", "browser-steps");
  const { calls, send } = recorder(() => ({ result: { type: "object", value: null } }));
  await assert.rejects(runSteps(send, "s1", [{ waitMs: 0 }, click("[data-x]"), { key: "Escape" }]), { message: 'step 2 (click "[data-x]"): no element' });
  assert.deepEqual(methods(calls), ["Runtime.evaluate"], "the steps after it do not run");
});

// ---------- 4. The lane's entries and the readers of ui.reference.pages

test("pageUrls: every entry is { name, path, steps, url }; a string entry's name is its path and its steps []", () => {
  const { pageUrls } = lib("lanes", "screenshots");
  const steps = [click("summary")];
  const got = pageUrls(lane(["/", { name: "needs menu", path: "/cart?x=1", steps }, { path: "/b" }]));
  assert.deepEqual(got.entries, [
    { name: "/", path: "/", steps: [], url: "http://127.0.0.1:4000/" },
    { name: "needs menu", path: "/cart?x=1", steps, url: "http://127.0.0.1:4000/cart?x=1" },
    { name: "/b", path: "/b", steps: [], url: "http://127.0.0.1:4000/b" },
  ]);
});

test("pageUrls: an object entry's path off the url's origin is refused naming the path, as a string is", () => {
  const { pageUrls } = lib("lanes", "screenshots");
  for (const page of ["//evil.test/x", "http://evil.test/x"]) {
    assert.match(pageUrls(lane(["/", { name: "menu", path: page, steps: [] }])).error || "", new RegExp(`page ${page.replace(/[./]/g, "\\$&")} is not on the url's origin`), page);
  }
});

test("docs: ui.reference.pages pairs with a screenshot page by its path, not by position", () => {
  for (const file of ["rules/feature-spec.md"]) {
    const text = fs.readFileSync(path.join(ROOT, file), "utf8");
    assert.doesNotMatch(text, /by position/, file);
    assert.match(text, /pair(?:s|ed) by (?:the entry's )?path/, file);
  }
});

// ---------- Review round 1: a step's values have the right types

const WRONG_TYPES = [
  ["a key that is an array", { key: ["Escape"] }],
  ["a key that is a number", { key: 5 }],
  ["a key object whose toString says Escape", { key: { toString() { return "Escape"; } } }],
  ["a click selector that is no string", { click: ["a"] }],
  ["a ctrl that is no boolean", { key: "a", ctrl: "yes" }],
  ["a shift that is no boolean", { key: "a", shift: 1 }],
];
for (const [name, step] of WRONG_TYPES) {
  test(`validateSteps and the config check refuse ${name}`, () => {
    assert.equal(lib("lib", "browser-steps").validateSteps([step], "steps").length, 1);
    assert.ok(errorsOf([{ path: "/", steps: [step] }]).some((error) => error.startsWith(`${PAGES}[0].steps[0]`)));
  });
}

// ---------- #1228 Part 2: type, drag, reload

test("validateSteps and the config check take type, drag and reload, and refuse a bad one of each", { timeout: 120000 }, () => {
  const { validateSteps } = lib("lib", "browser-steps");
  const good = [{ type: "é ab" }, { drag: "#card", by: [40, -10] }, { reload: true }];
  assert.deepEqual(validateSteps(good, "steps"), []);
  assert.deepEqual(errorsOf([{ path: "/", steps: good }]), []);
  const bad = [{ type: 5 }, { drag: "#card" }, { drag: "#card", by: [1] }, { drag: "#card", by: ["1", 2] }, { drag: 5, by: [1, 2] }, { reload: "yes" }, { type: "a", reload: true }];
  for (const step of bad) assert.equal(validateSteps([step], "steps").length, 1, JSON.stringify(step));
});

test("runSteps: type sends the text, drag presses on the element and releases `by` away, reload reloads the page", { timeout: 120000 }, async () => {
  const { runSteps } = lib("lib", "browser-steps");
  const keys = recorder();
  await runSteps(keys.send, "s1", [{ type: "é ab" }]);
  const typed = keys.calls.filter((call) => call.method === "Input.insertText" || (call.method === "Input.dispatchKeyEvent" && call.params.type !== "keyUp"));
  assert.equal(typed.map((call) => call.params.text || "").join(""), "é ab");
  const drag = recorder();
  await runSteps(drag.send, "s1", [{ drag: "#card", by: [40, -10] }]);
  const mouse = drag.calls.filter((call) => call.method === "Input.dispatchMouseEvent").map((call) => call.params);
  const down = mouse.findIndex((one) => one.type === "mousePressed"), up = mouse.findIndex((one) => one.type === "mouseReleased");
  assert.deepEqual([mouse[down]?.x, mouse[down]?.y, mouse[up]?.x, mouse[up]?.y], [40, 60, 80, 50]);
  assert.ok(mouse.slice(down + 1, up).some((one) => one.type === "mouseMoved"), "the pointer moves while pressed");
  const reload = recorder();
  await runSteps(reload.send, "s1", [{ reload: true }]);
  assert.ok(methods(reload.calls).includes("Page.reload"), methods(reload.calls).join());
});
