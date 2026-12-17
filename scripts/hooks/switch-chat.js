#!/usr/bin/env node
// Hook UserPromptSubmit: the owner's own typed `auto merge on|off`, `night run until HH:MM|off` or `switch <name> <value>|clear` sets one
// owner switch (#998, docs/specs/switches-from-chat.md), as look-ok-chat.js does for Look OK. Proof only from a string prompt that is not a
// frame of an agent (not-the-user.js) and has no agent_id; the whole message must be the words. The change goes through
// switches.changeFromChat (hook-only: it checks this file is the main script). Away holds a looser value. The answer is the verb's
// own lines as additionalContext; the message is never kept or echoed. Never blocks: exit 0. Tests: test/journeys/switches-from-chat*.test.js.

const TIME = "(?:[01]\\d|2[0-3]):[0-5]\\d";
const PHRASES = [[/^auto merge (on|off)$/i, (m) => ["autoMerge", m[1]]], [new RegExp(`^night run (?:until (${TIME})|(off))$`, "i"), (m) => ["nightRun", m[1] || m[2]]],
  [/^switch (\S+) (\S+)$/i, (m) => [m[1], m[2]]]];

/** [name, value] (value lower case; "clear" is the verb's --clear) when the whole message is the words, else null */
function wordsOf(prompt) {
  const text = prompt.trim().replace(/[.!]$/, "").trim();
  for (const [pattern, take] of PHRASES) { const match = pattern.exec(text); if (match) return take(match).map((word, at) => (at ? word.toLowerCase() : word)); }
  return null;
}

/** The lines to say for the words, in the clone of `top` */
function answer(top, [typed, word]) {
  const Switches = require("../lib/switches");
  const config = require("../lib/config").loadConfig(top);
  if (!config) return null; // not a trickster project
  const row = Switches.SWITCHES.find((one) => one.name.toLowerCase() === typed.toLowerCase());
  if (!row) {
    if (/^heavySlots$/i.test(typed)) return "heavySlots is a config key, not a switch: set it in trickster.config.json";
    return `Switch not set: ${Switches.NOT_SWITCHABLE.some((name) => name.toLowerCase() === typed.toLowerCase()) ? `${typed} is a gate, never a switch` : `unknown switch ${JSON.stringify(typed.slice(0, 40))}`}`;
  }
  const clear = word === "clear";
  let value;
  try { value = clear ? undefined : Switches.parseValue(row, word); } catch (error) { return `Switch not set: ${error.message}`; }
  if (!clear && value !== row.default && !row.stricter) { // a looser value: Away holds it
    const held = require("../lib/workflow-mode").awayHold(top, config, "switch");
    if (held) return `Nothing set: ${held}`;
  }
  try {
    const { to } = Switches.changeFromChat(top, { name: row.name, value, clear });
    return [Switches.switchLine(top, row.name), ...(to !== row.default ? [`${row.stricter ? "stricter" : "looser"}: ${row.looser}. Restore with trickster switch ${row.name} --clear`] : [])].join("\n");
  } catch (error) {
    return /is locked/.test(error.message) ? "Switch not set: busy. Say it again." : `Switch not set: ${String(error.message).split("\n")[0].slice(0, 160)}`;
  }
}

if (require.main === module) process.exitCode = require("../lib/chat-hook").chatMain(wordsOf, answer, "Switch not set");
module.exports = { wordsOf };
