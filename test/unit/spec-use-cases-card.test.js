// #896 spec template v4 (docs/features/reviews-and-building.md), Test plan 4: `card save` by the spec's mark (value 10) and by the clone's
// profile (`specCases`). The doc lint, config and text tests: test/unit/spec-use-cases.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { v4Text, specText, sectionOf, commitSpec, cardFile } = require("../helpers/probe-spec");

const NEEDS_V4 = 'needs "<!-- template: spec v4 -->" and the sections "## Use cases", "## User journeys", "## Design probe"';
const withCases = (cases, options = {}) => v4Text(options.id ?? 1, { ...options, parts: { ...options.parts, "Use cases": cases } });

// ---------- Test plan 4: card save by the spec's mark (value 10)

/** A project with its card file; p.story(title, { text(id) → spec text | specs }) adds a feature story and commits its spec on its branch → id */
function setup(t, config = {}, profile) {
  const env = {};
  const p = storyProject(t, { branches: { base: "main" }, ...config }, env);
  fs.writeFileSync(path.join(p.dir, "global gitconfig"), "");
  Object.assign(env, { HOME: p.dir, GIT_CONFIG_GLOBAL: path.join(p.dir, "global gitconfig") });
  if (profile) gitIn(p.main, "config", "--local", "trickster.work", profile);
  p.card = cardFile(p, "card");
  p.story = (title, text) => { p.ok("add", title, "--kind", "feature"); const id = p.id(title); if (text) commitSpec(p, id, { file: "probe-0.md", text: text(id) }); return id; };
  p.onBase = (id, mark) => commitSpec(p, id, { branch: "main", file: "probe-0.md", text: specText(id, { mark }) });
  p.save = (id) => p.run("card", "save", String(id), p.card);
  p.saved = (id) => fs.existsSync(path.join(p.state, "cards", `${id}.json`));
  return p;
}
const saves = (p, id, done) => { assert.equal(done.status, 0, done.stdout + done.stderr); assert.equal(p.saved(id), true); return done; };
const refuses = (p, id, done, text) => { assert.equal(done.status, 1, done.stdout); assert.ok(done.stderr.includes(text), done.stderr); assert.equal(p.saved(id), false, "a refused card writes no file"); };
const v3Branch = (id) => specText(id, { mark: "spec v3", section: sectionOf() });

test("card save: a new spec v4 with valid sections is saved", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", (one) => v4Text(one));
  saves(p, id, p.save(id));
});

test("card save: a new spec v3 or spec v2 is refused naming spec v4 and the three sections", { timeout: 120000 }, (t) => {
  const p = setup(t);
  for (const [at, mark] of ["spec v3", "spec v2"].entries()) {
    const id = p.story(`Cart ${at} é`, (one) => specText(one, { mark, section: sectionOf() }));
    refuses(p, id, p.save(id), NEEDS_V4);
  }
});

test("card save: a spec v2 on the base re-marked spec v3 on the branch is refused naming spec v4", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const id = p.story("Cart é");
  p.onBase(id, "spec v2");
  commitSpec(p, id, { file: "probe-0.md", text: v3Branch(id) });
  refuses(p, id, p.save(id), NEEDS_V4);
});

test("card save: a spec v3 on the base with a bad probe is refused by the probe check", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const id = p.story("Cart é");
  p.onBase(id, "spec v3");
  commitSpec(p, id, { file: "probe-0.md", text: specText(id, { mark: "spec v3" }) });
  refuses(p, id, p.save(id), `spec docs/specs/probe-0.md has no "## Design probe" section`);
});

test("card save: a spec v3 on the base with a valid probe stays saved without the new sections", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const id = p.story("Cart é");
  p.onBase(id, "spec v3");
  commitSpec(p, id, { file: "probe-0.md", text: `${v3Branch(id)}\nEdited on the branch.\n` });
  saves(p, id, p.save(id));
});

test("card save: a spec v2 on the base is saved as today", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const id = p.story("Cart é");
  p.onBase(id, "spec v2");
  saves(p, id, p.save(id));
});

test("card save: a spec v3 on the base re-marked spec v4 with valid sections is saved", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const id = p.story("Cart é");
  p.onBase(id, "spec v3");
  commitSpec(p, id, { file: "probe-0.md", text: v4Text(id) });
  saves(p, id, p.save(id));
});

test("card save: a v4 use-case gap is refused under block, with the section line", { timeout: 120000 }, (t) => {
  const p = setup(t, {}, "normal");
  const id = p.story("Cart é", (one) => withCases("- A developer wants a spec when starting", { id: one }));
  refuses(p, id, p.save(id), 'section "## Use cases": line');
});

test("card save: a v4 use-case gap under a warn profile is saved and prints the warning line", { timeout: 120000 }, (t) => {
  const p = setup(t, { work: { profiles: { normal: { specCases: "warn" } } } });
  const id = p.story("Cart é", (one) => withCases("- A developer wants a spec when starting", { id: one }));
  const done = saves(p, id, p.save(id));
  assert.match(done.stdout + done.stderr, /^warning: .*section "## Use cases": line \d+ has no outcome/m);
});

test("card save: designProbe.kinds false skips the probe check only; the use-case gap and the mark rule still refuse under block", { timeout: 120000 }, (t) => {
  const p = setup(t, { designProbe: { kinds: false } }, "normal");
  const gap = p.story("Cart é", (one) => v4Text(one, { parts: { "Use cases": "- A developer wants a spec when starting", "Design probe": null } }));
  refuses(p, gap, p.save(gap), 'section "## Use cases": line');
  const old = p.story("Old é", (one) => specText(one, { mark: "spec v3" }));
  refuses(p, old, p.save(old), NEEDS_V4);
});

test("card save: a spec v4 with neither Use cases nor User journeys is refused under block, naming both", { timeout: 120000 }, (t) => {
  const p = setup(t, {}, "normal");
  const id = p.story("Cart é", (one) => v4Text(one, { parts: { "Use cases": null, "User journeys": null } }));
  refuses(p, id, p.save(id), 'section "## Use cases" is missing');
  assert.match(p.save(id).stderr, /section "## User journeys" is missing/);
});

test("card save: a spec v4 with neither section is saved under warn with both warnings", { timeout: 120000 }, (t) => {
  const p = setup(t, { work: { profiles: { normal: { specCases: "warn" } } } });
  const id = p.story("Cart é", (one) => v4Text(one, { parts: { "Use cases": null, "User journeys": null } }));
  const out = saves(p, id, p.save(id));
  assert.match(out.stdout + out.stderr, /^warning: .*section "## Use cases" is missing/m);
  assert.match(out.stdout + out.stderr, /^warning: .*section "## User journeys" is missing/m);
});
