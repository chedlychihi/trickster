#!/usr/bin/env node
// Hook Stop (#1256 value 4, #1273 value 12): a ship or run of this session's story, or a question of the session, is open and
// no watch of the session runs: the main conversation is asked, once for each, to start one. Never a subagent, no GitHub call, silent on any error.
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
    results.bury(store.dir, session); // #1375: a killed watch
    const all = results.openOf(store, session), held = require("../ship/main-red").holdWaits(store, all);
    const open = all.filter((one) => held.includes(one) || (!one.red && (["ship", "due", "base"].includes(one.kind) || results.unsettled(one))));
    const questions = results.questionsOf(store, session); // #1273: an open question too
    const waits = [...open, ...questions];
    if (!waits.length) return 0;
    // #1375: a question only the user ends has its own list, which a watch's end does not clear: it asks once
    const added = [["asked", waits.filter((each) => !each.once)], ["asked-question", waits.filter((each) => each.once)]].flatMap(([list, each]) => results.fresh(store.dir, list, session, each.map((one) => one.key)));
    const one = waits.find((each) => added.includes(each.key));
    if (!one) return 0;
    const title = require("../story/text").oneLine(one.title);
    const what = held.includes(one) ? `A merge of "${title}" waits for a green main` : one.kind ? `A ${["ship", "due"].includes(one.kind) ? "ship" : "run"} of "${title}" ${one.kind === "ran" ? "has no green answer yet" : one.kind === "due" ? "is due" : "runs"}` : `A question of "${title}" is open`;
    process.stdout.write(JSON.stringify({ decision: "block", reason: `${what}. Start in the background: trickster agents --watch --session ${session}` }));
  } catch { return 0; } // never holds a session on its own error
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
