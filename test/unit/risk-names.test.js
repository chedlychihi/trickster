// #1265 values 4 and 5 (spec risk-follows-change): the names that are harmless by name, and the list the
// security-reviewer reads. Interfaces: the head comment of test/merge/risk-follows.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { riskyHit, routeOf } = require("../../scripts/story/route");
const { DEFAULTS } = require("../../scripts/lib/config-router");
const { bareRemote, gitIn } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { cli } = require("../helpers/switch");
const { put } = require("../helpers/ship");
const { smallCard, FIRST_RUN } = require("../helpers/card");

const T = { timeout: 60000 };
const HARMLESS = ["test/hooks/start.test.js", "test/install/setup.js", "test/auth.test.js", "src/__tests__/secret.js", "web/permission.spec.ts", "scripts/my-install.test.js",
  "src/hooks/useCart.ts", "src/hooks/use-cart.tsx", "src/hooks/useCart.jsx",
  "hooks/band/draw.mjs", "hooks/band/draw.d.mts", "hooks/band/compact.mjs", "hooks/band/chips.mjs", "hooks/band/icons.mjs", "hooks/band/letters.mjs",
  "hooks/band/pages.mjs", "hooks/band/rows.d.mts", "hooks/band/sentences.mjs", "hooks/band/block.tsx"];
const RISKY = ["src/hooks/user-prompt.js", "src/hooks/useCart.js", "src/hooks/user.ts", "src/hooks/UseCart.ts", ".claude/hooks/use-guard.ts", "src/.x/hooks/useCart.ts",
  "src/hooks/useAuth.ts", "src/useAuth.tsx", "hooks/band/register.tsx", "hooks/band/new.mjs", "hooks/band/types.d.ts", "hooks/pinned.js",
  "scripts/hooks/start.test.js", "scripts/ship/merge.test.js", ".github/workflows/a.test.js", "trickster.config.json"];
const router = (riskyPaths) => ({ prGate: { router: { riskyPaths } } });

test("value 5: a test file, a React hook and what only draws the band are harmless by name", T, () => {
  assert.deepEqual(HARMLESS.filter((file) => riskyHit([file]) !== null), [], "still risky");
  assert.deepEqual(HARMLESS.filter((file) => riskyHit([file], router([...DEFAULTS.riskyPaths])) !== null), [], "the core list filled in by the config is not the project's own");
});

test("value 5: each counter-example stays risky, also a caller's settings file by name only (guard)", T, () => {
  assert.deepEqual(RISKY.filter((file) => riskyHit([file]) === null), []);
});

test("value 5: runtime.protected and a project's own riskyPaths still count (guard)", T, () => {
  for (const config of [router(["test/auth.test.js"]), router(["**/*auth*"]), { runtime: { protected: ["test/**"] } }]) assert.equal(riskyHit(["test/auth.test.js"], config), "test/auth.test.js", JSON.stringify(config));
});

test("values 5 and 7: a card is risky by a folder or a risky name, never by a harmless one or by the settings file's name", T, () => {
  const path = (file) => routeOf(smallCard({ files: [file], risk: FIRST_RUN }), {}).path;
  const rows = { "test/auth.test.js": false, "src/hooks/useCart.ts": false, "hooks/band/draw.mjs": false, "trickster.config.json": false,
    "src/hooks/": true, "hooks/band/": true, "src/hooks/useCart.js": true, ".github/workflows/ci.yml": true };
  assert.deepEqual(Object.entries(rows).filter(([file, risky]) => (path(file) === "risky") !== risky).map(([file]) => file), []);
});

test("value 4: next names the files the security-reviewer reads: the whole change, one file, five and +n", T, (t) => {
  const p = storyProject(t);
  bareRemote(p);
  p.ok("add", "Cart é", "--kind", "chore", "--branch", "feature/x");
  const card = require("node:path").join(p.dir, "card.md");
  require("node:fs").writeFileSync(card, smallCard({ files: ["app/hooks/a.js"], risk: FIRST_RUN }));
  p.ok("card", "save", "1", card, "--route", "risky");
  const commit = (...files) => { for (const file of files) put(p.wt, file, file.endsWith(".json") ? "{}\n" : "x\n"); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", files[0]); };
  const next = (...args) => { const run = cli(["next", "1", ...args], p.wt); assert.equal(run.status, 0, run.stderr); return run.stdout; };
  const reads = () => /^security-reviewer reads: (.+)$/m.exec(next())?.[1] || "no reads line";

  commit("src/plain.js", "test/auth.test.js", "docs/a.md");
  assert.match(reads(), /whole change/);
  commit("app/hooks/a.js");
  assert.equal(reads(), "app/hooks/a.js");
  const seven = ["app/hooks/a.js", ".github/workflows/x.yml", "scripts/lib/branches.js", "CLAUDE.md", "deploy.sh", "package.json", "app/hooks/b.js"];
  commit(...seven.slice(1));
  const line = reads();
  assert.equal(seven.filter((file) => line.includes(file)).length, 5, line);
  assert.match(line, /\+2\b.*trickster next 1 --json/);
  const json = next("--json");
  assert.deepEqual(seven.filter((file) => !json.includes(file)), [], json);
});

// #1490 part D: the old lists as a literal copy (LIGHT_EXCLUDED, then the core riskyPaths), before they moved to one file
const OLD_LISTS = ["scripts/checks/**", "scripts/hooks/**", "scripts/ship/**", "scripts/git-guard.js", "hooks/pinned.js", "scripts/lib/git-hooks.js", "trickster.config.json",
  ".github/workflows/**", ".githooks/**", ".husky/**", "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*", "**/*permission*",
  "scripts/git-guard.js", "scripts/lib/process-start.js", "scripts/lanes/approval*.js", "scripts/lanes/check.js", "scripts/lanes/schedule.js", "scripts/lanes/cache.js", "scripts/lanes/plan.js",
  "scripts/lanes/import-map.js", "scripts/lib/profile.js", "scripts/lib/config-profiles.js", "scripts/lib/config-ci.js", "scripts/lib/config-router.js", "scripts/lib/migrations.js",
  "scripts/story/route.js", "scripts/story/cards.js", "scripts/story/card-shape.js", "scripts/profile/**", "scripts/checks/short-path.js", "scripts/ship/review-refusal.js",
  "scripts/lib/own-agents.js", "scripts/lib/own-gates.js", "**/.claude/settings.json", "**/.claude/settings.local.json", "scripts/lib/switches.js", "scripts/lib/switch-rules.js",
  "scripts/lib/settings-deny.js", "scripts/lib/settings.js", "scripts/lib/workflow-mode.js", "scripts/lib/not-the-user.js", "scripts/lib/chat-hook.js", "scripts/ship/auto-merge.js",
  "scripts/ship/away-merge.js", "scripts/ship/own-start.js"];
/** does a security approval ask again for `file`, changed after it (every git read empty) */
const asksAgain = (file) => require("../../scripts/ship/approval-subject").asksSince(require("../helpers/project").ROOT, { prGate: { router: DEFAULTS }, runtime: {} },
  { from: "a".repeat(40), head: "b".repeat(40), tip: "c".repeat(40) }, ["scripts/ship/ship.js"], [file], () => "")(file);

// part D
test("#1490 the risky list still holds every entry of the old lists, and its own file", T, () => {
  const config = { prGate: { router: DEFAULTS }, runtime: {} };
  const sample = (glob) => glob.replace(/\*\*\//g, "x/").replace(/\*\*/g, "x/y.js").replace(/\*/g, "z");
  const missed = [...OLD_LISTS.map(sample), "scripts/lib/risky-list.js"].filter((file) => riskyHit([file], config, require("../helpers/project").ROOT) === null);
  assert.deepEqual(missed, []);
});

// part D
test("#1490 a change of the risky list file after the approval asks security again", T, () => {
  assert.equal(asksAgain("scripts/lib/risky-list.js"), true);
});

// part F (#1459)
test("#1490 the security reading list takes every gate file and every scripts/story/steps*.js", T, () => {
  const files = ["scripts/story/steps.js", "scripts/story/steps-ship.js", "scripts/story/steps-new.js"];
  assert.deepEqual(files.filter((file) => !asksAgain(file)), []);
});
