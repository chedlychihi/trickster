// Canonical GitHub workflow and clone-local saved pins (ci-route values 4 and 8). Never read a generator from a PR.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { OWNER } = require("../../hooks/pinned");
const { stateDir } = require("../lib/main-checkout");
const { defaultSource } = require("./source");
const profiles = require("../lib/config-profiles");

const FLOW = ".github/workflows/trickster-ci.yml";
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA = /^[0-9a-f]{40}$/;
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const pkgOf = (root, config) => path.join(stateDir(root, { config }), "pkg");

/** Read the disk every time: a release config's version, or the dev clone's current.json, selects the saved SHA. */
function currentPin(root, config) {
  try {
    const pkg = pkgOf(root, config);
    const version = config.trickster === "dev" ? json(path.join(pkg, "current.json")).version : config.trickster;
    if (!VERSION.test(version)) throw new Error("no version");
    const pin = json(path.join(pkg, `v${version}.json`));
    if (!SHA.test(pin.commit)) throw new Error("no commit");
    return pin.commit;
  } catch (error) { throw new Error(`no saved pin commit: run trickster update before setup/merge (${error.message})`); }
}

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

/** minutes: { linux, windows }, or the one number of the files before #699 */
function generate(commit, minutes = limitsOf()) {
  const one = typeof minutes !== "object";
  if ((one ? [minutes] : [minutes.linux, minutes.windows]).some((value) => !Number.isInteger(value) || value < 5 || value > 120)) throw new Error("the CI job limit must be an integer from 5 to 120");
  const limit = one ? minutes : `\${{ matrix.os == 'windows-latest' && ${minutes.windows} || ${minutes.linux} }}`;
  if (!SHA.test(commit)) throw new Error("the CI workflow needs a saved 40-character pin commit");
  return `name: trickster-ci

on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:
  schedule:
    - cron: '0 3 * * *'

permissions:
  contents: read

concurrency:
  group: trickster-ci-\${{ github.event_name == 'pull_request' && github.ref || github.run_id }}
  cancel-in-progress: true

jobs:
  check:
    strategy:
      fail-fast: false
      matrix:
        os: \${{ fromJSON(github.event_name == 'pull_request' && '["ubuntu-latest"]' || '["ubuntu-latest","windows-latest"]') }}
    runs-on: \${{ matrix.os }}
    timeout-minutes: ${limit}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          repository: ${OWNER}/trickster
          ref: ${commit}
          path: pin
          persist-credentials: false
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          path: project
          fetch-depth: 0
          persist-credentials: false
      - name: Verify the trickster pin
        working-directory: pin
        shell: bash
        run: test "$(git rev-parse HEAD)" = "${commit}"
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: 22
      - name: Approve the PR lanes
        if: github.event_name != 'schedule' && github.event_name != 'push'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js approve --all
      - name: Check the PR
        if: github.event_name != 'schedule' && github.event_name != 'push'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js check --no-post
      - name: Approve every lane nightly
        if: github.event_name == 'schedule' || github.event_name == 'push'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js approve --all
      - name: Check every lane nightly
        if: github.event_name == 'schedule' || github.event_name == 'push'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js check --all --no-post
`;
}

module.exports = { FLOW, generate, limitsOf, currentPin, savedPins, savedPinList, publiclyReadable };
