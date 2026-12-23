#!/usr/bin/env node
// A fake `claude` for the tests (setup-install spec, part 2: only the order of the plugin lines is tested, never the
// real claude). Every call is appended as one JSON line { args, cwd, ref } to FAKE_CLAUDE_LOG; `ref` is the marketplace
// ref in the file FAKE_CLAUDE_SETTINGS at call time. FAKE_CLAUDE_STATE is a JSON file { version, target, moves }:
// `plugin list` prints the plugin's version; `plugin update` moves it to `target` only when `moves`; `plugin install`
// always does; `plugin uninstall` rewrites the cwd's .claude/settings.json (the dirt the real one leaves).
// FAKE_CLAUDE_DIRTY: `plugin marketplace add` and `plugin install` also rewrite the cwd's .claude/settings.json (the
// real CLI's edit of the project settings). FAKE_CLAUDE_WAIT=<file>: each call, once logged, waits until that file
// exists (60 s at most), so a test can hold an update halfway. FAKE_CLAUDE_RECORDS=<installed_plugins.json>: `plugin update`
// and `plugin install` move every record (but one with "stuck") to the target; `plugin uninstall --scope S` deletes the
// record of scope S whose projectPath is the cwd, unless FAKE_CLAUDE_KEEP is set (an uninstall that does nothing).
// FAKE_CLAUDE_FAIL=sparse: a `marketplace add` with --sparse exits 1 (an older claude); =add: every add exits 1, and `marketplace
// remove` takes the declarations out of the cwd's settings (the real one does); =install: every install exits 1, the same removal;
// =install-once: only the first install does. FAKE_CLAUDE_DROPS (#1193): `marketplace remove` deletes trickster's install records (the
// real one uninstalls the plugin), and `plugin install` then writes one for the cwd. FAKE_CLAUDE_EDIT={at,patch}: the call starting
// with `at` lays `patch` over the cwd's .claude/settings.json (the user saving an edit while the update runs).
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

const saved = JSON.parse(process.env.FAKE_CLAUDE_EDIT || "null");
if (saved && args.join(" ").startsWith(saved.at)) {
  const file = path.join(process.cwd(), ".claude", "settings.json");
  fs.writeFileSync(file, JSON.stringify({ ...read(file), ...saved.patch }));
}

const stateFile = process.env.FAKE_CLAUDE_STATE;
const state = read(stateFile) || { version: "0.0.1", target: "0.0.1", moves: false };
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state));
const records = process.env.FAKE_CLAUDE_RECORDS;
const same = (a, b) => { try { return fs.realpathSync.native(a).toLowerCase() === fs.realpathSync.native(b).toLowerCase(); } catch { return a === b; } };
const edit = (change) => {
  const all = read(records); const list = all?.plugins?.["trickster@trickster"];
  if (!list) return;
  all.plugins["trickster@trickster"] = change(list);
  fs.writeFileSync(records, JSON.stringify(all));
};
const dirty = () => {
  const file = path.join(process.cwd(), ".claude", "settings.json");
  if (process.env.FAKE_CLAUDE_DIRTY && fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ edited: args.join(" ") }));
};
const [group, action] = args;
if (action === "marketplace" && args[2] === "remove" && process.env.FAKE_CLAUDE_DROPS && records) edit(() => []);
if (group === "plugin" && action === "list") {
  process.stdout.write(state.list ?? `Installed plugins:\n\n  ❯ trickster@trickster\n    Version: ${state.version}\n    Scope: project\n    Status: ✔ enabled\n`);
} else if (group === "plugin" && action === "update" && state.moves) { state.version = state.target; save(); if (records) edit((list) => list.map((one) => (one.stuck ? one : { ...one, version: state.target }))); }
else if (group === "plugin" && action === "install" && (process.env.FAKE_CLAUDE_FAIL === "install" || (process.env.FAKE_CLAUDE_FAIL === "install-once" && !state.failed))) { state.failed = true; save(); process.exit(1); }
else if (group === "plugin" && action === "install") {
  state.version = state.target; save(); dirty();
  const fresh = { scope: args[args.indexOf("--scope") + 1], projectPath: process.cwd(), version: state.target };
  if (records) edit((list) => (list.length || !process.env.FAKE_CLAUDE_DROPS ? list.map((one) => (one.stuck ? one : { ...one, version: state.target })) : [fresh]));
}
else if (group === "plugin" && action === "marketplace" && args[2] === "add") {
  const fail = process.env.FAKE_CLAUDE_FAIL;
  if (fail === "add" || (fail === "sparse" && args.includes("--sparse"))) { process.stderr.write("error: unknown option or failed add\n"); process.exit(1); }
  dirty();
} else if (group === "plugin" && action === "marketplace" && args[2] === "remove" && ["add", "install"].includes(process.env.FAKE_CLAUDE_FAIL)) {
  for (const name of ["settings.json", "settings.local.json"]) {
    const file = path.join(process.cwd(), ".claude", name);
    if (fs.existsSync(file)) fs.writeFileSync(file, "{}");
  }
}
else if (group === "plugin" && action === "uninstall") {
  const file = path.join(process.cwd(), ".claude", "settings.json");
  if (fs.existsSync(file)) fs.writeFileSync(file, "{}");
  const scope = args[args.indexOf("--scope") + 1];
  if (records && !process.env.FAKE_CLAUDE_KEEP) edit((list) => list.filter((one) => !(one.scope === scope && same(String(one.projectPath), process.cwd()))));
}
process.exitCode = 0;
