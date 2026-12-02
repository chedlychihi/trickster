// prGate.router (story #300, docs/specs/work-router.md "Settings" and "Spec values" Defaults): false (every story
// normal) or { tinyMaxLines, tinyPaths, riskyPaths }; config.js uses the schema and fills the defaults. A project's
// riskyPaths add to the core ones (scripts/story/route.js reads both). Tests: test/phase5c-checks.test.js.
const glob = { type: "string" };
const SCHEMA = { type: "disabled", item: { type: "object", required: [], keys: {
  tinyMaxLines: { type: "integer", min: 0, max: Infinity }, tinyPaths: { type: "array", items: glob }, riskyPaths: { type: "array", items: glob } } } };
const DEFAULTS = { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**", ".githooks/**", ".husky/**",
  "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*", "**/*permission*",
  "scripts/git-guard.js", "scripts/lib/process-start.js", "scripts/lanes/approval*.js"] };

/** The router setting with its defaults (each key given replaces the default's); false stays false */
const withDefaults = (router) => (router === false ? false : { ...structuredClone(DEFAULTS), ...router });

module.exports = { SCHEMA, DEFAULTS, withDefaults };
