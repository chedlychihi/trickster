// #675 design probe (docs/specs/design-probe.md), Test plan 2: `trickster story card save` refuses a card of a feature
// story whose spec (found by specSources on the story's branch, never in a checkout) has no valid `## Design probe`
// (value 12(b)). Temp repos with spaces and non-ASCII letters, HOME and GIT_CONFIG_GLOBAL in the temp dir, no network.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { sectionOf, specText, v4Text, commitSpec, cardFile } = require("../helpers/probe-spec");

const T = { timeout: 120000 };
const noSection = (id, file) => `card refused: #${id}: spec ${file} has no "## Design probe" section (rule design-probe)`;

/** A project with its card file; p.story(title, { kind, spec: [{ file, text }] }) adds a story and commits its specs on its branch → id */
function setup(t, config = {}, cardOptions = {}) {
  const env = {};
  const p = storyProject(t, { branches: { base: "main" }, ...config }, env);
  fs.writeFileSync(path.join(p.dir, "global gitconfig"), "");
  Object.assign(env, { HOME: p.dir, GIT_CONFIG_GLOBAL: path.join(p.dir, "global gitconfig") });
  p.card = cardFile(p, "card", cardOptions);
  // `tests`: the test-writer's fact, which a risky card needs (it names the branch the story's spec is on, so the spec is read there)
  p.story = (title, { kind = "feature", specs = [{}], tests = false } = {}) => {
    p.ok("add", title, "--kind", kind);
    const id = p.id(title);
    for (const [at, spec] of specs.entries()) commitSpec(p, id, { file: `probe-${at}.md`, text: spec.v4 ? v4Text(id, spec.v4) : specText(id, spec.options), ...(spec.file ? { file: spec.file } : {}) });
    if (tests) p.ok("fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: `feature/${id}-probe`, commit: "abc1234", failing: 2 }));
    return id;
  };
  p.save = (id, ...flags) => p.run("card", "save", String(id), p.card, ...flags);
  p.cardJson = (id) => fs.existsSync(path.join(p.state, "cards", `${id}.json`));
  return p;
}
const saved = (done) => { assert.equal(done.status, 0, done.stdout + done.stderr); return done; };
const refusedAs = (p, id, done, line) => {
  assert.equal(done.status, 1, done.stdout);
  const expected = line.replace(`#${id}`, `${p.item(id).title} (#${id})`);
  assert.ok(done.stderr.includes(expected), done.stderr);
  assert.equal(p.cardJson(id), false, "a refused card writes no file");
  assert.ok(!p.item(id).route, "a refused card writes no route");
};
const V4 = (v4 = {}) => ({ v4 }); // a valid spec v4 (docs/specs/spec-use-cases.md): a spec new on a branch needs it

test("card save: a feature card whose branch spec lacks the section is refused with the message, nothing written", T, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", { specs: [{ options: { mark: "spec v4" } }] });
  assert.equal(fs.existsSync(path.join(p.main, "docs", "specs")), false, "the spec is on its branch only");
  refusedAs(p, id, p.save(id), noSection(id, "docs/specs/probe-0.md"));
});

test("card save: the same card saves once the branch spec holds the section", T, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", { specs: [V4()] });
  saved(p.save(id));
  assert.equal(p.cardJson(id), true);
});

test("card save: a spec marked spec or spec v2 on line 1, CRLF too, is exempt without the section", T, (t) => {
  const p = setup(t);
  for (const [at, options] of [{ mark: "spec" }, { mark: "spec v2" }, { mark: "spec", crlf: true }].entries()) {
    const id = p.story(`Cart ${at} é`, { specs: [] });
    commitSpec(p, id, { branch: "main", file: `probe-${at}.md`, text: specText(id, options) }); // old marks stay exempt only on the base
    saved(p.save(id));
  }
});

test("card save: a mark on line 3, after a BOM, spec v1, spec v99, spec v03 or no mark is checked and refused without the section", T, (t) => {
  const p = setup(t);
  for (const [at, options] of [{ mark: "spec", markAt: 3 }, { mark: "spec", bom: true }, { mark: "spec v1" }, { mark: "spec v99" }, { mark: "spec v03" }, { mark: null }].entries()) {
    const id = p.story(`Cart ${at} é`, { specs: [{ options }] });
    refusedAs(p, id, p.save(id), noSection(id, "docs/specs/probe-0.md"));
  }
});

test("card save: an unmarked spec with a valid section saves", T, (t) => {
  const p = setup(t);
  saved(p.save(p.story("Cart é", { specs: [{ options: { mark: null, section: sectionOf() } }] })));
});

test("card save: two specs of the story, one lacking the section, is refused naming the one lacking it", T, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", { specs: [V4(), { options: { mark: "spec v4" } }] });
  refusedAs(p, id, p.save(id), noSection(id, "docs/specs/probe-1.md"));
});

test("card save: a spec of another story whose heading says builds on #<id> does not satisfy this story", T, (t) => {
  const p = setup(t);
  p.ok("add", "Other é", "--kind", "feature");
  const id = p.story("Cart é", { specs: [] });
  const other = p.id("Other é");
  commitSpec(p, id, { file: "other.md", text: specText(other, { mark: "spec v3", section: sectionOf(), heading: `Other: a change (story #${other}, builds on #${id})` }) });
  const done = p.save(id);
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, new RegExp(`card refused: [^\\n]*\\(#${id}\\): no spec found`));
});

test("card save: a spec of another story that builds on this one is not read when this story's own spec is valid", T, (t) => {
  const p = setup(t);
  p.ok("add", "Other é", "--kind", "feature");
  const id = p.story("Cart é", { specs: [V4()] });
  const other = p.id("Other é");
  commitSpec(p, id, { file: "other.md", text: specText(other, { mark: "spec v3", heading: `Other: a change (story #${other}, builds on #${id})` }) });
  saved(p.save(id));
});

test("card save: a risky card of a feature story is refused alike without the section", T, (t) => {
  const p = setup(t, {}, { extra: "## First real run\n- a stale-branch test: a branch behind its base\n" });
  const id = p.story("Ship é", { specs: [{ options: { mark: "spec v4" } }], tests: true });
  refusedAs(p, id, p.save(id, "--route", "risky"), noSection(id, "docs/specs/probe-0.md"));
});

test("card save: a Fix and a Chore card save with no spec at all", T, (t) => {
  const p = setup(t);
  for (const kind of ["chore", "fix"]) { // the Fix last: its spec commit puts its branch ahead, an in-flight story the Chore card would clash with
    const id = p.story(`A ${kind} é`, { kind, specs: [] });
    if (kind === "fix") require("../helpers/spec-ready").readySpec(p, id); // #857: a Fix needs a ready spec (no design probe asks for one)
    saved(p.save(id));
  }
});

test("card save: a tiny-route card of a feature story saves with a spec lacking the section", T, (t) => {
  const p = setup(t, {}, { files: ["docs/guide.md"] });
  const id = p.story("Guide é", { specs: [{ options: { mark: "spec v4" } }] });
  assert.match(saved(p.save(id)).stdout, new RegExp(`[^\\n]*\\(#${id}\\) route tiny`));
});

test("card save: designProbe.kinds false turns the refusal off, even for a risky card", T, (t) => {
  const p = setup(t, { designProbe: { kinds: false }, planner: { overlap: "warn" } }, { extra: "## First real run\n- a stale-branch test: a branch behind its base\n" });
  saved(p.save(p.story("Cart é", { specs: [V4({ parts: { "Design probe": null } })] })));
  saved(p.save(p.story("Ship é", { specs: [], tests: true }), "--route", "risky"));
});

test("card save: a valid section still meets the tests-written fact of a started full chain", T, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", { specs: [V4()] });
  p.ok("fact", String(id), "agent-started", "--force", "test setup: the full chain has started", "--by", "test-writer", "--data", JSON.stringify({ role: "test-writer" }));
  const done = p.save(id);
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /tests-written/);
});

test("card save: a valid section still meets the Failure modes of a protected path", T, (t) => {
  const p = setup(t, { runtime: { protected: ["src/core/"] } }, { files: ["src/core/store.js"], extra: "## First real run\n- a stale-branch test: a branch behind its base\n" }); // a protected path routes risky
  const done = p.save(p.story("Core é", { specs: [V4()], tests: true }));
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /Card is missing: Failure modes/);
});

test("card save: a valid section still meets the risky card's ## First real run", T, (t) => {
  const p = setup(t);
  const done = p.save(p.story("Ship é", { specs: [V4()] }), "--route", "risky");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /## First real run/);
});

// Fix round 1 (security finding 1): the old-mark exemption holds only for a spec file already on the base branch with that mark
const notOld = (file) => `spec ${file} is not an old-mark spec on base main: a spec new on the branch or re-marked needs "<!-- template: spec v4 -->" and the sections "## Use cases", "## User journeys", "## Design probe"`;
const onBase = (p, id, mark) => commitSpec(p, id, { branch: "main", file: "probe-0.md", text: specText(id, { mark }) }); // main is held by the temp project: it takes the commit there

test("card save: a spec new on the branch marked spec v2 or spec without the section is refused, nothing written", T, (t) => {
  const p = setup(t);
  for (const [at, mark] of ["spec v2", "spec"].entries()) {
    const id = p.story(`Cart ${at} é`, { specs: [{ options: { mark } }] });
    refusedAs(p, id, p.save(id), notOld("docs/specs/probe-0.md"));
  }
});

test("card save: a spec on the base with spec v2, edited on the branch and still spec v2, stays exempt", T, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", { specs: [] });
  onBase(p, id, "spec v2");
  commitSpec(p, id, { file: "probe-0.md", text: `${specText(id, { mark: "spec v2" })}\nEdited on the branch.\n` });
  saved(p.save(id));
});

test("card save: a spec spec v3 on the base whose mark the branch changes to spec v2 is refused", T, (t) => {
  const p = setup(t);
  const id = p.story("Cart é", { specs: [] });
  onBase(p, id, "spec v3");
  commitSpec(p, id, { file: "probe-0.md", text: specText(id, { mark: "spec v2" }) });
  refusedAs(p, id, p.save(id), notOld("docs/specs/probe-0.md"));
});

test("card save: a spec marked spec v2 on a branch whose base ref is missing is refused (guard: no spec found)", T, (t) => {
  const p = setup(t, { branches: { base: "gone" } });
  const id = p.story("Cart é", { specs: [{ options: { mark: "spec v2" } }] });
  require("../helpers/project").gitIn(p.main, "branch", "-D", "gone");
  const done = p.save(id);
  assert.equal(done.status, 1, done.stdout);
  assert.equal(p.cardJson(id), false);
});
