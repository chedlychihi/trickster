#!/usr/bin/env node
// The trickster CLI (spec "Claude's defaults": CLI commands). Phase 1 builds `hook <name>` (what the plugin's thin hooks
// run from the pinned copy) and `doctor`; every other command names the phase that builds it and exits 2.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const LATER = { init: 8, check: 5, story: 3, dashboard: 6, update: 8, import: 9 };
const USAGE = `trickster ${VERSION}
  init                                the setup Q&A, writes trickster.config.json (phase 8)
  check [--all]                       the touched lanes; --all: every lane, no cache (phase 5)
  story                               stories and facts (phase 3)
  hook <name>                         run one hook of this package (the plugin's hooks call it)
  dashboard                           the local dashboard on 127.0.0.1 (phase 6)
  doctor [--restore]                  this clone's trickster state; --restore rebuilds the stories (phase 2)
  update                              save and verify the pinned package, migrate the state (phase 8)
  import --from <adapter> [--dry-run] bring another workflow's stories into .trickster/; adapters are extensions (phase 9)`;

const later = (name, phase) => { process.stderr.write(`trickster ${name}: not built yet (phase ${phase})\n`); return 2; };

/** Runs scripts/hooks/<name>.js with this process's stdin and output; its exit code is the hook's */
function hook(name) {
  if (!/^[\w-]+$/.test(name || "")) { process.stderr.write(`trickster hook: not a hook name: ${name || "(none)"}\n`); return 1; }
  const file = path.join(ROOT, "scripts", "hooks", `${name}.js`);
  if (!fs.existsSync(file)) { process.stderr.write(`trickster hook: no hook ${name} in ${path.dirname(file)}\n`); return 1; }
  const ran = spawnSync(process.execPath, [file], { stdio: "inherit", env: process.env, windowsHide: true });
  if (ran.error) { process.stderr.write(`trickster hook: ${name} did not run: ${ran.error.message}\n`); return 1; }
  return ran.status ?? 1;
}

/** This clone's state, one line each; exit 1 when a hook would refuse commits */
function doctor() {
  const { inspect, fixLine } = require("../hooks/pinned.js");
  const state = inspect(process.cwd());
  const lines = [`trickster ${VERSION}, node ${process.version}, ${process.platform === "win32" ? "Windows" : process.platform}`]; // main() already warned "not tested on"
  if (state.top) lines.push(`project: ${state.top} (main checkout ${state.main})`);
  if (state.skip) lines.push(`not a trickster project here: ${state.skip}`);
  if (state.pin) lines.push(`pin: ${state.pin} (trickster.config.json)`);
  if (state.problem) lines.push(`problem: ${state.problem}. ${fixLine(state.pin)}`);
  if (state.dir) lines.push(`pinned copy: ${state.dir}, verified (sha256 ${state.sha.slice(0, 12)})`);
  console.log(lines.join("\n"));
  return state.problem ? 1 : 0;
}

function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h") { console.log(USAGE); return 0; }
  if (command === "hook") return hook(rest[0]);
  if (process.platform !== "win32") process.stderr.write(`trickster: not tested on ${process.platform}\n`);
  if (command === "doctor") return rest.includes("--restore") ? later("doctor --restore", 2) : doctor();
  if (Object.hasOwn(LATER, command)) return later(command, LATER[command]);
  process.stderr.write(`trickster: unknown command ${command}\n${USAGE}\n`);
  return 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main };
