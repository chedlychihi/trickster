// Picture steps (#670): a click, a key, a wait, typed text, a drag or a reload run over the DevTools pipe before a picture.
// Steps are data: the selector reaches the page only as a JSON string inside one fixed expression, never as script.
// Tests: test/unit/picture-steps.test.js, test/unit/picture-steps-shot.test.js, test/unit/picture-steps-journey.test.js.
const MAX_STEPS = 20;
const MAX_SELECTOR = 200;
const MAX_WAIT = 5000;
const SETTLE_MS = 150; // after each click or key
const NAMED = { Escape: [27, "Escape"], Enter: [13, "Enter"], Space: [32, "Space"], Tab: [9, "Tab"],
  ArrowUp: [38, "ArrowUp"], ArrowDown: [40, "ArrowDown"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"] };
const isChar = (key) => typeof key === "string" && /^[^\x00-\x1f\x7f]$/u.test(key);
const isKey = (key) => typeof key === "string" && (Object.hasOwn(NAMED, key) || isChar(key));
const KINDS = ["click", "key", "waitMs", "type", "drag", "reload"];
const isText = (value) => typeof value === "string" && value.length >= 1 && value.length <= MAX_SELECTOR;
const isBy = (by) => Array.isArray(by) && by.length === 2 && by.every(Number.isFinite);

/** Problems of one step, "<at>: <problem>" */
function stepProblems(step, at) {
  if (step === null || typeof step !== "object" || Array.isArray(step)) return [`${at}: must be an object`];
  const kinds = KINDS.filter((kind) => Object.hasOwn(step, kind));
  if (kinds.length !== 1) return [`${at}: a step has exactly one of ${KINDS.join(", ")}`];
  const extra = Object.keys(step).filter((name) => name !== kinds[0] && !(kinds[0] === "key" && ["ctrl", "shift"].includes(name)) && !(kinds[0] === "drag" && name === "by"));
  if (extra.length) return [`${at}.${extra[0]}: unknown key`];
  if (kinds[0] === "click") return isText(step.click) ? [] : [`${at}: click needs a selector of 1 to ${MAX_SELECTOR} characters`];
  if (kinds[0] === "waitMs") return Number.isInteger(step.waitMs) && step.waitMs >= 0 && step.waitMs <= MAX_WAIT ? [] : [`${at}: waitMs must be a whole number from 0 to ${MAX_WAIT}`];
  if (kinds[0] === "type") return isText(step.type) ? [] : [`${at}: type needs a text of 1 to ${MAX_SELECTOR} characters`];
  if (kinds[0] === "drag") return isText(step.drag) && isBy(step.by) ? [] : [`${at}: drag needs a selector and by: [x, y]`];
  if (kinds[0] === "reload") return step.reload === true ? [] : [`${at}: reload must be true`];
  if (!isKey(step.key)) return [`${at}: unknown key ${JSON.stringify(step.key)}`];
  return ["ctrl", "shift"].filter((name) => step[name] !== undefined && typeof step[name] !== "boolean").map((name) => `${at}: ${name} must be true or false`);
}

/** Every problem of a steps list as "<at>[i]: <problem>" ("<at>: ..." for the list); [] when valid */
function validateSteps(steps, at) {
  if (!Array.isArray(steps)) return [`${at}: must be a list`];
  if (steps.length > MAX_STEPS) return [`${at}: at most ${MAX_STEPS} steps`];
  return steps.flatMap((step, index) => stepProblems(step, `${at}[${index}]`));
}

/** The expression of a click's lookup: the centre of the first match, null when none; the selector is one JSON string */
const lookup = (selector) => `(() => { const element = document.querySelector(${JSON.stringify(selector)});
  if (!element) return null; element.scrollIntoView({ block: "center" });
  const box = element.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function centre(send, sessionId, selector, fail) {
  const answer = await send("Runtime.evaluate", { expression: lookup(selector), returnByValue: true }, sessionId);
  if (answer?.exceptionDetails) fail("invalid selector");
  const point = answer?.result?.value;
  if (!point) fail("no element");
  return { x: point.x, y: point.y };
}

async function click(send, sessionId, selector, fail) {
  const at = await centre(send, sessionId, selector, fail);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, button: "none" }, sessionId);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...at, button: "left", buttons: 1, clickCount: 1 }, sessionId);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at, button: "left", buttons: 0, clickCount: 1 }, sessionId);
}

async function drag(send, sessionId, step, fail) {
  const from = await centre(send, sessionId, step.drag, fail);
  const [dx, dy] = step.by;
  const mouse = (type, at, buttons) => send("Input.dispatchMouseEvent", { type, ...at, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1 }, sessionId);
  await mouse("mouseMoved", from, 0);
  await mouse("mousePressed", from, 1);
  // half way first: a drag that starts after a few px of movement sees it
  for (const part of [0.5, 1]) await mouse("mouseMoved", { x: from.x + dx * part, y: from.y + dy * part }, 1);
  await mouse("mouseReleased", { x: from.x + dx, y: from.y + dy }, 0);
}

async function press(send, sessionId, step) {
  const modifiers = (step.ctrl ? 2 : 0) | (step.shift ? 8 : 0);
  const named = NAMED[step.key];
  const upper = step.key.toUpperCase();
  const base = named
    ? { key: step.key === "Space" ? " " : step.key, code: named[1], windowsVirtualKeyCode: named[0], ...(step.key === "Space" && { text: " " }) }
    : { key: step.key, code: /^[a-z]$/i.test(step.key) ? `Key${upper}` : /^\d$/.test(step.key) ? `Digit${step.key}` : "", windowsVirtualKeyCode: upper.charCodeAt(0), ...(!step.ctrl && { text: step.key }) };
  await send("Input.dispatchKeyEvent", { type: "keyDown", ...base, modifiers }, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...base, modifiers, text: undefined }, sessionId);
}

/** Runs `steps` in order through send(method, params, sessionId); rejects "step <n> (<kind> <value>): <problem>" at the first failure.
 * beforeClick(selector) runs before each click; onStep(label) as each step starts; reload(act) runs act and waits for the page's load */
async function runSteps(send, sessionId, steps, { beforeClick, onStep, reload = (act) => act() } = {}) {
  for (const [index, step] of steps.entries()) {
    const kind = KINDS.find((one) => step[one] !== undefined);
    const label = `step ${index + 1} (${kind} ${JSON.stringify(step[kind])})`;
    onStep?.(label);
    if (kind === "waitMs") { await pause(step.waitMs); continue; }
    const fail = (problem) => { throw new Error(`${label}: ${problem}`); };
    if (kind === "click") { await beforeClick?.(step.click); await click(send, sessionId, step.click, fail); }
    else if (kind === "drag") await drag(send, sessionId, step, fail);
    else if (kind === "type") await send("Input.insertText", { text: step.type }, sessionId);
    else if (kind === "reload") await reload(() => send("Page.reload", {}, sessionId));
    else await press(send, sessionId, step);
    await pause(SETTLE_MS);
  }
}

module.exports = { MAX_STEPS, validateSteps, runSteps };
