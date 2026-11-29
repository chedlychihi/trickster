#!/usr/bin/env node
// Hook PreCompact (auto and manual): a checkpoint hand-off saved from the state alone, no model call, into session.json's
// `checkpoint` field (the batch goal, the path left, the stories in progress, the running agents); the compacted session
// gets it back through `story orchestrate` (hook welcome, source compact). It also clears the context warning's mark, so
// the next big context warns again. `handoff.checkpoint` false turns the saving off. Never blocks: always exit 0, no
// output; a failure is a hook-failed fact. Docs: docs/specs/session-checkpoint.md. Tests: test/session-checkpoint.test.js.
const fs = require("node:fs");
const path = require("node:path");

const HOOK = "checkpoint";

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  const root = process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd();
  let store;
  try {
    const config = require("../lib/config").loadConfig(root);
    if (!config) return 0; // not a trickster project
    store = require("../story/store").openStore(root, { config });
    fs.rmSync(path.join(store.dir, "context-warned.json"), { force: true });
    if (!config.handoff.checkpoint) return 0;
    const { runningAgents, checkpointText } = require("../story/checkpoint");
    const at = new Date().toISOString();
    const trigger = input?.trigger === "manual" ? "manual" : "auto";
    const text = checkpointText(store.read(), runningAgents(store.dir), { trigger, at });
    require("../story/handoffs").saveCheckpoint(store.dir, { text, at, trigger });
  } catch (error) {
    try { store?.record({ kind: "hook-failed", by: "hook", data: { hook: HOOK, error: String(error?.message || error).slice(0, 300) } }, { reconcile: false }); } catch { /* the facts log itself is unwritable: nothing left to tell */ }
  }
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
