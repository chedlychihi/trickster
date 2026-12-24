// #870 (docs/specs/profile-proof.md, Test plan 14 and 14b; value 9, "Compare"): the merge gate judges the CI workflow against
// ONE generated text. The BASE may hold the new text, the one-job text, a frozen copy of the #705 parallel text or a saved pin's
// (so a repo not yet moved is not "hand-edited"); the HEAD must equal the new text. Fake gh, the fixtures of test/merge/ci-route-merge.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { FLOW, beforeTimes } = require("../helpers/ci-flow");
const { secured } = require("../helpers/secured");

const INSTALL = path.join(ROOT, "scripts", "install");
const read = (name) => fs.readFileSync(path.join(INSTALL, name), "utf8").replace(/\r\n/g, "\n");

/** a template file filled the way generate() fills it (the steps, the owner, the limits), so a frozen text needs no generator */
function filled(name) {
  assert.ok(fs.existsSync(path.join(INSTALL, name)), `${name} exists`);
  const { OWNER } = require("../../hooks/pinned");
  const { limitsOf } = require("../../scripts/install/ci-workflow");
  const { linux, windows } = limitsOf();
  const steps = read("trickster-ci-steps.yml").split("__OWNER__").join(OWNER);
  return read(name).split("__STEPS__\n").join(steps).replace("__LINUX__", String(linux)).replace("__WINDOWS__", String(windows))
    .replace("__LIMIT__", `\${{ matrix.os == 'windows-latest' && ${windows} || ${linux} }}`);
}
/** the text the generator writes now: it must be the one fixed text, with the run-time shape switch */
function generated() {
  const { generate, limitsOf } = require("../../scripts/install/ci-workflow");
  const text = generate(undefined, limitsOf());
  assert.match(text, /TRICKSTER_SERIAL/, "generate() returns the one text with the TRICKSTER_SERIAL switch");
  return text;
}
const OLD = { "the one-job text": () => filled("trickster-ci.template.yml"), "the frozen #705 parallel text": () => filled("trickster-ci-parallel-705.template.yml"),
  "the text without the token in the plan step of main": () => beforeTimes(generated()) };

test("14: a PR that changes the workflow to anything but the new text is refused, even to the one-job text of today's files", { timeout: 240000 }, (t) => {
  const p = hosted(t, { base: { [FLOW]: generated() }, files: { [FLOW]: OLD["the one-job text"]() } });
  refused(p, p.merge(), /CI workflow|trickster-ci\.yml/);
});

test("14b: a base of the new text merges a PR that leaves the workflow alone, with no local lane", { timeout: 240000 }, (t) => {
  const p = hosted(t, { base: { [FLOW]: generated() } });
  merged(p, p.merge());
  assert.deepEqual(p.ran(), []);
});

for (const [name, text] of Object.entries(OLD)) {
  test(`14b: a base of ${name} is accepted, and the PR that moves it to the new text merges (the one workflow PR)`, { timeout: 240000 }, (t) => {
    const p = hosted(t, { base: { [FLOW]: text() }, files: { [FLOW]: generated() } });
    secured(p); // a workflow edit is a risky path: strict, the security review's APPROVED
    merged(p, p.merge());
  });

  test(`14b: a base of ${name} with a PR that changes it to something else is refused`, { timeout: 240000 }, (t) => {
    const other = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
    generated(); // the new text exists first, so the refusal below is the compare's and not a missing feature
    const p = hosted(t, { base: { [FLOW]: text() }, files: { [FLOW]: other } });
    refused(p, p.merge(), /CI workflow|trickster-ci\.yml/);
  });
}
