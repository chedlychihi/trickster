#!/usr/bin/env node
// Hook Stop (#1256 value 4): a ship or run of this session's story is open and no watch of the session runs: the main
// conversation is asked, once per ship or run, to start one. Never a subagent, no GitHub call, silent on any error.
// Test: test/story/watch-result.test.js.
const fs = require("node:fs");

function main(raw) {
  try {
    const input = JSON.parse(raw ?? fs.readFileSync(0, "utf8"));
    const session = String(input.session_id || "");
    if (input.agent_id || !session) return 0;
    const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    if (!require("../lib/config").loadConfig(root)) return 0;
    const store = require("../story/store").openStore(root);
    const results = require("../story/watch-results");
    if (results.watched(store.dir, session)) return 0;
    const open = results.openOf(store, session).filter((one) => !one.red && (["ship", "due", "base"].includes(one.kind) || results.unsettled(one)));
    if (!open.length) return 0;
    const added = results.fresh(store.dir, "asked", session, open.map((one) => one.key));
    const one = open.find((each) => added.includes(each.key));
    if (one) process.stdout.write(JSON.stringify({ decision: "block", reason: `A ${["ship", "due"].includes(one.kind) ? "ship" : "run"} of "${require("../story/text").oneLine(one.title)}" ${one.kind === "ran" ? "has no green answer yet" : one.kind === "due" ? "is due" : "runs"}. Start in the background: trickster agents --watch --session ${session}` }));
  } catch { return 0; } // never holds a session on its own error
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
