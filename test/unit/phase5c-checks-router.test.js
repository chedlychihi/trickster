const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

// ---------- the work router (#300, docs/features/reviews-and-building.md, Test plan "Config"; replaces the light path of #76)

const ROUTER_DEFAULTS = { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**",
  ".githooks/**", ".husky/**", "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*", "**/*permission*", "scripts/git-guard.js", "scripts/lib/process-start.js", "scripts/lanes/approval*.js",
  "scripts/lanes/check.js", "scripts/lanes/schedule.js", "scripts/lanes/cache.js","scripts/lanes/plan.js", "scripts/lanes/import-map.js", "scripts/lib/profile.js", "scripts/lib/config-profiles.js", "scripts/lib/config-ci.js",
  "scripts/lib/config-router.js", "scripts/lib/migrations.js", "scripts/story/route.js", "scripts/story/cards.js", "scripts/story/card-shape.js", "scripts/profile/**", "scripts/checks/short-path.js", "scripts/ship/review-refusal.js", "scripts/lib/own-agents.js", "scripts/lib/own-gates.js",
  "**/.claude/settings.json", "**/.claude/settings.local.json", "scripts/lib/switches.js", "scripts/lib/switch-rules.js", "scripts/lib/settings-deny.js", "scripts/lib/settings.js", "scripts/lib/workflow-mode.js",
  "scripts/lib/not-the-user.js", "scripts/lib/chat-hook.js", "scripts/ship/auto-merge.js", "scripts/ship/away-merge.js", "scripts/ship/own-start.js"] }; // #677 P8, #851 and #1289 joined the core list

test("router config: prGate.router is false or { tinyMaxLines, tinyPaths, riskyPaths }; a bad glob or a negative number refused naming the key; the defaults", () => {
  const { validateConfig, withDefaults: defaults } = require("../../scripts/lib/config");
  const { PIN } = require("../helpers/project");
  const raw = (router) => ({ version: 1, trickster: PIN, prGate: { router } });
  assert.deepEqual(validateConfig(raw(false)), []);
  assert.deepEqual(validateConfig(raw(ROUTER_DEFAULTS)), []);
  assert.deepEqual(validateConfig(raw({ tinyMaxLines: 0, tinyPaths: [] })), [], "the light path false's migration: nothing is tiny");
  for (const [bad, key] of [[true, /prGate\.router\b/], ["tiny", /prGate\.router\b/], [{ tinyMaxLines: -1 }, /prGate\.router\.tinyMaxLines/],
    [{ tinyMaxLines: "20" }, /prGate\.router\.tinyMaxLines/], [{ tinyPaths: [""] }, /prGate\.router\.tinyPaths\[0\]/], [{ riskyPaths: [7] }, /prGate\.router\.riskyPaths\[0\]/]]) {
    const errors = validateConfig(raw(bad)).join("\n");
    assert.match(errors, key, JSON.stringify(bad));
    assert.doesNotMatch(errors, /unknown key/, JSON.stringify(bad));
  }
  assert.deepEqual(defaults({ version: 1, trickster: PIN }).prGate.router, ROUTER_DEFAULTS);
  assert.equal(defaults(raw(false)).prGate.router, false);
  assert.deepEqual(defaults(raw({ tinyMaxLines: 0, tinyPaths: [] })).prGate.router, { ...ROUTER_DEFAULTS, tinyMaxLines: 0, tinyPaths: [] }, "risky still applies");
  assert.match(validateConfig({ version: 1, trickster: PIN, prGate: { lightPath: false } }).join("\n"), /prGate\.lightPath/, "the light path's key is gone");
});

test("router config: the `to: 5` step drops prGate.lightPath (false: nothing tiny), no other step rewrites a router config", () => {
  const { MIGRATIONS, REPAIRS } = require("../../scripts/lib/migrations");
  const { PIN } = require("../helpers/project");
  const step = MIGRATIONS.find((one) => one.to === 5);
  assert.ok(step && typeof step.config === "function" && typeof step.state === "function", "a `to: 5` step with config and state");
  const base = { version: 4, trickster: PIN };
  assert.deepEqual(step.config({ ...base, prGate: { status: "x", lightPath: { maxLines: 150, sizes: ["S", "M"] } } }), { ...base, prGate: { status: "x" } });
  assert.deepEqual(step.config({ ...base, prGate: { lightPath: false } }), { ...base, prGate: { router: { tinyMaxLines: 0, tinyPaths: [] } } });
  assert.deepEqual(step.config(structuredClone(base)), base);
  assert.equal(step.notice(structuredClone(base)), null, "no notice without the key");
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "scripts", "lib", "migrations.js"), "utf8"), /Optional keys[^\n]*prGate\.lightPath/, "the header's no-step example drops it");
  const routed = { ...base, prGate: { router: { tinyMaxLines: 10 } } };
  for (const other of [...MIGRATIONS, ...REPAIRS]) if (other.config && other.to !== 15 /* #846 swaps the pin for channel and minVersion */) { const out = other.config(structuredClone(routed)); delete out.prGate.profiles; /* format 9 (#641) */ assert.deepEqual(out, routed); }
});
