// #675 design probe (docs/specs/design-probe.md), Test plan 3: `card save` fails closed when no spec is found or git
// fails (a feature card is refused with the note, a Fix card saves), reads a sub-story's parent spec, treats a held
// story like a todo one, and never refuses a missing `Probe` row. Temp repos with spaces and non-ASCII letters.
// Interface these tests assume (the spec leaves it): scripts/story/design-probe.js `cardRefusal(store, item, { route, git })`
// returns the refusal line (the whole "card refused: ..." text) or null, `git` like specSources' option.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn, minimalConfig } = require("../helpers/project");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { v4Text, commitSpec, cardFile } = require("../helpers/probe-spec");

const T = { timeout: 120000 };
const NO_SPEC = (id) => new RegExp(`card refused: [^\\n]*\\(#${id}\\): no spec found \\(looked for docs/specs/\\*\\.md whose first heading names [^\\n]*\\(#${id}\\) or its parent, on branch .+, then main; commit the spec on the story's branch first[^)]*\\) \\(rule design-probe\\)`);

function setup(t) {
  const p = storyProject(t, { branches: { base: "main" } }, {});
  p.card = cardFile(p);
  p.add = (title, ...flags) => { p.ok("add", title, ...flags); return p.id(title); };
  p.save = (id) => p.run("card", "save", String(id), p.card);
  return p;
}
const refused = (done, pattern) => { assert.equal(done.status, 1, done.stdout); assert.match(done.stderr, pattern); };
const saved = (done) => { assert.equal(done.status, 0, done.stdout + done.stderr); return done; };

test("fail closed: a feature card with no spec on its branch or base is refused with the no-spec message, a Fix card saves", T, (t) => {
  const p = setup(t);
  const feature = p.add("Cart é", "--kind", "feature");
  refused(p.save(feature), NO_SPEC(feature));
  const fix = p.add("A fix é", "--kind", "fix");
  require("../helpers/spec-ready").readySpec(p, fix); // #857: a Fix needs a ready spec
  saved(p.save(fix));
});

test("fail closed: a repository with no commits refuses a feature card with the note, and saves a Fix card", T, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü empty "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const repo = path.join(dir, "no commits");
  fs.mkdirSync(repo);
  gitIn(repo, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(repo, "trickster.config.json"), minimalConfig({ branches: { base: "main" } }));
  const run = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: repo, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, GIT_CONFIG_GLOBAL: path.join(dir, "none") } });
  const card = cardFile({ dir }, "card");
  for (const [title, kind] of [["Cart é", "feature"], ["A fix é", "fix"]]) assert.equal(run("add", title, "--kind", kind).status, 0, title);
  refused(run("card", "save", "1", card), /card refused: [^\n]*\(#1\): no spec found .*base branch main not found.*\(rule design-probe\)/);
  const fix = run("card", "save", "2", card); // #857 (a spec miss): a Fix needs a ready spec, and a repository with no commits holds none
  assert.equal(fix.status, 1, "a Fix card has no spec stage, but waits for its ready spec");
  assert.match(fix.stderr, /[^\n]*\(#2\): the spec is not ready: no spec found/);
});

test("fail closed: a git that times out refuses a feature card with the timeout in the note, a Fix card is never checked", T, (t) => {
  const p = setup(t);
  const feature = p.add("Cart é", "--kind", "feature");
  const fix = p.add("A fix é", "--kind", "fix");
  commitSpec(p, feature, { text: v4Text(feature) }); // a valid spec exists: only git fails
  const { cardRefusal } = require(path.join(ROOT, "scripts", "story", "design-probe.js"));
  const store = require(path.join(ROOT, "scripts", "story", "store.js")).openStore(p.main);
  const items = store.read().items;
  const timedOut = () => ({ error: Object.assign(new Error("spawnSync git ETIMEDOUT"), { code: "ETIMEDOUT" }) });
  const line = cardRefusal(store, items.find((item) => item.id === feature), { route: "normal", git: timedOut });
  assert.match(line, new RegExp(`card refused: #${feature}: no spec found \\(looked for docs/specs/\\*\\.md whose first heading names #${feature} or its parent, on branch .+, then main; commit the spec on the story's branch first[^)]*\\) \\(rule design-probe\\)`));
  assert.match(line, /git timed out after 10 s/);
  assert.equal(cardRefusal(store, items.find((item) => item.id === fix), { route: "normal", git: timedOut }), null);
});

test("sub-story: a sub-story of a story with a valid spec saves", T, (t) => {
  const p = setup(t);
  const parent = p.add("Cart é", "--kind", "feature");
  commitSpec(p, parent, { text: v4Text(parent) });
  saved(p.save(p.add("Cart part ü", "--kind", "feature", "--parent", String(parent))));
});

test("sub-story: a sub-story of a story whose spec lacks the section is refused naming that spec", T, (t) => {
  const p = setup(t);
  const parent = p.add("Cart é", "--kind", "feature");
  commitSpec(p, parent, { text: v4Text(parent, { parts: { "Design probe": null } }) });
  const part = p.add("Cart part ü", "--kind", "feature", "--parent", String(parent));
  refused(p.save(part), new RegExp(`card refused: [^\\n]*\\(#${part}\\): spec docs/specs/probe-fixture\\.md has no "## Design probe" section \\(rule design-probe\\)`));
});

test("hold: a story on hold saves like a todo one, and is refused alike without the section", T, (t) => {
  const p = setup(t);
  const good = p.add("Cart é", "--kind", "feature");
  commitSpec(p, good, { text: v4Text(good) });
  const bad = p.add("Grid ü", "--kind", "feature");
  commitSpec(p, bad, { text: v4Text(bad, { parts: { "Design probe": null } }) });
  for (const id of [good, bad]) p.ok("hold", String(id), "waiting for the owner", "--ask");
  saved(p.save(good));
  refused(p.save(bad), new RegExp(`card refused: [^\\n]*\\(#${bad}\\): spec docs/specs/probe-fixture\\.md has no "## Design probe" section`));
});

test("probe line: a card without a Probe: line saves with a note on stderr, a card with one saves with none", T, (t) => {
  const p = setup(t);
  const id = p.add("Cart é", "--kind", "feature");
  commitSpec(p, id, { text: v4Text(id) });
  assert.doesNotMatch(fs.readFileSync(p.card, "utf8"), /^\| Probe \|/m);
  assert.match(saved(p.save(id)).stderr, /probe/i, "a note, never a refusal");
  p.card = cardFile(p, "with-probe", { know: [["Probe", "nothing new"]] });
  assert.doesNotMatch(saved(p.save(id)).stderr, /probe/i);
});
