// The hand-off folder (docs/specs/dashboard-status-band.md, #873, Test plan 6 and 7). Contract the tests pin:
//  - `scripts/story/handoff-folder.js` `handoffDir(root, config)` -> the absolute folder: `<root>/.trickster/handoffs` by
//    default, else `<root>/<work.profiles.<current profile>.handoffDir>` (the profile of workflow-mode.js profileName);
//  - the job card (`cards.js` rules) names the hand-off and PR body files in that folder;
//  - agent prompts, skills and rules name it as `<handoff-dir>`, never `<scratchpad>/handoff`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const T = { timeout: 120000 };
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const slashes = (value) => value.replace(/\\/g, "/");
const owned = (t) => {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
  return { ...where, config: lib("lib", "config.js").loadConfig(where.main) };
};
/** the config with `handoffDir` set on a profile */
const moved = (config, name, handoffDir) => ({ ...config, work: { ...config.work, profiles: { ...config.work.profiles, [name]: { ...config.work.profiles[name], handoffDir } } } });

test("hand-off folder: the default is .trickster/handoffs in the repo", T, (t) => {
  const where = owned(t);
  assert.equal(path.resolve(lib("story", "handoff-folder.js").handoffDir(where.main, where.config)), path.resolve(where.main, ".trickster", "handoffs"));
});

test("hand-off folder: the current work profile's setting moves it; another profile's setting does not", T, (t) => {
  const where = owned(t);
  const current = lib("lib", "workflow-mode.js").profileName(where.main, where.config);
  const other = current === "light" ? "turbo" : "light";
  const at = (config) => path.resolve(lib("story", "handoff-folder.js").handoffDir(where.main, config));
  assert.equal(at(moved(where.config, current, "out/Ünï reports")), path.resolve(where.main, "out", "Ünï reports"), "the current profile's key moves the folder");
  assert.equal(at(moved(where.config, other, "elsewhere")), path.resolve(where.main, ".trickster", "handoffs"), "a profile that is not current leaves it");
});

test("hand-off folder: the job card names the hand-off and PR body files in the profile folder", T, (t) => {
  const where = owned(t);
  const scratchpad = path.join(where.dir, "scratch pad");
  const current = lib("lib", "workflow-mode.js").profileName(where.main, where.config);
  const card = (config) => lib("story", "cards.js").rules("builder", { root: where.main, config, scratchpad });
  const folder = slashes(path.resolve(where.main, ".trickster", "handoffs"));
  assert.ok(slashes(card(where.config)).includes(`${folder}/<id>-builder.md`), "the default folder holds the hand-off file");
  assert.ok(slashes(card(where.config)).includes(`${folder}/<id>-pr-body.md`), "and the PR body");
  assert.doesNotMatch(slashes(card(where.config)), /\/handoff\/<id>/, "the old scratchpad folder is gone");
  const custom = slashes(path.resolve(where.main, "out", "reports"));
  assert.ok(slashes(card(moved(where.config, current, "out/reports"))).includes(`${custom}/<id>-builder.md`), "the setting moves it");
});

const NAMING = ["agents/builder.md", "agents/card-reviewer.md", "agents/isolation-reviewer.md", "agents/module-reviewer.md", "agents/qa-runner.md",
  "agents/screens-checker.md", "agents/security-reviewer.md", "agents/spec-reviewer.md", "agents/ux-reviewer.md", "skills/orchestrate/notice.md", "rules/agent-reports.md"];
const filesUnder = (dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter((name) => name.endsWith(".md")).map((name) => path.join(dir, name));

test("hand-off folder: prompts, skills and rules that name a hand-off folder point at the profile folder", T, () => {
  for (const file of NAMING) assert.ok(fs.readFileSync(path.join(ROOT, file), "utf8").includes("<handoff-dir>/"), `${file} names <handoff-dir>/`);
  const stale = ["agents", "skills", "rules"].flatMap(filesUnder).filter((file) => /<scratchpad>\/handoff/.test(fs.readFileSync(path.join(ROOT, file), "utf8")));
  assert.deepEqual(stale, [], "no prompt still names the scratchpad's handoff folder");
  const rule = fs.readFileSync(path.join(ROOT, "rules", "agent-reports.md"), "utf8");
  assert.ok(rule.includes(".trickster/handoffs") && rule.includes("handoffDir"), "the rule says where the folder is and which key moves it");
});

test("hand-off folder: a refused folder cannot leave a codex job running; the shared card keeps its files inside the worktree", T, (t) => {
  const where = owned(t);
  const current = lib("lib", "workflow-mode.js").profileName(where.main, where.config);
  const bad = moved(where.config, current, "../outside");
  const cards = lib("story", "cards.js");
  assert.throws(() => cards.rules("builder", { root: where.main, config: bad }), /handoffDir/, "a builder card names the profile folder, so a bad one is refused");
  assert.doesNotThrow(() => cards.rules("codex", { root: where.main, config: bad }), "the codex rules never read the folder");
  const either = slashes(cards.rules("either", { root: where.main, config: bad }));
  assert.ok(either.includes("<worktree root>/handoff/<id>-builder.md"), "the shared card keeps the hand-off inside the job's worktree");
  assert.doesNotMatch(either, /\.trickster\/handoffs/, "never the main checkout's folder");
  // the refusal comes before the job is saved (scripts/codex/jobs.js): rules() runs ahead of the lock and saveJob
  const source = fs.readFileSync(path.join(ROOT, "scripts", "codex", "jobs.js"), "utf8");
  assert.ok(source.indexOf('Cards.rules("codex"') < source.indexOf("saveJob(store, job)"), "rules are resolved before the job is marked running");
});
