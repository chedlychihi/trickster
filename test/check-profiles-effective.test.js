// #641 part b1 (docs/specs/check-profiles.md, "Effective profile"): the pure rule `effective({ forced, story, clone,
// default })` of scripts/lib/profile.js → { name, source } with source one of default, clone, story, forced. No gate calls it yet.
// Choice of these tests (the spec's "strictest of forced, story, clone and the default" would make a looser choice
// worthless): the chosen profile is the story's, else the clone's, else the default; forced strict only raises it.
const test = require("node:test");
const assert = require("node:assert/strict");

const effective = (input) => {
  const { effective: pure } = require("../scripts/lib/profile");
  assert.equal(typeof pure, "function", "scripts/lib/profile.js exports effective");
  return pure({ default: "standard", ...input });
};

test("effective: with no choice the default decides, source default", () => {
  assert.deepEqual(effective({}), { name: "standard", source: "default" });
  assert.deepEqual(effective({ default: "quick" }), { name: "quick", source: "default" });
});

test("effective: the clone's choice beats the default, source clone, looser or stricter", () => {
  assert.deepEqual(effective({ clone: "quick" }), { name: "quick", source: "clone" });
  assert.deepEqual(effective({ clone: "strict" }), { name: "strict", source: "clone" });
});

test("effective: a story's choice beats the clone's, even a looser one", () => {
  assert.deepEqual(effective({ clone: "strict", story: "quick" }), { name: "quick", source: "story" });
  assert.deepEqual(effective({ clone: "quick", story: "strict" }), { name: "strict", source: "story" });
});

test("effective: forced strict raises a looser choice and names forced as the source", () => {
  assert.deepEqual(effective({ forced: "strict", clone: "quick" }), { name: "strict", source: "forced" });
  assert.deepEqual(effective({ forced: "strict", story: "standard" }), { name: "strict", source: "forced" });
  assert.deepEqual(effective({ forced: "strict" }), { name: "strict", source: "forced" });
});

test("effective: forced never lowers a stricter choice, the choice's source stays", () => {
  assert.deepEqual(effective({ forced: "standard", story: "strict" }), { name: "strict", source: "story" });
  assert.deepEqual(effective({ forced: null, default: "strict" }), { name: "strict", source: "default" });
});

test("effective: an unknown profile name throws, naming it", () => {
  assert.throws(() => effective({ clone: "turbo" }), /turbo/);
});

test("order: stricter reads quick < standard < strict", () => {
  const { stricter } = require("../scripts/lib/profile");
  assert.equal(typeof stricter, "function", "scripts/lib/profile.js exports stricter(a, b) → the stricter name");
  assert.equal(stricter("quick", "standard"), "standard");
  assert.equal(stricter("strict", "standard"), "strict");
  assert.equal(stricter("quick", "quick"), "quick");
});
