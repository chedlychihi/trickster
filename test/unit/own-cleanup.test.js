// #877 part 2 (docs/specs/own-cleanup.md, value 5): which saved versions of a clone stay. Interface chosen by these tests:
// scripts/install/update-parts.js exports trimVersions({ saved, current, previous, configs }) → { keep, remove }:
//   saved: the version names found in <state>/pkg as v<version> (strings, any order); current, previous: current.json's
//   `version` and `previous` (either can be missing); configs: { "<where>": <the parsed trickster.config.json> } of the
//   base and of each standing worktree (the old branches' too); a config names a version with `pin`, else `trickster`
//   (hooks/pinned.js namedVersion; "dev" names none).
//   keep: { "<version>": "<reason>" } with the reason naming why (`newest 5`, `current`, `before the current`, `named by <where>`);
//   remove: the versions that go, newest first. A name no saved copy has is never invented into keep; nothing of it throws.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const { trimVersions } = require(path.join(ROOT, "scripts", "install", "update-parts.js"));
const dev = (n) => `0.1.4-dev.${n}`;
const run = (from, to) => Array.from({ length: to - from + 1 }, (_, at) => dev(from + at));
const names = (keep) => Object.keys(keep).sort();

test("the newest 5 stay, in version order: dev.10 is newer than dev.9", { timeout: 120000 }, () => {
  const { keep, remove } = trimVersions({ saved: run(1, 10), configs: {} });
  assert.deepEqual(names(keep), run(6, 10).sort());
  assert.deepEqual(remove, run(1, 5).reverse());
  for (const reason of Object.values(keep)) assert.match(reason, /newest 5/);
});

test("a release counts as newer than a dev version of the same number, and an older release stays out of the newest 5 by number", { timeout: 120000 }, () => {
  const saved = ["0.1.3", "0.1.4-dev.1", "0.1.4", "0.1.5-dev.1", "0.1.5-dev.2", "0.1.5-dev.3", "0.1.5"];
  const { keep, remove } = trimVersions({ saved, configs: {} });
  assert.deepEqual(names(keep), ["0.1.4", "0.1.5", "0.1.5-dev.1", "0.1.5-dev.2", "0.1.5-dev.3"]);
  assert.deepEqual(remove.sort(), ["0.1.3", "0.1.4-dev.1"]);
});

test("5 or fewer saved: nothing goes", { timeout: 120000 }, () => {
  const { keep, remove } = trimVersions({ saved: run(1, 5), configs: {} });
  assert.deepEqual(remove, []);
  assert.equal(Object.keys(keep).length, 5);
});

test("the current version and the one before it stay when they are old, each with its reason", { timeout: 120000 }, () => {
  const { keep, remove } = trimVersions({ saved: run(1, 9), current: dev(2), previous: dev(1), configs: {} });
  assert.match(keep[dev(2)], /current/);
  assert.match(keep[dev(1)], /before/);
  assert.deepEqual(remove, [dev(4), dev(3)]);
});

test("a version the base's config names stays; `pin` first, else `trickster`", { timeout: 120000 }, () => {
  const { keep } = trimVersions({ saved: run(1, 9), configs: { base: { pin: dev(3), trickster: dev(2) }, other: { trickster: dev(1) } } });
  assert.match(keep[dev(3)], /named by base/);
  assert.equal(keep[dev(2)], undefined, "`trickster` is read only when there is no `pin`");
  assert.match(keep[dev(1)], /named by other/);
});

test("a version only an old branch's config names stays, the reason names that worktree", { timeout: 120000 }, () => {
  const where = "worktree old branch é";
  const { keep, remove } = trimVersions({ saved: run(1, 9), current: dev(9), configs: { base: { pin: dev(9) }, [where]: { pin: dev(2) } } });
  assert.match(keep[dev(2)], new RegExp(`named by ${where}`));
  assert.ok(!remove.includes(dev(2)));
  assert.deepEqual(remove, [dev(4), dev(3), dev(1)]);
});

test('a config with "dev", no name or no version names nothing; a name no saved copy has is not kept as a copy', { timeout: 120000 }, () => {
  const { keep, remove } = trimVersions({ saved: run(1, 7), configs: { a: { trickster: "dev" }, b: {}, c: { pin: dev(40) }, d: null } });
  assert.deepEqual(names(keep), run(3, 7).sort());
  assert.deepEqual(remove, [dev(2), dev(1)]);
});

test("a current or previous version that is not saved is not invented", { timeout: 120000 }, () => {
  const { keep } = trimVersions({ saved: run(1, 6), current: dev(99), previous: dev(98), configs: {} });
  assert.deepEqual(names(keep), run(2, 6).sort());
});
