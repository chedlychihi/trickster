// #851 part A (docs/specs/safety-before-release.md, Test plan "settings-wait"): a PR that changes the permission rules
// needs the security review and never merges by itself. Real `trickster merge`, fake gh (test/helpers/merge-train.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { train, say } = require("../helpers/merge-train");
const { templateSet } = require("../helpers/project");
const { seedState, entry, autoMergeOn } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 300000 };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const RULES = { ".claude/settings.json": "{ \"permissions\": { \"allow\": [\"Bash(*)\"] } }\n" };
const opened = (t, prs) => train(t, prs.map((files) => ({ files })), { template: tpls });
/** the security-reviewer's APPROVED at PR n's head, beside the fixture's `approved` */
const secure = (p, n) => p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
const auto = (p) => { p.asked("1 --auto"); return p.run("merge", ["1", "--auto"]); };
const night = (p) => {
  const end = new Date(Date.now() + 3600e3);
  const value = `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
  seedState(trustDir(p.main), { autoMerge: entry("on"), nightRun: { value, at: new Date(Date.now() - 3600e3).toISOString(), by: "owner" } });
};
/** exit 1, PR 1 still open, the line says how the user merges it */
function waits(p, run, line) {
  assert.equal(run.status, 1, say(run));
  assert.equal(p.states()[1], "OPEN", say(run));
  assert.ok(say(run).includes(line), say(run));
}
const merged = (p, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[1], "MERGED", say(run)); };

test("--auto leaves a PR that changes .claude/settings.json open, by day and in a night run; the plain merge merges it", T, (t) => {
  const p = opened(t, [RULES]);
  secure(p, 1);
  autoMergeOn(p);
  const line = "PR #1 changes .claude/settings.json: --auto never merges a config or workflow change, only the owner does: with their yes, trickster merge 1";
  waits(p, auto(p), line);
  night(p);
  waits(p, auto(p), line);
  merged(p, p.run("merge", ["1"]));
});

test("an --auto train merges the normal PR and leaves the settings PR", T, (t) => {
  const p = opened(t, [{ ".claude/settings.local.json": "{}\n" }, { "A/two.txt": "two\n" }]);
  secure(p, 1);
  autoMergeOn(p);
  const run = p.train(["--auto"]);
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" }, say(run));
});

test("away with awayMerge any leaves a settings PR open; back, it merges", T, (t) => {
  const p = opened(t, [RULES]);
  secure(p, 1);
  autoMergeOn(p);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  waits(p, p.run("merge", ["1"]), "PR #1 changes .claude/settings.json: while away only the owner merges a config or workflow change: once back, trickster merge 1");
  for (const key of ["trickster.mode", "trickster.awayUntil"]) p.git("config", "--local", "--unset", key);
  merged(p, p.run("merge", ["1"]));
});

test("a plain merge of a settings file or a switch file without the security review is refused", { timeout: 600000 }, (t) => {
  const files = [".claude/settings.json", ".claude/settings.local.json", ...["switches", "switch-rules", "settings-deny", "settings", "workflow-mode", "not-the-user", "chat-hook"].map((name) => `scripts/lib/${name}.js`), "scripts/ship/auto-merge.js", "scripts/ship/away-merge.js", "scripts/ship/own-start.js"];
  const p = opened(t, files.map((file) => ({ [file]: "{}\n" })));
  const got = files.map((file, at) => {
    const run = p.run("merge", [String(at + 1)]);
    return `${file}: ${run.status === 1 && /run the security-reviewer/.test(say(run)) ? "refused" : `exit ${run.status}`}`;
  });
  assert.deepEqual(got, files.map((file) => `${file}: refused`));
});

for (const [file, stays] of [["web/.claude/settings.json", true], ["web/settings.json", false]]) {
  test(`--auto ${stays ? "leaves" : "merges (guard)"} a PR that changes ${file}`, T, (t) => {
    const p = opened(t, [{ [file]: "{}\n" }]);
    secure(p, 1);
    autoMergeOn(p);
    if (stays) waits(p, auto(p), "trickster merge 1");
    else merged(p, auto(p));
  });
}
