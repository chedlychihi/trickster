#!/usr/bin/env node
// Hook PreCompact (auto and manual): writes <state>/status.md, the one view of `story status` (#698 part 2, value 22), from the
// state alone, no model call; the compacted session gets the view at session start. It also clears the context warning's mark,
// so the next big context warns again. `handoff.checkpoint` false turns the file write off. Never blocks: always exit 0, no
// output; a failure is a hook-failed fact. Tests: test/story/session-checkpoint.test.js, test/story/status-readers.test.js.
const fs = require("node:fs");
const path = require("node:path");

const HOOK = "checkpoint";

function main(raw) {
  let input;
  try { input = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; }
  const root = process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd();
  let store;
  try {
    const config = require("../lib/config").loadConfig(root);
    if (!config) return 0; // not a trickster project
    store = require("../story/store").openStore(root, { config });
    fs.rmSync(path.join(store.dir, "context-warned.json"), { force: true });
    if (!config.handoff.checkpoint) return 0;
    const status = require("../story/cli-status");
    status.write(store, status.build(store, { specBudget: 0, deadline: Date.now() + status.HOOK_MS }));
  } catch (error) {
    try { store?.record({ kind: "hook-failed", by: "hook", data: { hook: HOOK, error: require("../checks/secrets").errorLine(error) } }, { reconcile: false }); } catch { /* the facts log itself is unwritable: nothing left to tell */ }
  }
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
