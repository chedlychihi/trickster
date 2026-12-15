// Shared configuration and theme rules used by the new dashboard.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN, minimalConfig, project } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const errorsOf = (dashboard) => lib("lib", "config.js").validateConfig({ version: 1, trickster: PIN, dashboard });
const names = (errors, key) => errors.some((error) => error.includes(key));

test("config: dashboard.wip takes a Board column's stage id and a whole number 1-99; inbox, done, hold, unknown stages and other values are refused by key", { timeout: 120000 }, () => {
  assert.deepEqual(errorsOf({ wip: { todo: 1, spec: 5, tests: 2, building: 3, checks: 99, look: 2, merge: 4 } }), []);
  for (const [dashboard, key] of [
    [{ wip: { inbox: 1 } }, "dashboard.wip.inbox"], [{ wip: { done: 1 } }, "dashboard.wip.done"],
    [{ wip: { hold: 1 } }, "dashboard.wip.hold"], [{ wip: { nowhere: 1 } }, "dashboard.wip.nowhere"], [{ wip: { todo: 0 } }, "dashboard.wip.todo"],
    [{ wip: { todo: 100 } }, "dashboard.wip.todo"], [{ wip: { todo: "2" } }, "dashboard.wip.todo"], [{ wip: { todo: 1.5 } }, "dashboard.wip.todo"],
  ]) assert.ok(names(errorsOf(dashboard), key), `${JSON.stringify(dashboard)} is refused naming ${key}`);
});

test("config: dashboard.stageHints takes a Board column's stage id and text up to 120 characters; longer, other types and unknown stages are refused by key", { timeout: 120000 }, () => {
  assert.deepEqual(errorsOf({ stageHints: { todo: "Ours", tests: "Red first", merge: "x".repeat(120) } }), []);
  for (const [dashboard, key] of [
    [{ stageHints: { todo: "x".repeat(121) } }, "dashboard.stageHints.todo"], [{ stageHints: { todo: 5 } }, "dashboard.stageHints.todo"],
    [{ stageHints: { done: "x" } }, "dashboard.stageHints.done"],
    [{ stageHints: { inbox: "x" } }, "dashboard.stageHints.inbox"], [{ stageHints: { hold: "x" } }, "dashboard.stageHints.hold"],
    [{ stageHints: { nowhere: "x" } }, "dashboard.stageHints.nowhere"],
  ]) assert.ok(names(errorsOf(dashboard), key), `${JSON.stringify(dashboard).slice(0, 60)} is refused naming ${key}`);
});

test("config: both keys are absent by default, and a refused value stops the load naming the key", { timeout: 120000 }, (t) => {
  const { withDefaults, loadConfig, ConfigError } = lib("lib", "config.js");
  const defaults = withDefaults({ version: 1, trickster: PIN });
  assert.equal("wip" in defaults.dashboard, false);
  assert.equal("stageHints" in defaults.dashboard, false);
  const p = project(t, { config: minimalConfig({ dashboard: { wip: { todo: 0 }, stageHints: { todo: "x".repeat(121) } } }) });
  assert.throws(() => loadConfig(p.main), (error) => error instanceof ConfigError && /dashboard\.wip\.todo/.test(error.message) && /dashboard\.stageHints\.todo/.test(error.message));
});

// rewritten for #365 part 2: the :root is generated (rootCss), look.css carries no palette copy
test("tokens: you-soft, you-line and you-pill are theme tokens with the reference's values, in the generated :root", { timeout: 120000 }, () => {
  const { TOKENS, isThemeToken, rootCss } = lib("dashboard", "tokens.js");
  assert.deepEqual([TOKENS["you-soft"], TOKENS["you-line"], TOKENS["you-pill"]], ["#1e1712", "#4a3522", "#3a2a1a"]);
  const css = rootCss();
  for (const [name, value] of [["you-soft", "#1e1712"], ["you-line", "#4a3522"], ["you-pill", "#3a2a1a"]]) {
    assert.ok(isThemeToken(name), name);
    assert.match(css, new RegExp(`--${name}:\\s*${value}`, "i"), `rootCss has --${name}`);
  }
});

