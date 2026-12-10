// Canonical GitHub workflow (one fixed text, docs/specs/update-no-chore-pr.md) and clone-local saved pins of the older
// exact-pin files (ci-route values 4 and 8). Never read a generator from a PR.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { OWNER } = require("../../hooks/pinned");
const { stateDir } = require("../lib/main-checkout");
const { defaultSource } = require("./source");
const profiles = require("../lib/config-profiles");

const FLOW = ".github/workflows/trickster-ci.yml";
const TEMPLATE = path.join(__dirname, "trickster-ci.template.yml");
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA = /^[0-9a-f]{40}$/;
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const pkgOf = (root, config) => path.join(stateDir(root, { config }), "pkg");

/** Historical pins need only their saved commit, including pins superseded by a dev update. No tags are resolved. */
function savedPinList(root, config) {
  const pkg = pkgOf(root, config);
  let names;
  try { names = fs.readdirSync(pkg); } catch (error) { throw new Error(`saved pins could not be read: ${error.message}`); }
  return names.filter((name) => name.startsWith("v") && name.endsWith(".json") && VERSION.test(name.slice(1, -5)))
    .map((name) => ({ version: name.slice(1, -5), commit: json(path.join(pkg, name)).commit })).filter((one) => SHA.test(one.commit));
}
const savedPins = (root, config) => savedPinList(root, config).map((one) => one.commit);

/** Probe the canonical public URL without credential helpers or an interactive prompt; local mirrors work too. */
function publiclyReadable(root) {
  const result = spawnSync("git", ["-c", "credential.helper=", "-c", "core.askPass=", "-c", "http.extraHeader=",
    "ls-remote", "--", defaultSource(), "HEAD"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 15000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "Never", GIT_ASKPASS: "", SSH_ASKPASS: "" } });
  if (result.error || result.status !== 0 || !result.stdout.trim()) throw new Error("the trickster pin source is not publicly readable; no CI workflow written");
}

/** Per system: the default profile's ci.minutes, else a set ciJobMinutes, else the built-in one (#699) */
function limitsOf(prGate = {}) {
  const table = profiles.withDefaults(prGate.profiles), own = table[table.default]?.ci.minutes;
  return { linux: own?.linux ?? prGate.ciJobMinutes ?? 30, windows: own?.windows ?? prGate.ciJobMinutes ?? 60 };
}

/** The one fixed workflow text (docs/specs/update-no-chore-pr.md, value 3), the same for every version. The first
 * argument (the pin commit of the exact-pin days) is ignored, so an older caller still gets the one text.
 * minutes: { linux, windows }, or the one number of the files before #699 */
function generate(_commit, minutes = limitsOf()) {
  const one = typeof minutes !== "object";
  if ((one ? [minutes] : [minutes.linux, minutes.windows]).some((value) => !Number.isInteger(value) || value < 5 || value > 120)) throw new Error("the CI job limit must be an integer from 5 to 120");
  const limit = one ? String(minutes) : "${{ matrix.os == 'windows-latest' && " + minutes.windows + " || " + minutes.linux + " }}";
  return fs.readFileSync(TEMPLATE, "utf8").replace(/\r\n/g, "\n").replace("__LIMIT__", () => limit).replace("__OWNER__", () => OWNER);
}

module.exports = { FLOW, generate, limitsOf, savedPins, savedPinList, publiclyReadable };
