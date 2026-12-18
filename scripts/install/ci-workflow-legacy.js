// The CI workflow of the exact-pin days (before docs/specs/update-no-chore-pr.md): one pin commit written into the file.
// Kept only to recognise a project's old canonical file, so `update` may replace it with the fixed one and the merge
// gate accepts the old base file until it does. Nothing writes this text any more.
const { OWNER } = require("../../hooks/pinned");

const SHA = /^[0-9a-f]{40}$/;

/** minutes: { linux, windows }, or the one number of the files before #699 */
function legacy(commit, minutes) {
  const one = typeof minutes !== "object";
  if ((one ? [minutes] : [minutes.linux, minutes.windows]).some((value) => !Number.isInteger(value) || value < 5 || value > 120)) throw new Error("the CI job limit must be an integer from 5 to 120");
  const limit = one ? minutes : `\${{ matrix.os == 'windows-latest' && ${minutes.windows} || ${minutes.linux} }}`;
  if (!SHA.test(commit)) throw new Error("the CI workflow needs a saved 40-character pin commit");
  return `name: trickster-ci

on:
  pull_request:
  workflow_dispatch:
  schedule:
    - cron: '0 3 * * *'

permissions:
  contents: read

concurrency:
  group: trickster-ci-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  check:
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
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
        if: github.event_name != 'schedule'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js approve --all
      - name: Check the PR
        if: github.event_name != 'schedule'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js check --no-post
      - name: Approve every lane nightly
        if: github.event_name == 'schedule'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js approve --all
      - name: Check every lane nightly
        if: github.event_name == 'schedule'
        working-directory: project
        shell: bash
        run: node ../pin/bin/trickster.js check --all --no-post
`;
}

module.exports = { legacy };
