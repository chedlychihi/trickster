// The core risky list, data only: scripts/story/route.js, scripts/lib/config-router.js and scripts/ship/ci-merge.js read it.
// It lists itself. Tests: test/unit/risk-names.test.js.

// The risky route's core (route.js): runtime.protected and prGate.router.riskyPaths extend, never replace these safety gates.
const LIGHT_EXCLUDED = ["scripts/checks/**", "scripts/hooks/**", "scripts/ship/**", "scripts/git-guard.js",
  "hooks/pinned.js", "scripts/lib/git-hooks.js", "trickster.config.json",
  "scripts/lib/risky-list.js"];

// prGate.router.riskyPaths' default
const RISKY_PATHS = [".github/workflows/**", ".githooks/**", ".husky/**",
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
  "scripts/lib/not-the-user.js", "scripts/lib/chat-hook.js", "scripts/ship/auto-merge.js", "scripts/ship/away-merge.js", "scripts/ship/own-start.js"];

module.exports = { LIGHT_EXCLUDED, RISKY_PATHS };
