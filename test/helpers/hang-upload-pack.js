#!/usr/bin/env node
// A git `uploadpack` (remote.origin.uploadpack) that never serves: a fetch through it hangs, as a git on a slow network does.
// It writes its pid to HANG_PIDS first; with HANG_GO (a path) it fails once that file exists, else it ends itself after 20 s
// (a process nobody cut never outlives the test). A fetch cut by the hook leaves this process alone unless the hook stops
// the whole git child tree.
const fs = require("node:fs");

fs.appendFileSync(process.env.HANG_PIDS, `${process.pid}\n`);
const end = Date.now() + 20000;
const timer = setInterval(() => { if ((process.env.HANG_GO && fs.existsSync(process.env.HANG_GO)) || Date.now() > end) { clearInterval(timer); process.exitCode = 1; } }, 50);
