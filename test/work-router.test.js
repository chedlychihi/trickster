// #300 work router, Part 1: the route rule (docs/specs/work-router.md, Spec values "Route rule", "Defaults", "Reason
// text"; Test plan "Rules"): first match wins on the card's ## Files and ## Build: risky (LIGHT_EXCLUDED,
// runtime.protected, prGate.router.riskyPaths, core entries never removed), tiny (every Files path in tinyPaths, or the
// Build at most tinyMaxLines changed lines; no CLAUDE.md or AGENTS.md), normal (the rest, and empty Files).
// API choice of this test (not fixed by the spec): `routeOf(text, config[, root])` in scripts/story/route.js returns
// `{ path, why }` for a card's text and a config with its defaults.
// Not here (Part 3, after #313 part 3): `rounds(reports, answers)` grouped by SHA and the question cut at 2000 code points.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const configOf = (extra = {}) => lib("lib", "config.js").withDefaults({ version: 1, trickster: PIN, ...extra });
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];

/** A complete card: Files as backticked bullets, the Build's text as given */
const cardOf = (files, build = "- The change") => [
  `## Files\n${files.map((file) => `- \`${file}\``).join("\n")}\n`,
  `## Build\n${build}\n`,
  ...SECTIONS.map((name) => `## ${name}\n- text for ${name}\n`),
].join("\n");
const route = (files, build, config = configOf()) => lib("story", "route.js").routeOf(cardOf(files, build), config);

test("route rule: risky wins over tiny, naming the first risky path", () => {
  assert.deepEqual(route(["docs/guide.md", "scripts/hooks/x.js"], "- 3 changed lines"), { path: "risky", why: "risky: scripts/hooks/x.js" });
});

test("route rule: a Files folder or glob that contains a guarded path routes risky, naming the Files path", () => {
  for (const folder of ["scripts/", "scripts/**", "scripts\\ship", "hooks/"]) {
    assert.deepEqual(route([folder], "- 5 changed lines"), { path: "risky", why: `risky: ${folder.replace(/\\/g, "/")}` }, folder);
  }
  assert.deepEqual(route(["scripts/story/"], "- 5 changed lines"), { path: "tiny", why: "tiny: 5 lines" }, "a folder holding no guarded path");
});

test("route rule: backslashes and letter case in Files paths match as forward-slash, any case", () => {
  assert.equal(route(["scripts\\ship\\x.js"]).path, "risky");
  assert.equal(route(["SCRIPTS/Ship/x.js"]).path, "risky");
  assert.deepEqual(route(["docs\\guide.md"]), { path: "tiny", why: "tiny: docs only" });
  assert.equal(route(["Docs/Guide.MD"]).path, "tiny");
});

test("route rule: the default risky paths and runtime.protected route risky", () => {
  for (const file of [".github/workflows/ci.yml", ".githooks/pre-push", "src/git/hooks/pre.js", "src/install/run.js", "lib/userAuth.js", "src/secrets.js", "src/permissions.js"]) {
    assert.equal(route([file]).path, "risky", file);
  }
  assert.equal(route(["src/core/store.js"], "- 2 changed lines", configOf({ runtime: { protected: ["src/core/"] } })).path, "risky");
});

test("route rule: a project's riskyPaths add to the core ones, never replace them", () => {
  const config = configOf({ prGate: { router: { riskyPaths: ["src/pay/**"] } } });
  assert.equal(route(["src/pay/charge.js"], "- 2 changed lines", config).path, "risky");
  assert.equal(route([".github/workflows/ci.yml"], "- 2 changed lines", config).path, "risky");
});

test("route rule: the Build's changed lines, summed, are tiny up to tinyMaxLines (<=) and normal past it", () => {
  assert.deepEqual(route(["src/cart.js"], "- The total (12 changed lines)"), { path: "tiny", why: "tiny: 12 lines" });
  assert.equal(route(["src/cart.js"], "- The total (20 changed lines)").path, "tiny");
  assert.deepEqual(route(["src/cart.js"], "- The total (21 changed lines)"), { path: "normal", why: "normal" });
  assert.equal(route(["src/cart.js"], "- The total (10 lines)\n- The badge (11 lines)").path, "normal");
  assert.equal(route(["src/cart.js"]).path, "normal", "no line count in Build");
});

test("route rule: tiny paths are docs/** and root *.md only; CLAUDE.md and AGENTS.md are never tiny; empty Files are normal", () => {
  assert.equal(route(["README.md"]).path, "tiny");
  assert.equal(route(["src/README.md"]).path, "normal", "a nested .md is not a root *.md");
  assert.equal(route(["config.json"]).path, "normal");
  assert.equal(route(["CLAUDE.md"]).path, "normal");
  assert.equal(route(["docs/AGENTS.md"]).path, "normal");
  assert.equal(route([], "- 5 changed lines").path, "normal");
});

test("route rule: prGate.router false routes every card normal; tinyMaxLines 0 and tinyPaths [] leave nothing tiny, risky kept", () => {
  const off = configOf({ prGate: { router: false } });
  assert.equal(route(["docs/guide.md"], "- 1 changed line", off).path, "normal");
  assert.equal(route(["scripts/ship/x.js"], "- 1 changed line", off).path, "normal");
  const none = configOf({ prGate: { router: { tinyMaxLines: 0, tinyPaths: [] } } });
  assert.equal(route(["docs/guide.md"], "- 1 changed line", none).path, "normal");
  assert.equal(route(["scripts/ship/x.js"], "- 1 changed line", none).path, "risky");
});
