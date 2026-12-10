// What the PATH shim runs (spec setup-install, "PATH shim"): `installShim` copies this file beside the shim, so the
// shim never depends on a plugin version. It finds the nearest trickster.config.json upward from the current folder and
// runs that project's pinned copy, <main checkout>/<state dir>/pkg/v<pin>/bin/trickster.js, with the same arguments.
// Plain node, no requires of this package. Tests: test/setup-install-part2.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function fail(message) { process.stderr.write(`trickster: ${message}\n`); process.exitCode = 1; }

function main() {
  let dir = process.cwd();
  while (!fs.existsSync(path.join(dir, "trickster.config.json"))) {
    const up = path.dirname(dir);
    if (up === dir) return fail(`no trickster.config.json found from ${process.cwd()} upward: this is not a trickster project (type /trickster:setup in Claude Code to make it one)`);
    dir = up;
  }
  let config;
  try { config = JSON.parse(fs.readFileSync(path.join(dir, "trickster.config.json"), "utf8").replace(/^﻿/, "")); } catch (error) { return fail(`${path.join(dir, "trickster.config.json")} is not valid JSON (${error.message})`); }
  // a worktree has its own config but shares the main checkout's state folder (git's common dir)
  const common = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: dir, encoding: "utf8", windowsHide: true });
  const main = common.status === 0 ? path.dirname(path.resolve(common.stdout.trim())) : dir;
  const pkg = path.join(main, config.state?.dir ?? ".trickster", "pkg");
  let pin = [config.pin, config.trickster].find((one) => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(one));
  // no exact version in the config (docs/specs/update-no-chore-pr.md): this clone's version is pkg/current.json's
  if (!pin) { try { pin = JSON.parse(fs.readFileSync(path.join(pkg, "current.json"), "utf8")).version; } catch { return fail("no version is installed in this clone: type /trickster:update in Claude Code"); } }
  const bin = path.join(pkg, `v${pin}`, "bin", "trickster.js");
  if (!fs.existsSync(bin)) return fail(`the pinned copy of trickster ${pin} is missing (${bin}): run /trickster:update in Claude Code`);
  const ran = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { stdio: "inherit", windowsHide: true });
  process.exitCode = ran.status ?? 1;
}

main();
