#!/usr/bin/env node
// UserPromptSubmit (#972): the owner's whole message `approve lanes` or `approved` records the lanes shown by the lanes command,
// only the saved list, dropped once answered. Tests: test/unit/lane-approval-chat*.test.js.
const fs = require("node:fs");
const path = require("node:path");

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
  const WM = require("../lib/workflow-mode"), note = WM.awayNote(top);
  const held = WM.awayHold(top, config, "approve"); // Away holds the record; the list stays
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
      const why = /^refused command /.test(problem.message) ? "it holds a control character or invisible mark that can hide text" : require("../lib/error-line")(problem).slice(0, 120);
      failed.push(`${lane.name} was not saved (${why})`);
    }
  }
  fs.rmSync(file, { force: true });
  const total = list.lanes.length;
  if (failed.length) return `Approved ${total - failed.length} of ${total}: ${failed.join("; ")}. Show again.${note}`;
  return `Approved ${total} lane commands: ${list.lanes.map((lane) => `${lane.name} runs ${lane.command}`).join("; ")}${note}`;
}

const main = (input) => require("../lib/chat-hook").chatMain(wordsOf, answer, "Lane approval not recorded", input);

if (require.main === module) process.exitCode = main();
module.exports = { main, wordsOf };
