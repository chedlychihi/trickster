#!/usr/bin/env node
// UserPromptSubmit (#998): the owner's whole message sets one switch.
const TIME = "(?:[01]\\d|2[0-3]):[0-5]\\d";
const PHRASES = [[/^auto merge (on|off)$/i, (m) => ["autoMerge", m[1]]], [new RegExp(`^night run (?:until (${TIME})|(off))$`, "i"), (m) => ["nightRun", m[1] || m[2]]],
  [/^switch (\S+) (\S+)$/i, (m) => [m[1], m[2]]]];

function wordsOf(prompt) {
  const text = prompt.trim().replace(/[.!]$/, "").trim();
  for (const [pattern, take] of PHRASES) { const match = pattern.exec(text); if (match) return take(match).map((word, at) => (at ? word.toLowerCase() : word)); }
  return null;
}

function answer(top, [typed, word]) {
  const Switches = require("../lib/switches");
  const config = require("../lib/config").loadConfig(top);
  if (!config) return null; // not a trickster project
  const row = Switches.SWITCHES.find((one) => one.name.toLowerCase() === typed.toLowerCase());
  if (!row) return /^heavySlots$/i.test(typed) ? "heavySlots is a config key, not a switch" : `Switch not set: ${JSON.stringify(typed.slice(0, 40))} is no switch`;
  const clear = word === "clear";
  let value;
  try { value = clear ? undefined : Switches.parseValue(row, word); } catch (error) { return `Switch not set: ${error.message}`; }
  const held = !clear && value !== row.default && !row.stricter && !row.awayOk && require("../lib/workflow-mode").awayHold(top, config, "switch");  if (held) return `Nothing set: ${held}`;
  const night = row.name === "nightRun" && !clear && value !== "off"; // #1072: the phrase starts a night, or turns plain Away into one, and asks the start's question
  try {
    const { to } = night ? { to: value, ...require("../lib/night").startNight(top, config, { time: value }) } : Switches.changeFromChat(top, { name: row.name, value, clear });
    return [...(night ? ["night run: Away on, profile night", `auto merge on? Answer yes or no; the weekly usage cap is ${config.work.profiles.night.weeklyCap}% (name another number to change it). The session sets both with trickster work night --auto-merge on|off --cap <pct>.`] : []),
      Switches.switchLine(top, row.name), ...(to !== row.default ? [`${row.stricter ? "stricter" : "looser"}: ${row.looser}. Restore with trickster switch ${row.name} --clear`] : [])].join("\n");
  } catch (error) {
    return /is locked/.test(error.message) ? "Switch not set: busy. Say it again." : `Switch not set: ${error.message.split("\n")[0]}`;
  }
}

if (require.main === module) process.exitCode = require("../lib/chat-hook").chatMain(wordsOf, answer, "Switch not set");
module.exports = { wordsOf };
