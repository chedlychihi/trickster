// Updates without a chore PR (docs/specs/update-no-chore-pr.md, Test plan 6-11): `trickster update` on the stable channel.
// The existing exact pin migrates once (one last chore PR), every later update changes no committed file, an optional
// `pin` brings the PR back, `--auto` asks the owner before a format migration, `--rollback` returns to the previous copy.
// Interfaces the tests fix: `update --auto`, `update --rollback`; the line `needs the owner`; `Rolled back to <version>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { saveVersion, setCurrent, currentOf } = require("../helpers/dev-pin");
const { read, bytes, PR_LINE, cli, pinned, stable, release } = require("../helpers/update-no-pr");

const slow = { timeout: 240000 };
const update = (pkg, p, ...flags) => cli(pkg, p.wt, ["update", ...flags, "--source", pkg]);

test("the first update of an exact pin migrates it once: channel and floor in the config, the ref on a branch, one last PR line", slow, (t) => {
  const p = pinned(t, "0.1.4"), pkg = release(t, "0.1.5");
  const ran = update(pkg, p);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  const config = read(path.join(p.wt, "trickster.config.json"));
  assert.deepEqual([config.channel, config.minVersion, Object.hasOwn(config, "trickster")], ["stable", "0.1.4", false]);
  assert.equal(read(path.join(p.wt, ".claude", "settings.json")).extraKnownMarketplaces.trickster.source.ref, "stable");
  assert.equal(currentOf(p.main).version, "0.1.5", "the clone holds the exact version");
  assert.match(ran.stdout, PR_LINE, "the last chore PR is printed");
});

test("the update after the migration changes no committed file and prints no PR line", slow, (t) => {
  const p = pinned(t, "0.1.4");
  const first = update(release(t, "0.1.5"), p);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const files = ["trickster.config.json", ".claude/settings.json"].map((one) => path.join(p.wt, one));
  const before = files.map(bytes);
  const next = release(t, "0.1.6");
  const ran = update(next, p);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.deepEqual(files.map(bytes), before, "the config and the settings are byte for byte the same");
  assert.equal(currentOf(p.main).version, "0.1.6");
  assert.doesNotMatch(ran.stdout, PR_LINE);
});

test("a project with the optional pin still takes a chore PR: the update rewrites pin and prints the PR line", slow, (t) => {
  const p = stable(t, { pin: "0.1.4" });
  saveVersion(p.main, "0.1.4"); setCurrent(p.main, "0.1.4");
  const ran = update(release(t, "0.1.5"), p);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(read(p.config).pin, "0.1.5");
  assert.match(ran.stdout, PR_LINE);
});

test("update --auto proceeds in the same format and changes no committed file", slow, (t) => {
  const p = stable(t);
  saveVersion(p.main, "0.1.4"); setCurrent(p.main, "0.1.4");
  const before = [bytes(p.config), bytes(p.settings)];
  const ran = update(release(t, "0.1.5"), p, "--auto");
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(currentOf(p.main).version, "0.1.5");
  assert.deepEqual([bytes(p.config), bytes(p.settings)], before);
});

test("update --auto asks the owner before a config format migration and changes nothing", slow, (t) => {
  const p = pinned(t, "0.1.4");
  const before = bytes(path.join(p.wt, "trickster.config.json"));
  const ran = update(release(t, "0.1.5"), p, "--auto");
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /needs the owner: .*format/);
  assert.ok(bytes(path.join(p.wt, "trickster.config.json")).equals(before), "the config untouched");
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", "current.json")), false, "no version moved");
});

test("update --rollback returns to the previous saved copy and changes no committed file", slow, (t) => {
  const p = pinned(t, "0.1.4");
  assert.equal(update(release(t, "0.1.5"), p).status, 0);
  const newer = release(t, "0.1.6");
  assert.equal(update(newer, p).status, 0);
  const before = [bytes(path.join(p.wt, "trickster.config.json")), bytes(path.join(p.wt, ".claude", "settings.json"))];
  const ran = cli(newer, p.wt, ["update", "--rollback", "--source", newer]); // the source is never read: a rollback fetches nothing
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /Rolled back to 0\.1\.5/);
  assert.equal(currentOf(p.main).version, "0.1.5");
  assert.deepEqual([bytes(path.join(p.wt, "trickster.config.json")), bytes(path.join(p.wt, ".claude", "settings.json"))], before);
});

test("update --rollback with no previous copy refuses and changes nothing", slow, (t) => {
  const p = stable(t);
  saveVersion(p.main, "0.1.5"); setCurrent(p.main, "0.1.5");
  const pkg = release(t, "0.1.5");
  const ran = cli(pkg, p.wt, ["update", "--rollback", "--source", pkg]);
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
  assert.match(ran.stderr, /no previous copy/);
  assert.equal(currentOf(p.main).version, "0.1.5");
});
