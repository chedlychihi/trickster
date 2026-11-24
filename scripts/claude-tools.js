#!/usr/bin/env node
// The project's Claude Code plugins (.claude/settings.json `enabledPlugins`) and the suggested programs on this PC: what
// is installed and, for what is missing, the exact install command. Nothing is installed by this script: the user runs
// the commands, and no rule depends on a suggested tool (spec, round 2).
//   npm run tools              every tool, ✅ or ❌
//   npm run tools -- --missing only the missing ones (nothing when all are there)
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

// placeholder until phase 8: the installer proposes these from the config's `tools.suggested` (Windows install commands first)
const PROGRAMS = [
  { name: "rtk", why: "shorter command output for Claude", install: "winget install rtk-ai.rtk" },
  { name: "uv", why: "installs graphify", install: "winget install astral-sh.uv" },
  { name: "graphify", why: "the code graph agents query", install: "uv tool install graphifyy, then: graphify install" },
];

/** Pure: one line per tool, the missing ones with their install command */
function report({ enabled = [], installed = [], markets = {}, programs = {} }, { missingOnly = false } = {}) {
  const lines = [];
  for (const plugin of enabled) {
    if (installed.includes(plugin)) { if (!missingOnly) lines.push(`✅ plugin ${plugin}`); continue; }
    const market = plugin.split("@")[1];
    const repo = markets[market]?.source?.repo;
    lines.push(`❌ plugin ${plugin}: in Claude Code ${repo ? `/plugin marketplace add ${repo}, then ` : ""}/plugin install ${plugin}`);
  }
  for (const program of PROGRAMS) {
    if (programs[program.name]) { if (!missingOnly) lines.push(`✅ ${program.name}`); continue; }
    lines.push(`❌ ${program.name} (${program.why}): ${program.install}`);
  }
  return lines;
}

const has = (command) => spawnSync(process.platform === "win32" ? "where" : "which", [command], { windowsHide: true }).status === 0;
const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {});

function readFacts(root) {
  const settings = readJson(path.join(root, ".claude", "settings.json"));
  const installedJson = readJson(path.join(os.homedir(), ".claude", "plugins", "installed_plugins.json"));
  return {
    enabled: Object.entries(settings.enabledPlugins || {}).filter(([, on]) => on).map(([name]) => name),
    installed: Object.keys(installedJson.plugins || installedJson),
    markets: settings.extraKnownMarketplaces || {},
    programs: Object.fromEntries(PROGRAMS.map((program) => [program.name, has(program.name)])),
  };
}

function run({ root = process.cwd(), missingOnly = false, log = console.log } = {}) {
  const lines = report(readFacts(root), { missingOnly });
  if (lines.length) log(`${missingOnly ? "Claude tools missing on this PC (npm run tools):\n" : ""}${lines.join("\n")}`);
  return lines;
}

if (require.main === module) run({ missingOnly: process.argv.includes("--missing") });

module.exports = { report, run, PROGRAMS };
