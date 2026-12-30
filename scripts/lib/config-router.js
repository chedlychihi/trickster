// prGate.router (story #300 "Settings" and "Spec values" Defaults): false (every story
// normal) or { tinyMaxLines, tinyPaths, riskyPaths }; config.js uses the schema and fills the defaults. A project's
// riskyPaths add to the core ones (scripts/story/route.js reads both). Tests: test/unit/phase5c-checks.test.js.
const { RISKY_PATHS } = require("./risky-list");
const glob = { type: "string" };
const SCHEMA = { type: "disabled", item: { type: "object", required: [], keys: {
  tinyMaxLines: { type: "integer", min: 0, max: Infinity }, tinyPaths: { type: "array", items: glob }, riskyPaths: { type: "array", items: glob } } } };
const DEFAULTS = { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: RISKY_PATHS };

/** #1265 value 5: names harmless by name → which core entries (and no other) they are lifted from. Each is matched
 * against the path as typed. `test` is read by scripts/ship/approval-subject.js too. */
const TEST = /^test\/|(^|\/)__tests__\/|\.(test|spec)\.[^/]*$/;
const HARMLESS = { test: TEST, lifts: [
  { is: (file) => TEST.test(file), from: ["**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*", "**/*permission*"] },
  // a React hook: `use-…` or `use` and a capital, no folder that begins with a dot
  { is: (file) => /^(?:(?!\.)[^/]*\/)*use(?:-|[A-Z])[^/]*\.(jsx|tsx|ts)$/.test(file), from: ["**/hooks/**"] },
  // what only draws the section above the message box
  { is: (file) => /^hooks\/band\/(draw|compact|chips|icons|letters|pages|rows|sentences|block)(\.d)?\.[^./]+$/.test(file), from: ["**/hooks/**"] },
] };

/** The router setting with its defaults (each key given replaces the default's); false stays false */
const withDefaults = (router) => (router === false ? false : { ...structuredClone(DEFAULTS), ...router });

module.exports = { SCHEMA, DEFAULTS, HARMLESS, withDefaults };
