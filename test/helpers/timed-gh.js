#!/usr/bin/env node
// A fake `gh` for the verdict head tests (docs/features/reviews-and-building.md): test/helpers/fake-gh.js, plus every call
// logged with its start time in FAKE_GH_FILE.timed (a call cut before it answered still shows) and, with
// TIMED_GH_SLEEP_MS, every `pr view` sleeping that long first (a gh that answers past its bound).
const fs = require("node:fs");

const args = process.argv.slice(2);
if (process.env.FAKE_GH_FILE) fs.appendFileSync(`${process.env.FAKE_GH_FILE}.timed`, `${JSON.stringify({ t: Date.now(), args })}\n`);
const ms = Number(process.env.TIMED_GH_SLEEP_MS || 0);
if (ms > 0 && args[0] === "pr" && args[1] === "view") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
require("./fake-gh.js");
