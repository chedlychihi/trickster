#!/usr/bin/env node
// A fake `claude` for the tests (setup-install spec, part 2: only the order of the plugin lines is tested, never the
// real claude). Every call is appended as one JSON line { args, cwd, ref } to FAKE_CLAUDE_LOG; `ref` is the marketplace
// ref in the file FAKE_CLAUDE_SETTINGS at call time. FAKE_CLAUDE_STATE is a JSON file { version, target, moves }:
// `plugin list` prints the plugin's version; `plugin update` moves it to `target` only when `moves`; `plugin install`
// always does; `plugin uninstall` rewrites the cwd's .claude/settings.json (the dirt the real one leaves).
// FAKE_CLAUDE_DIRTY: `plugin marketplace add` and `plugin install` also rewrite the cwd's .claude/settings.json (the
// real CLI's edit of the project settings). FAKE_CLAUDE_WAIT=<file>: each call, once logged, waits until that file
// exists (60 s at most), so a test can hold an update halfway.
const fs = require("node:fs");
const path = require("node:path");

const args = process.argv.slice(2);
const read = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
const settings = read(process.env.FAKE_CLAUDE_SETTINGS || "");
const ref = settings?.extraKnownMarketplaces?.trickster?.source?.ref ?? null;
fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, `${JSON.stringify({ args, cwd: process.cwd(), ref })}\n`);
const hold = process.env.FAKE_CLAUDE_WAIT;
if (hold) {
  const until = Date.now() + 60000;
  while (!fs.existsSync(hold) && Date.now() < until) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
}

const stateFile = process.env.FAKE_CLAUDE_STATE;
const state = read(stateFile) || { version: "0.0.1", target: "0.0.1", moves: false };
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state));
const dirty = () => {
  const file = path.join(process.cwd(), ".claude", "settings.json");
  if (process.env.FAKE_CLAUDE_DIRTY && fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ edited: args.join(" ") }));
};
const [group, action] = args;
if (group === "plugin" && action === "list") {
  process.stdout.write(state.list ?? `Installed plugins:\n\n  ❯ trickster@trickster\n    Version: ${state.version}\n    Scope: project\n    Status: ✔ enabled\n`);
} else if (group === "plugin" && action === "update" && state.moves) { state.version = state.target; save(); }
else if (group === "plugin" && action === "install") { state.version = state.target; save(); dirty(); }
else if (group === "plugin" && action === "marketplace" && args[2] === "add") dirty();
else if (group === "plugin" && action === "uninstall") {
  const file = path.join(process.cwd(), ".claude", "settings.json");
  if (fs.existsSync(file)) fs.writeFileSync(file, "{}");
}
process.exitCode = 0;
