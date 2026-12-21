// The dashboard port of a clone (docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md, #1065): derived from the root, probed
// upward, found again by one lookup. Pure after the realpath; `{ base, span, tries }` and two env knobs let a test avoid 7777-8776.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const TRIES = 20;
const knob = (name, fallback, env = process.env) => (/^[1-9]\d*$/.test(env[name] || "") ? Number(env[name]) : fallback);
const defaults = (env = process.env) => ({ base: knob("TRICKSTER_DASHBOARD_PORT_BASE", 7777, env), span: knob("TRICKSTER_DASHBOARD_PORT_SPAN", 1000, env), tries: TRIES });

/** R1: `base + n % span`, n the first 4 bytes of the SHA-256 of the lower-cased real path of the root */
function startPort(root, { base = defaults().base, span = defaults().span } = {}) {
  let real;
  try { real = fs.realpathSync.native(root); } catch { real = path.resolve(root); }
  return base + crypto.createHash("sha256").update(real.toLowerCase()).digest().readUInt32BE(0) % span;
}

/** the start port and the next ones, wrapping inside the range (a range narrower than `tries` is widened to it) */
function probeList(root, { base, span, tries }) {
  const width = Math.max(span, tries), first = startPort(root, { base, span }) - base;
  return Array.from({ length: tries }, (_, at) => base + (first + at) % width);
}

const unique = (list) => [...new Set(list.filter((port) => Number.isInteger(port)))];

/** R2: `[--port]`, or `[config port]` (never probed), or `[record port, start, start + 1 ...]`; never null */
function choosePorts({ opts = {}, config, record = null, root, ...knobs }) {
  const set = { ...defaults(), ...knobs };
  const explicit = opts.port ?? config?.dashboard?.port ?? null;
  if (explicit !== null) return [explicit];
  return unique([record?.port, ...probeList(root, set)]);
}

/**
 * Spec value 7: where this clone's dashboard may be, in order: the record, the derived ports, legacy 7777, then the rest of the probe.
 * `loose` are the ports an answer that did not prove the key (an older dashboard) is still believed on: the record's and the explicit one;
 * on a guessed port only a proven answer counts (a foreign program may answer with anything).
 */
function lookupPorts({ opts = {}, config, record = null, root, ...knobs }) {
  const set = { ...defaults(), ...knobs };
  const explicit = opts.port ?? config?.dashboard?.port ?? null;
  const loose = new Set([record?.port, explicit]);
  if (explicit !== null) return { ports: unique([record?.port, explicit]), loose };
  const [first, ...rest] = probeList(root, set);
  return { ports: unique([record?.port, first, set.base, ...rest]), loose }; // the legacy port is the base: 7777 by default, a test's own base under the knob
}

/** The first of `ports` (in list order) whose `check(port)` gives something; all are asked at once */
async function firstFound(ports, check) {
  const all = await Promise.all(ports.map(check));
  return all.find(Boolean) ?? null;
}

const noFree = (list) => `trickster dashboard: no free port in ${Math.min(...list)}-${Math.max(...list)} (${list.length} tried): --port <N> or dashboard.port in trickster.config.json`;

module.exports = { startPort, choosePorts, lookupPorts, firstFound, noFree };
