// prGate.router (story #300 "Settings" and "Spec values" Defaults): false (every story
// normal) or { tinyMaxLines, tinyPaths, riskyPaths }; config.js uses the schema and fills the defaults. A project's
// riskyPaths add to the core ones (scripts/story/route.js reads both). Tests: test/unit/phase5c-checks.test.js.
const glob = { type: "string" };
const SCHEMA = { type: "disabled", item: { type: "object", required: [], keys: {
  tinyMaxLines: { type: "integer", min: 0, max: Infinity }, tinyPaths: { type: "array", items: glob }, riskyPaths: { type: "array", items: glob } } } };
const DEFAULTS = { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**", ".githooks/**", ".husky/**",
  "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*", "**/*permission*",
  "scripts/git-guard.js", "scripts/lib/process-start.js", "scripts/lanes/approval*.js",
  // the files that define the gates (#677 P8)
  "scripts/lanes/check.js", "scripts/lanes/schedule.js", "scripts/lanes/cache.js", "scripts/lanes/plan.js", "scripts/lanes/import-map.js", "scripts/lib/profile.js",
  "scripts/lib/config-profiles.js", "scripts/lib/config-ci.js", "scripts/lib/config-router.js", "scripts/lib/migrations.js",
  "scripts/story/route.js", "scripts/story/cards.js", "scripts/story/card-shape.js", "scripts/profile/**",
  "scripts/checks/short-path.js", "scripts/ship/review-refusal.js", "scripts/lib/own-agents.js", "scripts/lib/own-gates.js", // #973: the short route guards itself; #1198: a project's own stops
  // the permission rules and the files that hold the user's switches and deny rules (#851)
  "**/.claude/settings.json", "**/.claude/settings.local.json", "scripts/lib/switches.js", "scripts/lib/switch-rules.js",
  "scripts/lib/settings-deny.js", "scripts/lib/settings.js", "scripts/lib/workflow-mode.js",
  // who counts as the owner, and what may merge by itself (#851)
  "scripts/lib/not-the-user.js", "scripts/lib/chat-hook.js", "scripts/ship/auto-merge.js", "scripts/ship/away-merge.js", "scripts/ship/own-start.js"] };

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
