#!/usr/bin/env node
// A lane for the saved-causes tests (test/*/cause-records*.test.js): `cause-lane.js <name> <dir>` is test/helpers/gate-lane.js,
// and when that fails (a file under <dir> holds BROKEN) it prints node --test failure lines, a URL with a password, an
// Authorization header and an ANSI clear-screen: the text a saved cause must keep, scrub and strip.
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const run = spawnSync(process.execPath, [path.join(__dirname, "gate-lane.js"), ...process.argv.slice(2)], { encoding: "utf8", windowsHide: true });
if (run.status) {
  console.log("✖ cart total é (12.5ms)\n✖ cart refund (3ms)\nfetch https://u:SECRET@h/x\nAuthorization: Bearer SECRET2\n\u001b[2Jscreen cleared");
  process.exitCode = 1;
}
