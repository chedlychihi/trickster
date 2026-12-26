// A time of day fixed for a test (#1415): preloaded into every child node (NODE_OPTIONS), Date starts at FIXED_NOW_MS and
// runs on. The day is today, so file times stay close.
const fs = require("node:fs");

if (process.env.FIXED_NOW_MS) {
  const R = Date, shift = Number(process.env.FIXED_NOW_MS) - R.now();
  globalThis.Date = class extends R {
    constructor(...a) { if (a.length) super(...a); else super(R.now() + shift); }
    static now() { return R.now() + shift; }
  };
}

/** Today at hh:mm local, as milliseconds */
const at = (hh, mm = 0) => new Date().setHours(hh, mm, 0, 0);

/** Every child started from here on runs at hh:mm; restored after the test */
function fixClock(t, hh, mm = 0) {
  const before = { NODE_OPTIONS: process.env.NODE_OPTIONS, FIXED_NOW_MS: process.env.FIXED_NOW_MS };
  const preload = fs.realpathSync.native(__filename).replace(/\\/g, "/");
  if (!String(before.NODE_OPTIONS).includes("fixed-clock.js")) process.env.NODE_OPTIONS = `${before.NODE_OPTIONS || ""} --require "${preload}"`.trim();
  process.env.FIXED_NOW_MS = String(at(hh, mm));
  t.after(() => {
    for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  });
  return at(hh, mm);
}

module.exports = { at, fixClock };
