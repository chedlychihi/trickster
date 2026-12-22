// Story #1129, part A, row 10 of docs/specs/test-layout-move.md (journey lane-folder-move): the merge gate runs the
// BASE's lanes on the HEAD's tree. Base = transitional lanes (each testGlob names a flat test and its lane folder);
// head = the moved tree (the flat tests git-mv'd into the lane folders, the config on the final globs). Every moved test
// must still run under the base's lanes: each test appends its own path to a marker file outside the project.
// Passes today by design (the lane glob of #667 PR 1 accepts both layouts); it guards the move PR.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, minimalConfig } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { secured } = require("../helpers/secured");

const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const NAMES = ["unit", "merge"];
const lane = (name, testGlob) => ({ name, command: HEAD, testGlob, files: [`test/${name}/**`] });
const baseLanes = NAMES.map((name) => lane(name, [`test/zürich ${name}.test.js`, `test/${name}/**/*.test.js`]));
const headLanes = NAMES.map((name) => lane(name, `test/${name}/**/*.test.js`));
const body = (marker, name) => `require('node:fs').appendFileSync(${JSON.stringify(marker)}, require('node:path').relative(process.cwd(), __filename).replace(/\\\\/g, '/') + '\\n');\nrequire('node:test')(${JSON.stringify(name)}, () => {});\n`;

test("the gate runs the moved tests under the base's lanes: every one ran from its lane folder, the PR merges", { timeout: 300000 }, (t) => {
  const p = gating(t, { lanes: baseLanes, fallbackLane: "unit" });
  const marker = path.join(p.dir, "ran.log");
  for (const name of NAMES) put(p.wt, `test/zürich ${name}.test.js`, body(marker, name));
  put(p.wt, "test/unit/already.test.js", body(marker, "already"));
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes: baseLanes }), "base: transitional lanes");
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  for (const name of NAMES) assert.equal(p.run("approve", [name]).status, 0, `approve ${name}`);

  for (const name of NAMES) { fs.mkdirSync(path.join(p.wt, "test", name), { recursive: true }); gitIn(p.wt, "mv", `test/zürich ${name}.test.js`, `test/${name}/moved.test.js`); }
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes: headLanes }), "the move");
  secured(p, { sha: p.publish() }); // the PR edits trickster.config.json: strict
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  assert.equal(read(p.file)[0].state, "MERGED");
  const ran = fs.readFileSync(marker, "utf8").split("\n").filter(Boolean).sort();
  assert.deepEqual(ran, ["test/merge/moved.test.js", "test/unit/already.test.js", "test/unit/moved.test.js"], "each moved test ran once, from its new path");
});
