// Helpers of the agents band tests (#937, docs/specs/agents-band.md): loads the band's plain .mjs files, builds recorded
// agent entries, and reads the drawings the way the contract in test/journeys/agents-band.test.js fixes them.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { ROOT } = require("./project");

const M = 60000;
const NOW = 1_800_000_000_000;
const SGR = /\x1b\[[0-9;]*m/g;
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

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], unescape(a[2])]));

/** The groups carrying `key` (data-agent: a label, data-row: a Details row); sibling groups, never nested */
function groups(svg, key) {
  return svg.split(new RegExp(`<g (?=[^>]*\\b${key}=)`)).slice(1).map((chunk) => {
    const own = attrs(chunk.slice(0, chunk.indexOf(">")));
    const texts = [...chunk.matchAll(/<(text|tspan)\b([^>]*)>([^<]*)<\/\1>/g)].map((m) => ({ ...attrs(m[2]), text: unescape(m[3]) }));
    const part = (name) => texts.filter((t) => t["data-part"] === name);
    return { id: own[key], state: own["data-state"], line: own["data-line"], chunk, texts, part, text: (name) => part(name)[0]?.text,
      icon: /data-icon="([^"]+)"/.exec(chunk)?.[1], stateIcon: /data-state-icon="([^"]+)"/.exec(chunk)?.[1], chip: /data-chip="([^"]+)"/.exec(chunk)?.[1] };
  });
}
const wholePart = (svg, name) => [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].filter((m) => attrs(m[1])["data-part"] === name).map((m) => unescape(m[2]));

const bare = (line) => line.replace(SGR, "");
const width = (line) => [...bare(line)].length;
/** the 24-bit colour in force at each visible character of a line: [{ ch, rgb }] */
function painted(line) {
  const out = [];
  let rgb = null;
  for (const [part] of line.matchAll(/\x1b\[[0-9;]*m|[\s\S]/g)) {
    if (part.length === 1) { out.push({ ch: part, rgb }); continue; }
    const code = /38;2;(\d+);(\d+);(\d+)/.exec(part);
    if (code) rgb = code.slice(1).map(Number); else rgb = null;
  }
  return out;
}

module.exports = { M, NOW, SGR, BAND_DIR, load, entry, ended, groups, wholePart, bare, width, painted, unescape };
