// #1417 (docs/specs/typed-setting-at-night.md part A): a typed line writes the clone's shared settings, so it is judged
// against the base's config too, not only the session's worktree; and what an old clone's git key or a value's case change.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { typed, refused, passes } = require("../helpers/typed-setting");

/** a night run in a worktree whose committed config is looser than the base's */
function looserWorktree(t, normal) {
  const p = typed(t);
  const file = path.join(p.wt, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  config.work = { ...config.work, profiles: { ...config.work?.profiles, normal: { ...config.work?.profiles?.normal, ...normal } } };
  fs.writeFileSync(file, JSON.stringify(config));
  p.git("-C", p.wt, "commit", "-q", "-m", "looser", "trickster.config.json");
  p.night();
  return p;
}

test("refuses a set line that loosens the base's config, though not the worktree's", { timeout: 120000 }, (t) => {
  const p = looserWorktree(t, { specReady: "warn", shortLines: 500 });
  refused(p, "set work.specReady warn");
  refused(p, "set work.shortLines 500");
  passes(p, "set work.specReady block");
});

test("refuses a work line that loosens the base's config, though not the worktree's", { timeout: 120000 }, (t) => {
  const p = looserWorktree(t, { specCases: "warn", specReady: "warn", shortLines: 500 });
  refused(p, "work light", /^Not set: work light \(.*specReady.*\) loosens a check during a night run\./s);
  assert.equal(p.profile(), "");
});

test("counts an old clone's git key as the current place of the builder's check", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.git("config", "--local", "trickster.builderCheckOn", "github");
  p.night();
  refused(p, "set work.builderCheckOn pc");
  passes(p, "set work.builderCheckOn github");
});

test("keeps the case of a typed value", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  p.own({ "work.profiles.normal.handoffDir": "Notes/HandOff" });
  passes(p, "set work.handoffDir Notes/HandOff");
  assert.equal(p.value("work.profiles.normal.handoffDir"), "Notes/HandOff");
});
