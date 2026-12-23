// How long a run of a role or command usually takes (#1258, value 2): the last five runs, kept across sessions in
// $.store under `usual`, so every session shares it. A name is a role or `cmd:<hash>`, never a command's words.
const M = 60000;
const RUNS = 5, NAMES = 60, COMMANDS = 30;
const real = (one) => Number.isFinite(one) && one > 0;

export const runsOf = (usual, name) => { const runs = usual?.[name]?.runs; return Array.isArray(runs) ? runs.filter(real) : []; };

/** The median in whole minutes (of two or four the longer of the middle two); under 60 s it is unknown */
export function usualMin(runsMs) {
  const sorted = (Array.isArray(runsMs) ? runsMs.filter(real) : []).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return median >= M ? Math.round(median / M) : null;
}

/** The next `usual`: the run under its name; at most 60 names, 30 of them commands, the longest unused goes first */
export function remember(usual, name, ms, now) {
  const base = usual && typeof usual === "object" && !Array.isArray(usual) ? usual : {};
  const next = Object.entries({ ...base, [name]: { runs: [...runsOf(base, name), ms].slice(-RUNS), at: now } });
  let commands = 0; // one-off commands must not push the roles out
  return Object.fromEntries(next.sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0))
    .filter(([one]) => !one.startsWith("cmd:") || ++commands <= COMMANDS).slice(0, NAMES));
}

/** A short hash (FNV-1a) of a command's folder and description: enough to tell 60 names apart */
export function hashOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16);
}

export async function readUsual($) {
  try { return await $.store.get("usual"); } catch { return undefined; }
}

/** Written at the version read, with one retry; a second conflict drops this one time */
export async function rememberRun($, name, ms, now) {
  for (let again = 0; again < 2; again++) {
    const held = await $.store.get("usual", { isVersioned: true });
    if ((await $.store.set("usual", remember(held.value, name, ms, now), { ifVersion: held.version })).isSet) return;
  }
}
