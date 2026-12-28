// #1078 (docs/specs/light-one-builder.md, build item 3): the call line of a saved card names `codex run` only when the card
// is not saved for a builder and Codex is on. Only the fake Codex of test/helpers/codex.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { fixture, CARD } = require("../helpers/codex");

const CLI = path.join(ROOT, "bin", "trickster.js");

/** The fixture's story #1 (tests written, a ready spec); p.save(by) saves its card, p.call() is its `trickster next` line */
function world(t, { enabled = true } = {}) {
  const p = fixture(t, enabled, "dirty");
  p.cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "", CLAUDE_PROJECT_DIR: p.main }, encoding: "utf8", windowsHide: true, timeout: 120000 });
  p.save = (by) => {
    const file = path.join(p.dir, "card é.md");
    fs.writeFileSync(file, CARD);
    const done = p.cli("story", "card", "save", "1", file, "--for", by);
    assert.equal(done.status, 0, `card save: ${done.stderr}`);
  };
  p.call = () => {
    const done = p.cli("next");
    assert.equal(done.status, 0, done.stderr);
    const line = done.stdout.split("\n").find((one) => one.includes("(#1): "));
    assert.ok(line, `no call line for #1:\n${done.stdout}`);
    return done.stdout.slice(done.stdout.indexOf(line));
  };
  p.save("codex");
  // in work, as a story with its tests written is on the board: else the call line asks for a spec first
  require("../helpers/stage-moves").legacyMove(p.store, 1, "tests", { branch: "feature/a-1-value" });
  return p;
}

test("the call line names codex run for a card saved for Codex, the builder for one saved --for builder or with Codex off", { timeout: 300000 }, (t) => {
  const p = world(t);
  assert.match(p.call(), /trickster codex run 1/);
  p.save("builder");
  assert.doesNotMatch(p.call(), /codex run/, "saved for a builder");
  assert.match(p.call(), /trickster:builder/);
  const off = world(t, { enabled: false });
  assert.doesNotMatch(off.call(), /codex run/, "Codex off");
  assert.match(off.call(), /trickster:builder/);
});
