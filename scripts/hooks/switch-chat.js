#!/usr/bin/env node
// UserPromptSubmit (#998, #1417): the owner's whole message sets one switch, setting or work profile.
const TIME = "(?:[01]\\d|2[0-3]):[0-5]\\d";
const PHRASES = [[/^auto merge (on|off)$/i, (m) => ["autoMerge", m[1]]], [new RegExp(`^night run (?:until (${TIME})(?:(?:\\s*,\\s*|\\s+)cap(.*))?|(off))$`, "i"), (m) => ["nightRun", m[1] || m[3], m[2]]],
  [/^(?:trickster\s+)?work (light|normal|turbo|night)$/i, (m) => ["typed work", m[1]]],
  [/^(?:trickster\s+)?set (\S+) (\S+)$/i, (m) => ["typed set", m[1], m[2]]], // the space: no `switch <name>` can spell these
  [/^risky merge (on|off)$/i, (m) => ["riskyMerge", m[1]]],
  [/^auto look (on|off)$/i, (m) => ["autoLook", m[1]]],
  [/^end the session and the night run$/i, () => ["nightRun", "off"]], // #1197: End session's words while a night is on
  [/^switch (\S+) (\S+)$/i, (m) => [m[1], m[2]]]];

function wordsOf(prompt) {
  const text = prompt.trim().replace(/[.!]$/, "").trim();
  for (const [pattern, take] of PHRASES) { const match = pattern.exec(text); if (match) return take(match).filter((word) => word !== undefined).map((word, at, all) => (at && all[0] !== "typed set" ? word.trim().toLowerCase() : word)); } // `set` keeps its case // an empty word after "cap" stays, to be refused
  return null;
}

function usageCapOf(word) {
  const number = /^(\d+)\s*%?$/.exec(word);
  const value = number ? Number(number[1]) : word;
  const bad = require("../lib/settings").errors("modes.usageCap", value);
  if (bad.length) throw new Error(bad.join("; "));
  return value;
}

function answer(top, [typed, word, capWord]) {
  if (typed.startsWith("typed ")) return require("../settings/typed").reply(top, [typed.slice(6), word, capWord].filter((one) => one !== undefined));
  const Switches = require("../lib/switches");
  const config = require("../lib/config").loadConfig(top);
  if (!config) return null; // not a trickster project
  const row = Switches.SWITCHES.find((one) => one.name.toLowerCase() === typed.toLowerCase());
  if (!row) return /^heavySlots$/i.test(typed) ? "heavySlots is a config key, not a switch" : `Switch not set: ${JSON.stringify(typed.slice(0, 40))} is no switch`;
  const clear = word === "clear";
  let value, cap;
  try {
    value = clear ? undefined : Switches.parseValue(row, word);
    if (capWord !== undefined) cap = usageCapOf(capWord);
  } catch (error) { return `Switch not set: ${require("../lib/error-line")(error)}`; }
  const looser = !clear && value !== row.default && !row.stricter && !row.awayOk;
  const why = looser && require("../settings/typed").held(top, config);
  if (why === "night") return `Nothing set: a night run never loosens a switch. Type "night run off", or send it again after ${require("../settings/typed").nightEnd(top)}.`;
  if (why) return `Nothing set: ${require("../lib/workflow-mode").awayHold(top, config, "switch")}`;
  const lines = [];
  try {
    if (capWord !== undefined) {
      require("../lib/settings").changeFromChat(top, { key: "modes.usageCap", value: cap });
      const percent = (one) => one === "off" ? "off" : `${one}%`;
      lines.push(`weekly stop: ${percent(config.modes.usageCap)} -> ${percent(cap)} (modes.usageCap). It stays after the night run.`);
    }
    const { to } = Switches.changeFromChat(top, { name: row.name, value, clear });
    const note = require("../ship/auto-merge").riskyNote({ root: top, config }, row.name, to);
    return [...lines, Switches.switchLine(top, row.name), ...(to !== row.default ? [`${row.stricter ? "stricter" : "looser"}: ${row.looser}. Restore with trickster switch ${row.name} --clear`] : []), ...(note ? [note] : [])].join("\n");
  } catch (error) {
    return [...lines, /is locked/.test(error.message) ? "Switch not set: busy. Say it again." : `Switch not set: ${require("../lib/error-line")(error)}`].join("\n");
  }
}

const own = () => require("../lib/chat-hook").chatMain(wordsOf, answer, "Switch not set");

// #825: lib/switches lets only this file, as the program run, set a switch: from hooks/run.js the owner's words get their own process
function main(input) {
  let prompt;
  try { prompt = JSON.parse(input).prompt; } catch { return 0; }
  if (typeof prompt !== "string" || !wordsOf(prompt)) return 0;
  const ran = require("node:child_process").spawnSync(process.execPath, [__filename], { input, encoding: "utf8", windowsHide: true, timeout: 10000, killSignal: "SIGKILL" });
  if (ran.status !== 0) throw new Error("the switch words' own process did not finish");
  process.stdout.write(ran.stdout);
  return 0;
}

if (require.main === module) process.exitCode = own();
module.exports = { main, wordsOf, usageCapOf };
