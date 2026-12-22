// #641 part b1 (docs/specs/check-profiles.md, "Effective profile"): the pure rule `effective({ forced, story, clone,
// default })` of scripts/lib/profile.js → { name, source } with source one of default, clone, story, forced. No gate calls it yet.
// Choice of these tests (the spec's "strictest of forced, story, clone and the default" would make a looser choice
// worthless): the chosen profile is the story's, else the clone's, else the default; forced strict only raises it.
const test = require("node:test");
const assert = require("node:assert/strict");

const effective = (input) => {
  const { effective: pure } = require("../../scripts/lib/profile");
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
  const { stricter } = require("../../scripts/lib/profile");
  assert.equal(typeof stricter, "function", "scripts/lib/profile.js exports stricter(a, b) → the stricter name");
  assert.equal(stricter("quick", "standard"), "standard");
  assert.equal(stricter("strict", "standard"), "strict");
  assert.equal(stricter("quick", "quick"), "quick");
});

// #677 part 1a (docs/specs/gates-read-profile.md, P1 to P5, P7): profileAt(ctx, { config, story, files }) is the one rule
// every gate calls. Interfaces chosen by these tests (the spec leaves them): `ctx` = { root, state, trust }; `story` = the
// story item ({ id, route: { path } }) or null; `files` = the diff's names, null when unread; `config` = the base's, null
// when unread. Result { name, source, why, knobs }: why "risky route", "forced: <first risky file>", "forced: diff not read".
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PIN } = require("../helpers/project");

const configOf = (extra = {}) => require("../../scripts/lib/config").withDefaults({ version: 1, trickster: PIN, ...extra });
const HOOK = "scripts/hooks/x.js";
const NORMAL = { id: 1, route: { path: "normal" } };

/** a context whose trust folder holds the clone's and the story's choices (the file `trickster profile` writes) */
function context(t, { clone, story } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "profile é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const ctx = { root, state: path.join(root, "state"), trust: path.join(root, "trust") };
  for (const dir of [ctx.state, ctx.trust]) fs.mkdirSync(dir);
  const stories = story ? { 1: { profile: story, at: new Date().toISOString(), by: "owner" } } : {};
  fs.writeFileSync(path.join(ctx.trust, "profile.json"), JSON.stringify({ ...(clone ? { clone } : {}), stories }));
  return ctx;
}
const profileAt = (ctx, input) => {
  const { profileAt: pure } = require("../../scripts/lib/profile");
  assert.equal(typeof pure, "function", "scripts/lib/profile.js exports profileAt");
  return pure(ctx, input);
};
const pair = (done, ...keys) => keys.map((key) => done[key]);

test("profileAt: the story's choice beats the clone's beats the default, with the config's knobs", (t) => {
  const config = configOf();
  const at = (options) => profileAt(context(t, options), { config, story: NORMAL, files: ["docs/a.md"] });
  const story = at({ clone: "strict", story: "quick" });
  assert.deepEqual(pair(story, "name", "source"), ["quick", "story"]);
  assert.deepEqual(story.knobs, config.prGate.profiles.quick);
  assert.deepEqual(pair(at({ clone: "quick" }), "name", "source"), ["quick", "clone"]);
  assert.deepEqual(pair(at({}), "name", "source"), ["standard", "default"]);
});

test("profileAt: a risky route is strict, forced, why risky route, over a story's quick; tiny and normal never loosen", (t) => {
  const config = configOf();
  const route = (path) => ({ id: 1, route: { path } });
  const risky = profileAt(context(t, { story: "quick" }), { config, story: route("risky"), files: ["docs/a.md"] });
  assert.deepEqual(pair(risky, "name", "source", "why"), ["strict", "forced", "risky route"]);
  const tiny = profileAt(context(t, { clone: "strict" }), { config, story: route("tiny"), files: ["docs/a.md"] });
  assert.deepEqual(pair(tiny, "name", "source"), ["strict", "clone"]);
  const normal = profileAt(context(t, { story: "quick" }), { config, story: NORMAL, files: ["docs/a.md"] });
  assert.deepEqual(pair(normal, "name", "source"), ["quick", "story"]);
});

test("profileAt: a risky file forces strict over the story's quick, naming the file", (t) => {
  const done = profileAt(context(t, { story: "quick" }), { config: configOf(), story: NORMAL, files: ["docs/a.md", HOOK] });
  assert.deepEqual(pair(done, "name", "source", "why"), ["strict", "forced", `forced: ${HOOK}`]);
});

test("profileAt: a risky file forces strict over the clone's quick", (t) => {
  const done = profileAt(context(t, { clone: "quick" }), { config: configOf(), story: NORMAL, files: [HOOK] });
  assert.deepEqual(pair(done, "name", "source"), ["strict", "forced"]);
});

test("profileAt: a PR with no story and a risky file is strict, forced", (t) => {
  const done = profileAt(context(t, { clone: "quick" }), { config: configOf(), story: null, files: [HOOK] });
  assert.deepEqual(pair(done, "name", "source"), ["strict", "forced"]);
});

test("profileAt: prGate.router false and a risky file is still strict, forced (D2)", (t) => {
  const done = profileAt(context(t, { story: "quick" }), { config: configOf({ prGate: { router: false } }), story: NORMAL, files: [HOOK] });
  assert.deepEqual(pair(done, "name", "source"), ["strict", "forced"]);
});

test("profileAt: a story that chose strict keeps its source; forced only raises", (t) => {
  const done = profileAt(context(t, { story: "strict" }), { config: configOf(), story: NORMAL, files: [HOOK] });
  assert.deepEqual(pair(done, "name", "source"), ["strict", "story"]);
});

test("profileAt: an unread diff is strict, forced, why 'forced: diff not read'", (t) => {
  const done = profileAt(context(t, { story: "quick" }), { config: configOf(), story: NORMAL, files: null });
  assert.deepEqual(pair(done, "name", "source", "why"), ["strict", "forced", "forced: diff not read"]);
});

test("profileAt: an unread base (no config) is strict from the code's defaults, and says so", (t) => {
  const done = profileAt(context(t, { story: "quick" }), { config: null, story: NORMAL, files: ["docs/a.md"] });
  assert.equal(done.name, "strict");
  assert.match(done.why, /base not read/);
  assert.equal(done.knobs.review, "risky");
});

test("profileAt: the profile definitions are the given base config's, never another's", (t) => {
  const config = configOf({ prGate: { profiles: { strict: { review: "none" } } } });
  const done = profileAt(context(t, {}), { config, story: NORMAL, files: [HOOK] });
  assert.equal(done.name, "strict");
  assert.equal(done.knobs.review, "none", "the knobs come from the config passed in");
});

test("override expiry: a story marked merged only in stories.json keeps its override; a merged fact ends it (P7)", (t) => {
  const ctx = context(t, { story: "quick" });
  fs.writeFileSync(path.join(ctx.state, "stories.json"), JSON.stringify({ items: [{ id: 1, title: "t", resolution: { merged: true } }] }));
  const { readState } = require("../../scripts/lib/profile");
  assert.equal(readState(ctx.trust, ctx.state).stories[1]?.profile, "quick", "stories.json alone does not end it");
  require("../../scripts/story/facts").appendFact(path.join(ctx.state, "facts.jsonl"), { kind: "merged", story: 1, by: "merge", data: {} });
  assert.equal(readState(ctx.trust, ctx.state).stories[1], undefined, "a merged fact ends it");
});
