// Helpers of the agents band tests (#937, docs/specs/agents-band.md): loads the band's plain .mjs files, builds recorded
// agent entries, and reads the lines the way the contract in test/unit/agents-band.test.js fixes them.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { ROOT } = require("./project");

const M = 60000;
const NOW = 1_800_000_000_000;
const BAND_DIR = path.join(ROOT, "hooks", "band");

/** import() of hooks/band/<name>; a missing file fails with its own words, not an import error */
async function load(name) {
  const file = path.join(BAND_DIR, name);
  assert.ok(fs.existsSync(file), `hooks/band/${name} is missing: the band is not built`);
  return import(pathToFileURL(file).href);
}

/** One entry as the band reads Claude Code's reports: a running builder on story #920, 12 minutes in */
const entry = (more = {}) => ({ id: "a1", role: "trickster:builder", job: "Build the band", story: "#920", model: "claude-opus-5-5", status: "running", started: NOW - 12 * M, ended: null, ...more });
const ended = (id, role, tookMin, status = "completed", agoMs = 0) => entry({ id, role, story: null, job: `${role} job`, status, started: NOW - agoMs - tookMin * M, ended: NOW - agoMs });

/** The words of one line, part by part; a row line has an id */
const textOf = (line) => line.parts.map((p) => p.text).filter(Boolean).join(" ");
const textsOf = (out) => out.lines.map(textOf);
const rowLines = (out) => out.lines.filter((l) => l.id);
const idsOf = (out) => rowLines(out).map((l) => l.id);
const lastOf = (out) => out.lines.find((l) => l.key === "last");
const buttonsOf = (out) => out.lines.flatMap((l) => l.parts.filter((p) => p.button)).map((p) => p.text);

module.exports = { M, NOW, BAND_DIR, load, entry, ended, textOf, textsOf, rowLines, idsOf, lastOf, buttonsOf };
