// `trickster setup --statusline [--replace]` (docs/specs/status-line.md, values 5, 7, 9): writes `statusLine` into the
// main checkout's .claude/settings.local.json, running <state>/githooks/pinned.js (made here when the git hooks were
// declined; `trickster update` refreshes it). A status line the user already has is kept unless --replace.
// Tests: test/install/status-line.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { inspect, fixLine } = require("../../hooks/pinned");
const { loadConfig } = require("../lib/config");
const { writeJson } = require("../lib/artifacts");
const { shPath } = require("../lib/git-hooks");

const LOCAL = ".claude/settings.local.json";
const OURS = /\/githooks\/pinned\.js" statusline$/;
const ROOT = path.join(__dirname, "..", "..");

/** {} when missing; throws, naming the file, when it is not a JSON object */
function settingsOf(file) {
  if (!fs.existsSync(file)) return {};
  let value;
  try { value = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")); } catch (error) { throw new Error(`${file} is not valid JSON (${error.message}): fix it first`); }
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${file} is not a JSON object: fix it first`);
  return value;
}

/** { main, wrote }; throws with nothing written */
function write(root, { replace = false, out = console.log } = {}) {
  const found = inspect(root);
  if (found.skip) throw new Error(`${found.skip}: not a trickster project`);
  if (found.problem) throw new Error(`the status line runs the pinned copy, and ${found.problem}. ${fixLine(found.pin)}`);
  const file = path.join(found.main, LOCAL);
  const settings = settingsOf(file);
  if (!replace && !OURS.test(settings.statusLine?.command)) {
    const user = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "settings.json");
    const theirs = [file, path.join(found.main, ".claude", "settings.json"), user].find((one) => settingsOf(one).statusLine !== undefined);
    if (theirs) {
      out(`Kept your status line (${theirs}); trickster setup --statusline --replace writes trickster's in ${LOCAL}`);
      return { main: found.main, wrote: false };
    }
  }
  const dir = path.join(found.main, loadConfig(found.top).state.dir, "githooks");
  fs.mkdirSync(dir, { recursive: true });
  for (const [from, name] of [["hooks/pinned.js", "pinned.js"], [".claude-plugin/plugin.json", "plugin.json"]]) {
    if (!fs.existsSync(path.join(dir, name))) fs.copyFileSync(path.join(ROOT, from), path.join(dir, name));
  }
  writeJson(file, { ...settings, statusLine: { type: "command", command: `node "${shPath(path.join(dir, "pinned.js"))}" statusline`, refreshInterval: 10 } });
  out(`Status line on (${file}): Claude Code shows the running agents`);
  return { main: found.main, wrote: true };
}

module.exports = { write, LOCAL };
