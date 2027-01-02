#!/usr/bin/env node
// UserPromptSubmit (#998, #1417, #1491): the user's whole message sets one switch or setting, or starts or ends Away.
// Away (docs/specs/one-away.md, values 2, 4, 7): a start phrase, with an end and a run's cap; the end phrases
const START = /^(?:away|night run|brb|continue until i['’]m back|(?:away|night run) until ([01]?\d|2[0-3])(?::([0-5]\d))?|away for (\d+) hours?)(?:(?:\s*,\s*|\s+)cap\b(.*))?$/i;
const END = /^(?:back|stop away|normal mode|night run off|end the session and away)$/i;
const PHRASES = [[/^auto merge (on|off)$/i, (m) => ["autoMerge", m[1]]],
  [START, (m) => ["away", { until: m[1] && `${m[1]}:${m[2] || "00"}`, hours: m[3] && Number(m[3]), cap: m[4] }]],
  [END, () => ["back"]],
  [/^(?:trickster\s+)?set (\S+) (\S+)$/i, (m) => ["typed set", m[1], m[2]]], // the space: no `switch <name>` can spell these
  [/^switch (\S+) (\S+)$/i, (m) => [m[1], m[2]]]];

function wordsOf(prompt) {
  const text = prompt.trim().replace(/[.!]$/, "").trim();
  for (const [pattern, take] of PHRASES) { const match = pattern.exec(text); if (match) return take(match).map((word, at, all) => (at && typeof word === "string" && all[0] !== "typed set" ? word.trim().toLowerCase() : word)); } // `set` keeps its case
  return null;
}

/** The start line; while Away a second phrase only moves the end */
function startAway(top, config, { until, hours, cap }) {
  const Mode = require("../lib/workflow-mode");
  const number = cap === undefined ? undefined : /^\s*off\s*$/i.test(cap) ? "off" : Number(/^\s*(\d+)\s*%?\s*$/.exec(cap)?.[1]);
  let state;
  try {
    state = Mode.startAwayFromChat(top, { until: until && Mode.nextMorning(until), hours: hours ?? Mode.profileOf(top, config).awayHours, cap: number });
  } catch (error) { return `Away did not start: ${require("../lib/error-line")(error)}`; }
  const line = `Away until ${state.until.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`;
  if (!state.moved) return `${line} Read plan usage, run trickster story orchestrate --limits --used <n> and --ready, start what is ready, ask nothing.`;
  return cap === undefined ? line : `${line}\ncap not changed: say "back" first`;
}

/** The return text (#692, #1210): what changed since Away started, then the open questions; null: Away was not on */
function endAway(top) {
  const Mode = require("../lib/workflow-mode");
  const since = Mode.endAwayFromChat(top)?.toISOString();
  if (!since) return null;
  let delta;
  try {
    delta = require("../story/orchestrate").awayLines(require("../story/store").openStore(top), since, { cwd: top }).join("\n");
  } catch { delta = "What changed while away could not be read (trickster changes --since 24h)."; }
  return `Away ended: the user is back. Tell them only what changed while away, as one short list (below); never mention the backlog. Run ${Mode.statusCommand(since)} and show it. Then run skill \`questions\`, unasked, then what comes next (nothing open: only what comes next).\n${delta}`;
}

function answer(top, [typed, word, last]) {
  if (typed.startsWith("typed ")) return require("../settings/typed").reply(top, [typed.slice(6), word, last]);
  const Switches = require("../lib/switches");
  const config = require("../lib/config").loadConfig(top);
  if (!config) return null; // not a trickster project
  if (typed === "away") return startAway(top, config, word);
  if (typed === "back") return endAway(top);
  const row = Switches.SWITCHES.find((one) => one.name.toLowerCase() === typed.toLowerCase());
  if (!row) return /^heavySlots$/i.test(typed) ? "heavySlots is a config key, not a switch" : `Switch not set: ${JSON.stringify(typed.slice(0, 40))} is no switch`;
  const clear = word === "clear";
  let value;
  try { value = clear ? undefined : Switches.parseValue(row, word); } catch (error) { return `Switch not set: ${require("../lib/error-line")(error)}`; }
  const looser = !clear && value !== row.default && !row.stricter && !row.awayOk;
  const why = looser && require("../settings/typed").held(top, config);
  if (why) return `Nothing set: ${require("../lib/workflow-mode").awayHold(top, config, "switch")}`;
  try {
    const { to } = Switches.changeFromChat(top, { name: row.name, value, clear });
    const note = require("../ship/auto-merge").riskyNote({ root: top, config }, row.name, to);
    return [Switches.switchLine(top, row.name), ...(to !== row.default ? [`${row.stricter ? "stricter" : "looser"}: ${row.looser}. Restore with trickster switch ${row.name} --clear`] : []), ...(note ? [note] : [])].join("\n");
  } catch (error) {
    return /is locked/.test(error.message) ? "Switch not set: busy. Say it again." : `Switch not set: ${require("../lib/error-line")(error)}`;
  }
}

const own = () => require("../lib/chat-hook").chatMain(wordsOf, answer, "Switch not set");

// #825: lib/switches lets only this file, as the program run, set a switch: from hooks/run.js the owner's words get their own process
function main(input) {
  let prompt;
  try { prompt = JSON.parse(input).prompt; } catch { return 0; }
  if (typeof prompt !== "string" || !wordsOf(prompt)) return 0;
  const ran = require("node:child_process").spawnSync(process.execPath, [__filename], { input, encoding: "utf8", windowsHide: true, timeout: 13000, killSignal: "SIGKILL" });
  if (ran.status !== 0) throw new Error("the switch words' own process did not finish");
  process.stdout.write(ran.stdout);
  return 0;
}

if (require.main === module) process.exitCode = own();
module.exports = { main, wordsOf };
