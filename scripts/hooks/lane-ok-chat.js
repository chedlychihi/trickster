#!/usr/bin/env node
// Hook UserPromptSubmit: the owner's own typed `approve lanes` or `approved` records the lane commands `trickster lanes --unapproved`
// showed (#972, docs/specs/lane-approval-chat.md), as look-ok-chat.js does for Look OK. Proof only from a string prompt that is not a
// frame of an agent (not-the-user.js) and has no agent_id; the whole message must be the words. Only the saved list is approved (never
// what is unapproved at reply time); the list is dropped once answered. The message is never kept or echoed. Never blocks: exit 0.
// Tests: test/journeys/lane-approval-chat*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { notTheUser } = require("../lib/not-the-user");

const WORDS = /^(approve lanes|approved)$/i;
const NO_LIST = "Nothing approved: no shown list. Run trickster lanes --unapproved first.";

/** "approve lanes" | "approved" (lower case) when the whole message is the words, else null */
function wordsOf(prompt) {
  const match = WORDS.exec(prompt.trim().replace(/[.!]$/, "").trim());
  return match ? match[1].toLowerCase() : null;
}

/** The line to say (or null) for the words, in the clone of `top`: records the saved list, then drops it */
function answer(top, words, now) {
  const { readShown, FILE, TTL_MS } = require("../lanes/lanes-cli");
  const { loadConfig } = require("../lib/config");
  const { trustDir } = require("../lib/main-checkout");
  const config = loadConfig(top);
  if (!config) return null; // not a trickster project
  const trust = trustDir(top), file = path.join(trust, FILE);
  const { list, error } = readShown(trust);
  if (!list && !error) return words === "approve lanes" ? NO_LIST : null;
  const held = require("../lib/workflow-mode").awayHold(top, config, "approve"); // Away holds the record; the list stays
  if (held) return `Nothing approved: ${held}`;
  const drop = (text) => { fs.rmSync(file, { force: true }); return `Nothing approved: ${text} Show it again.`; };
  if (error) return drop("the shown list cannot be read.");
  if (now.getTime() - Date.parse(list.shownAt) > TTL_MS) return drop("the shown list is older than 1 hour.");
  if (list.replaced) return drop("the shown list was replaced by another one.");
  const { record, isApproved } = require("../lanes/approval");
  const failed = [];
  for (const lane of list.lanes) {
    const pass = lane.pass || [];
    try {
      record(trust, lane.command, pass, lane.testGlob);
      if (!isApproved(trust, lane.command, pass, undefined, lane.testGlob)) failed.push(`${lane.name} was not saved (the file does not hold the approval)`);
    } catch (problem) {
      const why = /^refused command /.test(problem.message) ? "it holds a control character or invisible mark that can hide text" : String(problem.message).split("\n")[0].slice(0, 120);
      failed.push(`${lane.name} was not saved (${why})`);
    }
  }
  fs.rmSync(file, { force: true });
  const total = list.lanes.length;
  if (failed.length) return `Approved ${total - failed.length} of ${total}: ${failed.join("; ")}. Show again.`;
  return `Approved ${total} lane commands: ${list.lanes.map((lane) => `${lane.name} runs ${lane.command}`).join("; ")}`;
}

function main() {
  let payload;
  try { payload = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; } // unreadable input: never block the prompt
  if (typeof payload?.prompt !== "string" || notTheUser(payload.prompt) || payload.agent_id) return 0;
  const words = wordsOf(payload.prompt);
  if (!words) return 0;
  let line = null;
  try {
    const { git } = require("../ship/context");
    const top = path.resolve(git(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd(), "rev-parse", "--show-toplevel"));
    line = answer(top, words, new Date());
  } catch (error) { line = `Lane approval not recorded: ${String(error.message).split("\n")[0].slice(0, 160)}`; }
  if (line) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: line } }));
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { wordsOf };
