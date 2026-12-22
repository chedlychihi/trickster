// #889 (docs/specs/codex-job-kinds.md): a work-profile setting (work.profiles.<name>.codexNever, codexPromptPaths) decides
// which jobs Codex takes. A job's kind (screen, prompts, risky, code) is read from the card's Files, Targets and route.
// Only the fake Codex runs (test/helpers/codex.js); every child here ends before its test does.
// Choices of these tests (the spec fixes the outcome, not the wording): the refusal text names the kind, the setting key
// `work.profiles.<profile>.codexNever` and `--for builder`; story #2 is a chore so the card gate needs no spec or tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");
const { cardFor, knowWith } = require("../helpers/card");
const Cards = require("../../scripts/story/cards");
const { validateConfig } = require("../../scripts/lib/config");

const CLI = path.join(ROOT, "bin", "trickster.js");
const UI = { ui: { files: ["web/**"] } };

/** a complete card whose File column names these paths (parts: other `know` or `risk` rows) */
const cardOf = (files, parts = {}) => cardFor(files, { risk: [], ...parts });
const DRY_RUN = { risk: [["First real run", "A dry run."]] };
const TARGETS = { know: knowWith("Targets", "shots/cart.png@abcdef1 (owner confirmed)") };

/** a project with the fake Codex on, the given work knobs, and a chore story #2 for the card CLI */
function project(t, extra = {}, { profile } = {}) {
  const p = fixture(t, true, "dirty", extra);
  p.store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Chore é", kind: "chore" }));
  if (profile) p.git("config", "--local", "trickster.work", profile);
  p.cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "" }, encoding: "utf8", windowsHide: true, shell: false, timeout: 60000 });
  p.save = (files, who = "codex", parts) => {
    const file = path.join(p.dir, "cards é", `${files[0].replace(/\W/g, "_")}.md`);
    put(path.dirname(file), path.basename(file), cardOf(files, parts));
    return p.cli("story", "card", "save", "2", file, "--for", who);
  };
  p.saved = () => fs.existsSync(path.join(p.store.dir, "cards", "2.json"));
  return p;
}
const NEVER = (name = "normal") => new RegExp(`work\\.profiles\\.${name}\\.codexNever`);

test("config: codexNever and codexPromptPaths are valid work-profile keys; an unknown kind is refused naming the key", { timeout: 120000 }, () => {
  const base = { version: require("../../scripts/lib/config").FORMAT, trickster: require("../helpers/project").PIN };
  const ok = { ...base, work: { profiles: { light: { codexNever: ["screen", "risky"], codexPromptPaths: ["docs/specs"] } } } };
  assert.deepEqual(validateConfig(ok), []);
  const bad = validateConfig({ ...base, work: { profiles: { normal: { codexNever: ["art"] } } } });
  assert.ok(bad.some((line) => line.startsWith("work.profiles.normal.codexNever")), bad.join(" | "));
});

for (const [kind, files, extra, route] of [
  ["screen", ["web/cart.html"], {}, UI],
  ["prompts", ["skills/orchestrate/SKILL.md"], {}, {}],
  ["risky", ["scripts/hooks/guard.js"], DRY_RUN, {}],
]) {
  test(`card save --for codex refuses a ${kind} card, names the setting and saves nothing`, { timeout: 120000 }, (t) => {
    const p = project(t, route);
    const done = p.save(files, "codex", extra);
    assert.notEqual(done.status, 0, done.stdout);
    assert.match(done.stderr, new RegExp(kind));
    assert.match(done.stderr, NEVER());
    assert.equal(p.saved(), false);
  });
}

test("card save --for codex refuses a card with a Targets line as a screen card", { timeout: 120000 }, (t) => {
  const p = project(t);
  const done = p.save(["scripts/lib/cart.js"], "codex", TARGETS);
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(done.stderr, /screen/);
  assert.equal(p.saved(), false);
});

test("card save --for codex takes a plain code card", { timeout: 120000 }, (t) => {
  const p = project(t, UI);
  const done = p.save(["scripts/lib/cart.js"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved(), true);
});

test("card save --for builder takes a screen card: the rule is about Codex only", { timeout: 120000 }, (t) => {
  const p = project(t, UI);
  const done = p.save(["web/cart.html"], "builder");
  assert.equal(done.status, 0, done.stderr);
});

test("codexNever [] lets Codex take a prompts card", { timeout: 120000 }, (t) => {
  const p = project(t, { work: { profiles: { normal: { codexNever: [] } } } });
  const done = p.save(["skills/orchestrate/SKILL.md"]);
  assert.equal(done.status, 0, done.stderr);
});

test("codexPromptPaths replaces the default paths: a custom folder is prompts, skills/ no longer is", { timeout: 120000 }, (t) => {
  const p = project(t, { work: { profiles: { normal: { codexPromptPaths: ["prompts"] } } } });
  const custom = p.save(["prompts/review.md"]);
  assert.notEqual(custom.status, 0, custom.stdout);
  assert.match(custom.stderr, /prompts/);
  const old = p.save(["skills/orchestrate/SKILL.md"]);
  assert.equal(old.status, 0, old.stderr);
});

test("the clone's profile decides: the same card is taken under light (codexNever []) and refused under normal", { timeout: 120000 }, (t) => {
  const knobs = { work: { profiles: { light: { codexNever: [] } } } };
  const light = project(t, knobs, { profile: "light" });
  assert.equal(light.save(["skills/orchestrate/SKILL.md"]).status, 0);
  const normal = project(t, knobs);
  const refused = normal.save(["skills/orchestrate/SKILL.md"]);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, NEVER("normal"));
});

test("codex run refuses an either card of a never kind, naming the setting, and starts no job", { timeout: 120000 }, (t) => {
  const p = project(t);
  Cards.saveCard(p.store.dir, 1, cardOf(["rules/test-quality.md"]), { for: "either" });
  const done = p.run(["run", "1"]);
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(done.stderr, /prompts/);
  assert.match(done.stderr, NEVER());
  assert.equal(fs.existsSync(path.join(p.store.dir, "codex", "1.json")), false, "no job record");
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "capture.json")), false, "the fake Codex was not called");
});

test("codex run still runs a code card (the rule refuses only never kinds)", { timeout: 120000 }, (t) => {
  const p = project(t);
  Cards.saveCard(p.store.dir, 1, cardOf(["value.js"]), { for: "codex" });
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, done.stderr);
});

test("codex run refuses a story with an open round-cap question, and starts no job", { timeout: 120000 }, (t) => {
  const p = project(t);
  Cards.saveCard(p.store.dir, 1, cardOf(["value.js"]), { for: "codex" });
  const { ask } = require("../../scripts/story/round-cap");
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 1 ? ask(item, { sha: "a".repeat(40), findings: ["value.js:1 wrong"], fixRounds: 2, more: "", now: Date.now() }) : item)) } }));
  const done = p.run(["run", "1"]);
  assert.notEqual(done.status, 0, done.stdout);
  assert.ok(done.stderr.includes("#1 has an open round-cap question: answer it first (trickster next 1)"), done.stderr);
  assert.equal(fs.existsSync(path.join(p.store.dir, "codex", "1.json")), false, "no job record");
});

test("codex kind prints each kind and whether Codex takes it", { timeout: 120000 }, (t) => {
  const p = project(t, UI);
  for (const [files, kind, verdict] of [[["value.js"], "code", "takes"], [["web/cart.html"], "screen", "never"],
    [["agents/builder.md"], "prompts", "never"], [["scripts/hooks/guard.js"], "risky", "never"]]) {
    Cards.saveCard(p.store.dir, 1, cardOf(files), { for: "either" });
    const done = p.run(["kind", "1"]);
    assert.equal(done.status, 0, `${kind}: ${done.stderr}`);
    assert.match(done.stdout, new RegExp(`kind: ${kind}; Codex: ${verdict}`));
    assert.match(done.stdout, NEVER());
  }
});

test("skill orchestrate offers Codex only for a taken kind, through trickster codex kind", { timeout: 120000 }, () => {
  const text = fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "SKILL.md"), "utf8");
  assert.match(text, /trickster codex kind/);
});

// #1181 (docs/specs/design-polish.md, Spec value 10): a Codex screen job's prompt has the builder's list, a code job's has not
const promptOf = (p) => {
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, done.stderr);
  const { worktree } = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8"));
  return JSON.parse(fs.readFileSync(path.join(worktree, ".trickster", "capture.json"), "utf8")).input;
};
const takes = (extra = {}) => project(t0, { ...UI, work: { profiles: { normal: { codexNever: [] } } }, ...extra });
let t0;

test("codex run gives a screen job the builder's list, never the drafter's; a code job gets neither", { timeout: 240000 }, (t) => {
  t0 = t;
  const screen = takes();
  Cards.saveCard(screen.store.dir, 1, cardOf(["web/cart.html"]), { for: "codex" });
  const said = promptOf(screen);
  assert.match(said, /\*\*Scrollbar gutter\*\*/);
  assert.match(said, /\*\*Layout shift\*\*/);
  assert.doesNotMatch(said, /\*\*Front-loading\*\*/);
  const code = takes();
  Cards.saveCard(code.store.dir, 1, cardOf(["value.js"]), { for: "codex" });
  assert.doesNotMatch(promptOf(code), /Scrollbar gutter/);
});

test("codex run gives a screen job the project's override of the builder's list", { timeout: 240000 }, (t) => {
  t0 = t;
  const p = takes({ extensions: [{ kind: "override", replaces: "rule:screen-building", file: "docs/rules/our-screens.md" }] });
  put(path.join(p.main, "docs", "rules"), "our-screens.md", "# Our screen list\n\n- **Our check**: is it ours?\n");
  Cards.saveCard(p.store.dir, 1, cardOf(["web/cart.html"]), { for: "codex" });
  const said = promptOf(p);
  assert.match(said, /Our check/);
  assert.doesNotMatch(said, /Scrollbar gutter/);
});
