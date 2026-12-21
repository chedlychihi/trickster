// A real run (#41): `trickster codex run` spawned npm's extensionless sh shim (`codex`) and failed with ENOENT, because on
// Windows `onPath` tried the bare name before PATHEXT. Windows never runs an extensionless file: only PATHEXT counts there.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { onPath } = require("../../scripts/install/analyse");

test("onPath on Windows skips npm's extensionless sh shim and finds codex.cmd beside it", { skip: process.platform !== "win32" && "Windows only" }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster npm é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left in temp */ } });
  fs.writeFileSync(path.join(dir, "codex"), "#!/bin/sh\nexec node codex.js \"$@\"\n");
  fs.writeFileSync(path.join(dir, "codex.cmd"), "@echo off\n");
  const found = onPath("codex", { PATH: dir, PATHEXT: ".COM;.EXE;.BAT;.CMD" });
  assert.equal(path.basename(found).toLowerCase(), "codex.cmd");
});

test("onPath elsewhere finds the extensionless program", { skip: process.platform === "win32" && "not on Windows" }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster bin é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left in temp */ } });
  fs.writeFileSync(path.join(dir, "codex"), "#!/bin/sh\n", { mode: 0o755 });
  assert.equal(onPath("codex", { PATH: dir }), path.join(dir, "codex"));
});
