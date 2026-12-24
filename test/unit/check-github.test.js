// #956 (docs/specs/builder-check-on-github.md, Test plan, "Rules"): the rules of a builder's check on GitHub.
// THE CONTRACT these tests assume (the spec leaves the shapes open; the builder follows it, or changes it here first):
//   scripts/lanes/check-github.js exports
//     settingOf({ profile, clone, ci }) -> { value, set, from, note? }   profile: work.profiles.<name>.builderCheckOn, clone: the clone's
//       setting, ci: the base's prGate.ci. `set` is what is asked (clone, else profile, else "pc"); `from` is "clone" | "profile" |
//       "default"; `value` is `set`, but "pc" when set is "github" and ci is not "github", with a `note` naming prGate.ci.
//     judge({ sha, repo, required, checks, headBefore, headAfter }) -> { code, state }; checks are `gh pr checks --json
//       name,bucket,workflow,event,link` entries or null (unread). code 0 green; 1 red (a required check failed or was skipped);
//       3 otherwise. state: "unread" | "moved" (head is not sha before or after) | "red" | "cancelled" (a cancel, nothing newer) |
//       "pending" (a required name has no entry that counts, or one is pending) | "green". An entry counts only when its workflow is
//       "trickster-ci", its event "pull_request" and its link starts https://github.com/<repo>/actions/runs/ (case-blind).
//     clip(text, max = 40) -> text without control characters and invisible marks (rule approval HIDING; newline stays), at most max lines.
//     labelChanges(have, want) -> { add, remove }: only what differs. draftTitle(ref, title) -> "#<ref>: <title> (draft)".
//     workBranchProblem({ branch, storyBranch, protectedBranches, dirty }) -> null or the one line that stops the check
//       (protected branch, a branch that is not the story's, a dirty tree).
//   The wait's times: env TRICKSTER_CHECK_GITHUB_TIMES, JSON seconds { wait: 540, start: 120, poll: 15 } by default (journey).
//   `trickster work --checks github|pc|default`: git config `trickster.builderCheckOn` of the clone (`default` unsets it); the plain
//     print adds the line `checks: <value> (<clone|profile <name>|default>)` and, when github is off for lack of prGate.ci, a line naming prGate.ci.
//   scripts/ship/train.js pick() skips a PR with isDraft; scripts/dashboard/prs.js createPrs().list() entries carry draft: true for one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { NAMES, run, both } = require("../helpers/ci-clock");

const T = { timeout: 120000 };
const lib = (...parts) => require("../../" + path.posix.join(...parts));
const G = () => lib("scripts", "lanes", "check-github.js");
const SHA = "a".repeat(40);
const REPO = "acme/shop";
const HIDDEN = new RegExp("[\\u0000-\\u0008\\u000b-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069\\ufeff]");
const judged = (checks, extra = {}) => G().judge({ sha: SHA, repo: REPO, required: NAMES, checks, headBefore: SHA, headAfter: SHA, ...extra });

test("the setting: clone beats profile beats the base's route; github counts only on the github route, else pc with the reason", () => {
  const s = (input) => G().settingOf(input);
  assert.deepEqual({ ...s({ ci: "github" }) }, { value: "pc", set: "pc", from: "default" }); // #1260: asked, never assumed
  assert.deepEqual({ ...s({ ci: "local" }) }, { value: "pc", set: "pc", from: "default" });
  assert.equal(s({ profile: "pc", ci: "github" }).value, "pc");
  assert.equal(s({ profile: "github", ci: "github" }).value, "github");
  assert.equal(s({ profile: "github", ci: "github" }).from, "profile");
  assert.equal(s({ profile: "github", clone: "pc", ci: "github" }).value, "pc");
  assert.equal(s({ profile: "pc", clone: "github", ci: "github" }).from, "clone");
  const off = s({ clone: "github", ci: "local" });
  assert.equal(off.value, "pc");
  assert.equal(off.set, "github");
  assert.match(off.note, /prGate\.ci/);
});

test("a green needs every required name passed, in a trickster-ci pull_request run of this repository, at the pushed commit", () => {
  assert.deepEqual({ code: judged(both()).code, state: judged(both()).state }, { code: 0, state: "green" });
  const tie = (list) => ({ code: judged(list).code, state: judged(list).state });
  assert.deepEqual(tie([run(NAMES[0], "fail"), run(NAMES[1])]), { code: 1, state: "red" });
  assert.deepEqual(tie([run(NAMES[0]), run(NAMES[1], "skipping")]), { code: 1, state: "red" });
  assert.deepEqual(tie([run(NAMES[0]), run(NAMES[1], "pending")]), { code: 3, state: "pending" });
  assert.deepEqual(tie([run(NAMES[0])]), { code: 3, state: "pending" }, "a required name that never started");
  assert.deepEqual(tie([run(NAMES[0]), run(NAMES[1], "cancel")]), { code: 3, state: "cancelled" });
  for (const other of [{ workflow: "other" }, { event: "push" }, { link: "https://github.com/evil/shop/actions/runs/1/job/2" }, { workflow: "", event: "", link: "" }]) {
    const found = judged([run(NAMES[0]), run(NAMES[1], "pass", other)]);
    assert.notEqual(found.code, 0, JSON.stringify(other));
    assert.equal(found.state, "pending", JSON.stringify(other));
  }
  const moved = judged(both(), { headBefore: "b".repeat(40) });
  assert.deepEqual({ code: moved.code, state: moved.state }, { code: 3, state: "moved" });
  assert.equal(judged(both(), { headAfter: "b".repeat(40) }).state, "moved");
  assert.deepEqual({ code: judged(null).code, state: judged(null).state }, { code: 3, state: "unread" });
  assert.equal(judged("not a list").state, "unread");
});

test("the log is shown without hidden characters and at most 40 lines", () => {
  const text = ["a\u001b[31mred\u001b[0m", "b\u202edrow", "c\u200bd\u0000e", ...Array.from({ length: 100 }, (_, at) => `line ${at}\u202e\u200b\u001b[0m`)].join("\n");
  const out = G().clip(text);
  assert.doesNotMatch(out, HIDDEN);
  assert.ok(out.split("\n").length <= 40);
  assert.deepEqual(out.split("\n"), Array.from({ length: 40 }, (_, at) => `line ${at + 60}`), "the last forty lines");
  assert.equal(G().clip("one\ntwo", 5), "one\ntwo");
  assert.equal(G().clip("1\n2\n3\n4", 2), "3\n4");
});

test("a label changes only when it differs; the draft's title names the story and says draft", () => {
  assert.deepEqual(G().labelChanges(["feature", "risk: low"], ["feature", "risk: low"]), { add: [], remove: [] });
  assert.deepEqual(G().labelChanges(["feature", "risk: low"], ["feature", "risk: high"]), { add: ["risk: high"], remove: ["risk: low"] });
  assert.equal(G().draftTitle("a-956", "A builder's check"), "#a-956: A builder's check (draft)");
  assert.equal(G().draftTitle("a-956", "feat: a check"), "feat: a check (a-956)"); // #1307 value 9
});

test("the check refuses a protected branch, a branch that is not the story's and a dirty tree; a clean story branch passes", () => {
  const ok = { branch: "feature/x", storyBranch: "feature/x", protectedBranches: ["main", "stable"], dirty: false };
  assert.equal(G().workBranchProblem(ok), null);
  assert.match(G().workBranchProblem({ ...ok, branch: "main", storyBranch: "main" }), /protected/);
  assert.match(G().workBranchProblem({ ...ok, branch: "feature/other" }), /story/);
  assert.match(G().workBranchProblem({ ...ok, dirty: true }), /clean|commit/);
});

test("the train skips a draft", () => {
  const prs = [{ number: 1, createdAt: "2026-12-14T08:00:00Z", isDraft: true }, { number: 2, createdAt: "2026-12-14T09:00:00Z" }];
  assert.deepEqual(lib("scripts", "ship", "train.js").pick(prs, { max: 5, batch: [] }), [2]);
});

test("builderCheckOn accepts pc or github, no profile holds a default, and rejects other values", () => {
  const { withDefaults, validateConfig, FORMAT } = lib("scripts", "lib", "config.js");
  for (const profile of Object.values(withDefaults({}).work.profiles)) assert.equal(profile.builderCheckOn, undefined); // #1260: no default, so setup and the settings skill can ask
  for (const value of ["pc", "github"]) {
    assert.deepEqual(validateConfig({ version: FORMAT, work: { profiles: { normal: { builderCheckOn: value } } } }), []);
  }
  assert.ok(validateConfig({ version: FORMAT, work: { profiles: { normal: { builderCheckOn: "elsewhere" } } } }).some((line) => line.startsWith("work.profiles.normal.builderCheckOn:")));
});

test("a draft stays Building in the stage and status, never moves to Merge on the dashboard or counts as mergeable", () => {
  const item = { id: 1, title: "work", stage: "building", link: { branch: "feature/x", pr: 12 } };
  const view = { prs: { 12: { state: "OPEN", branch: "feature/x", draft: true } }, branches: {} };
  assert.equal(lib("scripts", "story", "stages.js").stageOf(item, view), "building");
  const state = lib("scripts", "story", "status-state.js").stateOf(item, { view, checks: [], now: Date.now() });
  assert.equal(state.id, "building");
  assert.match(state.text, /draft.*12/);
  assert.equal(lib("scripts", "dashboard", "placement.js").mergedByPr(item, [{ number: 12, draft: true }]), false);
  assert.equal(lib("scripts", "story", "needs-you.js").mergeable([{ state: "OPEN", isDraft: true, reviewDecision: "APPROVED" }]).length, 0);
});

test("the sweep names open drafts of dropped and held stories with a close command and changes nothing", () => {
  const items = [{ id: 1, resolution: { kind: "dropped" }, link: { branch: "feature/a" } }, { id: 2, hold: { reason: "later" }, link: { branch: "feature/b" } }, { id: 3, link: { branch: "feature/c" } }];
  const prs = items.map((one) => ({ number: one.id + 10, state: "OPEN", isDraft: true, headRefName: one.link.branch }));
  const before = JSON.stringify({ items, prs });
  const lines = lib("scripts", "story", "draft-prs.js").leftovers(items, prs, REPO);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /draft PR #11.*gh pr close 11 --repo acme\/shop/);
  assert.match(lines[1], /draft PR #12.*gh pr close 12 --repo acme\/shop/);
  assert.equal(JSON.stringify({ items, prs }), before);
});

test("the dashboard's PR list marks a draft so it is not counted", T, async (t) => {
  const { fixture, lib: dash } = require("../helpers/dashboard-live");
  const where = fixture(t, { bare: true });
  where.git("remote", "add", "origin", "https://github.com/alice/shop.git");
  const file = path.join(where.dir, "fake gh prs.json");
  fs.writeFileSync(file, JSON.stringify([{ number: 12, state: "OPEN", isDraft: true, statusCheckRollup: [] }, { number: 13, state: "OPEN", statusCheckRollup: [] }]));
  const before = { TRICKSTER_GH: process.env.TRICKSTER_GH, FAKE_GH_FILE: process.env.FAKE_GH_FILE };
  Object.assign(process.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: file });
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const prs = dash("dashboard", "prs.js").createPrs({ root: where.main });
  await prs.refresh();
  assert.deepEqual(prs.list().map((one) => [one.number, one.draft === true]).sort((a, b) => a[0] - b[0]), [[12, true], [13, false]]);
});

// --- `trickster work --checks` -------------------------------------------------------------------------------------
const CLI = path.join(ROOT, "bin", "trickster.js");
const owned = (t) => { const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) }); fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true }); return p; };
const work = (p, args, extra = {}) => spawnSync(process.execPath, [CLI, "work", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
  env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "", CLAUDECODE: "", ...extra } });

test("`work --checks`: the owner sets and unsets it and the print says where it comes from; github off the github route says why", T, (t) => {
  const p = owned(t);
  assert.match(work(p, []).stdout, /^checks: pc \(default\)$/m);
  const set = work(p, ["--checks", "github"]);
  assert.equal(set.status, 0, `${set.stdout}${set.stderr}`);
  assert.match(set.stdout, /^checks: github \(clone\)$/m);
  assert.match(set.stdout, /prGate\.ci/, "this project is not on the github route");
  const back = work(p, ["--checks", "default"]);
  assert.equal(back.status, 0);
  assert.match(back.stdout, /^checks: pc \(default\)$/m);
  const bad = work(p, ["--checks", "elsewhere"]);
  assert.notEqual(bad.status, 0);
  assert.match(work(p, []).stdout, /^checks: pc \(default\)$/m, "a bad value writes nothing");
});

test("`work --checks`: a subagent only prints and the setting stays", T, (t) => {
  const p = owned(t);
  const refused = work(p, ["--checks", "github"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /a subagent may only print/);
  assert.match(work(p, []).stdout, /^checks: pc \(default\)$/m);
});
