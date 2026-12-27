// The local merge gate of `trickster merge <pr>` (docs/specs/ship-merge.md, Test plan): the lanes the PR's changed files
// select (the base's config, docs-only PRs included) and `doctor --audit` run on the PR's head commit before `gh pr
// merge`. Fake gh and a bare remote with refs/pull/1/head; lanes are test/helpers/gate-lane.js (it logs where it ran).
// Effects are checked (lanes run, PR state, what is left behind), wording only where the spec fixes it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { gitIn, project, templateSet, minimalConfig, PIN } = require("../helpers/project");
const { gating, deadPid, ROOT } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { secured } = require("../helpers/secured"); // #677 spec miss: a PR editing trickster.config.json (or with an unread diff) is strict, it needs a security APPROVED
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const lines = (count, text = "line") => `${Array.from({ length: count }, (_, at) => `${text} ${at}`).join("\n")}\n`;
const SPEC = "<!-- template: spec -->\n## Status\nx\n"; // the spec template's Spec values and Test plan are missing
const SLEEP = "setTimeout(() => {}, 500);\n"; // a literal delay: test-quality finding literal-delay
const SPAWN = "const { spawn } = require('node:child_process');\nspawn(process.execPath, ['-v']);\n"; // child-not-stopped
// #973: a short text PR needs a story and a reader; these docs-only PRs test the gate, so the short path is off
const NO_SHORT = { work: { profiles: { normal: { shortLines: 0 } } } };
const templates = templateSet(); // the fixture built once for the tests that take a copy (#711)
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });
const prState = (p) => read(p.file)[0].state;
/** a commit on the branch that the base has too (feature/x and main alike): the base's own state */
const seedBase = (p, file, text) => { p.commit(file, text, `base: ${file}`); p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main"); };
test("a docs-only PR that breaks the docs lane is refused naming the lane, pr merge never called; fixed, it merges", (t) => {
  const p = gating(t, NO_SHORT);
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  const refused = p.merge();
  assert.equal(refused.status, 1, p.say(refused));
  assert.match(refused.stderr, /Merge gate red: lane docs failed on [0-9a-f]{7}/);
  assert.equal(p.merged(), false, "pr merge never called"); assert.equal(prState(p), "OPEN");
  assert.deepEqual(p.ran(), ["docs"], "the docs-covering lane ran on a docs-only change");
  p.commit("docs/guide.md", "# Guide\nfine\n"); p.publish();
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged)); assert.equal(prState(p), "MERGED");
  assert.match(merged.stdout, /Merge gate: PR #1 at [0-9a-f]{7}: lanes docs on 1 changed file/);
  assert.match(merged.stdout, /Merge gate green: docs; no new audit findings in changed files/);
});
test("zero lanes: no fallbackLane and a file no lane covers, or an empty diff, runs every lane", (t) => {
  const p = gating(t, { fallbackLane: undefined });
  p.commit("Z/other.txt", "BROKEN but covered by no lane"); p.publish();
  assert.equal(p.merge().status, 0);
  assert.deepEqual([...p.ran()].sort(), ["A", "B", "docs"]);
  const empty = gating(t, { fallbackLane: undefined });
  empty.publish(); // the PR's head is the base itself: nothing changed
  const run = empty.merge();
  assert.equal(run.status, 0, empty.say(run));
  assert.deepEqual([...empty.ran()].sort(), ["A", "B", "docs"], "an empty diff is never zero lanes");
});
test("audit: a new finding in a changed file blocks and is listed; the gate's green run certifies the head for a retry", (t) => {
  const p = gating(t);
  p.commit("docs/specs/new.md", SPEC); p.commit("test/slow.test.js", SLEEP); p.publish();
  const refused = p.merge();
  assert.equal(refused.status, 1, p.say(refused));
  assert.match(p.say(refused), /Merge gate: doctor --audit finds new problems in files this PR changes:/);
  assert.match(p.say(refused), /- docs\/specs\/new\.md: template spec: section "## Spec values" is missing/);
  assert.match(p.say(refused), /- test\/slow\.test\.js:literal-delay/);
  assert.equal(p.merged(), false);
  const ran = p.ran().length;
  assert.ok(ran > 0, "the lanes ran before the audit");
  const again = p.merge();
  assert.match(again.stdout, /Merge gate: reused green check of [0-9a-f]{7}/, "the first run certified the head");
  assert.equal(p.ran().length, ran, "no lane ran twice");
});
test("audit: a changed file whose finding count rises over the base's blocks, even with an old finding in it", (t) => {
  const p = gating(t);
  seedBase(p, "test/slow.test.js", SLEEP); // one finding at the base
  p.commit("test/slow.test.js", `${SLEEP}${SPAWN}`); p.publish(); // and a second kind in the PR
  const refused = p.merge();
  assert.equal(refused.status, 1, p.say(refused));
  assert.match(p.say(refused), /test\/slow\.test\.js:child-not-stopped/);
  assert.equal(p.merged(), false);
});
test("audit: a changed file at its old count merges with a note; a finding in an untouched file is a note too", (t) => {
  const p = gating(t);
  seedBase(p, "docs/specs/old.md", SPEC); seedBase(p, "docs/specs/untouched.md", SPEC);
  p.commit("docs/specs/old.md", `${SPEC}more text\n`); p.commit("A/input.txt", "two"); p.publish();
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged)); assert.equal(prState(p), "MERGED");
  assert.match(merged.stdout, /Audit note \(not blocking\):.*docs\/specs\/old\.md/);
  assert.match(merged.stdout, /Audit note \(not blocking\):.*docs\/specs\/untouched\.md/);
});
test("a green certificate of the head with the same lanes is reused, no lane runs; a certificate of fewer lanes is not", (t) => {
  const p = gating(t);
  p.commit("docs/guide.md", "# Guide\n"); const sha = p.commit("A/input.txt", "two"); p.publish();
  const { save } = lib("ship", "status.js");
  const named = (...names) => p.config.lanes.filter((lane) => names.includes(lane.name));
  save({ trust: p.trust }, sha, named("A"), { root: p.wt }); // ship's light certificate of a smaller plan
  const wider = p.merge();
  assert.equal(wider.status, 0, p.say(wider));
  assert.ok(p.ran().includes("docs"), "the lane the certificate lacks ran");
  assert.doesNotMatch(wider.stdout, /reused green check/);
  const q = gating(t);
  q.commit("docs/guide.md", "# Guide\n"); const head = q.commit("A/input.txt", "two"); q.publish();
  save({ trust: q.trust }, head, q.config.lanes.filter((lane) => ["docs", "A"].includes(lane.name)), { root: q.wt });
  const same = q.merge();
  assert.equal(same.status, 0, q.say(same));
  assert.match(same.stdout, new RegExp(`Merge gate: reused green check of ${head.slice(0, 7)}`));
  assert.deepEqual(q.ran(), [], "no lane ran");
});
test("abuse: a PR that drops or weakens a lane is judged by the base's lanes and commands", (t) => {
  const dropped = gating(t);
  const keep = dropped.config.lanes.filter((lane) => lane.name !== "A");
  dropped.commit("trickster.config.json", minimalConfig({ ...dropped.config, lanes: keep })); // A dropped
  dropped.commit("A/input.txt", "BROKEN"); secured(dropped, { sha: dropped.publish() });
  const first = dropped.merge();
  assert.equal(first.status, 1, dropped.say(first)); assert.ok(dropped.ran().includes("A"), "the base's lane A ran"); assert.equal(dropped.merged(), false);
  const p = gating(t);
  const weak = p.config.lanes.map((lane) => ({ ...lane, command: `"${process.execPath}" -e ""` })); // every command now passes
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes: weak }));
  p.commit("docs/guide.md", "BROKEN\n"); secured(p, { sha: p.publish() });
  const refused = p.merge();
  assert.equal(refused.status, 1, p.say(refused)); assert.match(refused.stderr, /Merge gate red: lane docs failed/); assert.equal(p.merged(), false);
});
test("abuse: a PR's env.pass and devEnv.linkDirs change nothing the lanes see; the base's are used", (t) => {
  const p = gating(t);
  p.commit("trickster.config.json", minimalConfig({ ...p.config, env: { pass: ["GATE_SECRET"] }, devEnv: { linkDirs: ["shared"] } }));
  p.commit("A/input.txt", "two"); secured(p, { sha: p.publish() });
  put(p.wt, "shared/marker.txt", "x"); // after the commits (they `add -A`): in the checkout, not in git; only a link could carry it into the gate's worktree
  const run = p.merge({ GATE_SECRET: "s3cret" });
  assert.equal(run.status, 0, p.say(run));
  assert.ok(p.logs().length > 0);
  for (const one of p.logs()) assert.deepEqual([one.secret, one.shared], [false, false], `lane ${one.lane} saw the PR's env.pass or link`);
});
test("abuse: a PR that raises a baseline, or exempts its own long doc, is judged by the base's baselines and config", (t) => {
  const p = gating(t);
  p.commit(".trickster-baselines/test-quality.json", JSON.stringify({ "test/slow.test.js:literal-delay": 5 }));
  p.commit("test/slow.test.js", SLEEP); p.publish();
  const raised = p.merge();
  assert.equal(raised.status, 1, p.say(raised)); assert.match(p.say(raised), /test\/slow\.test\.js:literal-delay/);
  const q = gating(t);
  q.commit("trickster.config.json", minimalConfig({ ...q.config, audit: { longDocsExempt: ["docs/specs/long.md"] } }));
  q.commit("docs/specs/long.md", lines(801)); secured(q, { sha: q.publish() });
  const exempt = q.merge();
  assert.equal(exempt.status, 1, q.say(exempt)); assert.match(q.say(exempt), /docs\/specs\/long\.md: 801 lines, over the 800-line limit/);
  assert.equal(q.merged(), false);
});
test("race: a head that moved past the PR ref is refused as moved and nothing runs or merges", (t) => {
  const p = gating(t);
  p.commit("A/input.txt", "two"); secured(p, { sha: p.publish() });
  p.commit("A/input.txt", "three"); p.push(); // GitHub's PR ref and `pr view` still show the first head
  const newer = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", newer);
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run)); assert.match(run.stderr, /PR #1 head moved to [0-9a-f]+ during the merge/);
  assert.deepEqual(p.ran(), []); assert.equal(p.merged(), false); assert.deepEqual(p.left(), { worktrees: [], refs: [] });
});
test("race: a push between the gate and the merge is refused by --match-head-commit; the PR stays open", (t) => {
  const p = gating(t);
  const sha = p.commit("A/input.txt", "two"); p.publish();
  const run = p.merge({ FAKE_GH_MOVED_HEAD: "b".repeat(40) });
  assert.match(run.stdout, /Merge gate green/, "the gate ran and passed first");
  assert.equal(run.status, 1, p.say(run)); assert.match(p.say(run), /Head branch was modified/);
  const call = p.calls().find((args) => args[1] === "merge");
  assert.equal(call[call.indexOf("--match-head-commit") + 1], sha);
  assert.equal(prState(p), "OPEN");
});
test("an unapproved base lane is refused with the approve line and 'approve from a checkout of main', nothing run", (t) => {
  const p = gating(t, NO_SHORT);
  p.commit("docs/guide.md", "# Guide\n"); p.publish(); p.noApprovals();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /node "[^"\\]*bin\/trickster\.js" approve docs/);
  assert.match(run.stderr, /approve from a checkout of main/);
  assert.deepEqual(p.ran(), []); assert.equal(p.merged(), false); assert.deepEqual(p.left(), { worktrees: [], refs: [] });
});
test("cleanup: the gate's worktree and private ref are gone after red, after a thrown error and after green", (t) => {
  const p = gating(t, NO_SHORT);
  const clean = { worktrees: [], refs: [] };
  p.commit("docs/guide.md", "BROKEN\n"); p.publish();
  assert.equal(p.merge().status, 1);
  assert.ok(p.logs()[0].cwd.includes("trickster-merge-"), `the lane ran in a temp worktree: ${p.logs()[0].cwd}`);
  assert.deepEqual(p.left(), clean, "after red");
  p.commit("docs/guide.md", "fine\n"); p.publish();
  p.onBase(".trickster-baselines/test-quality.json", "{ not json"); // the audit throws on the base's baseline
  const thrown = p.merge();
  assert.notEqual(thrown.status, 0, p.say(thrown)); assert.equal(p.merged(), false);
  assert.deepEqual(p.left(), clean, "after a thrown error");
  p.onBase(".trickster-baselines/test-quality.json", "{}\n");
  const green = p.merge();
  assert.equal(green.status, 0, p.say(green));
  assert.deepEqual(p.left(), clean, "after green");
});
test("cleanup: a dead merge's worktree and ref are removed by the next merge", (t) => {
  const p = gating(t);
  const dead = deadPid();
  const stale = fs.mkdtempSync(path.join(os.tmpdir(), `trickster-merge-${dead}-`));
  t.after(() => { try { p.git("worktree", "prune"); fs.rmSync(stale, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  p.git("worktree", "add", "--detach", "-q", path.join(stale, "base"), "HEAD");
  p.git("update-ref", `refs/trickster-merge/${dead}`, "HEAD");
  assert.equal(p.left().worktrees.length, 1); assert.deepEqual(p.left().refs, [`refs/trickster-merge/${dead}`]);
  p.commit("A/input.txt", "two"); p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.left(), { worktrees: [], refs: [] });
  assert.equal(fs.existsSync(stale), false, "its temp folder is gone");
});
test("cleanup: a ref that cannot be removed is a warning naming it, never a failure of the merge", (t) => {
  const p = gating(t);
  p.commit("lock-ref", "x"); p.publish(); // the lane locks the private ref while it runs
  const refs = path.join(p.main, ".git", "refs", "trickster-merge");
  t.after(() => { try { fs.rmSync(refs, { recursive: true, force: true }); } catch { /* left in the temp project */ } });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run)); assert.equal(prState(p), "MERGED");
  assert.match(p.say(run), /warning.*refs\/trickster-merge/i);
});
test("rules: audit findings carry their file; a baselines folder, not the root's, judges them", (t) => {
  const { main } = project(t, { config: minimalConfig() });
  put(main, "docs/specs/new.md", SPEC); put(main, "test/slow.test.js", SLEEP); put(main, "docs/specs/long.md", lines(801));
  put(main, ".trickster-baselines/test-quality.json", JSON.stringify({ "test/slow.test.js:literal-delay": 5 }));
  gitIn(main, "add", "-A"); gitIn(main, "commit", "-qm", "docs");
  const { audit } = lib("audit", "run.js");
  const config = lib("lib", "config.js").withDefaults({ version: 1, trickster: PIN });
  const own = audit(main, config);
  assert.ok(Array.isArray(own.findings), "audit returns a findings list beside its problems");
  assert.ok(!own.findings.some((one) => /literal-delay/.test(one.text)), "the root's baseline allows the delay");
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "trk-baselines é "));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const base = audit(main, config, { baselines: folder }); // no baseline files there: all absent
  const fileOf = (pattern) => base.findings.find((one) => pattern.test(one.text))?.file;
  assert.equal(fileOf(/template spec/), "docs/specs/new.md");
  assert.equal(fileOf(/literal-delay/), "test/slow.test.js", "a test-quality key <file>:<rule> gives its file");
  assert.equal(fileOf(/800-line limit/), "docs/specs/long.md");
  for (const one of base.findings) assert.ok(base.problems.includes(one.text), `findings are the problems, with files: ${one.text}`);
  fs.writeFileSync(path.join(folder, "test-quality.json"), JSON.stringify({ "test/slow.test.js:literal-delay": 5 }));
  assert.ok(!audit(main, config, { baselines: folder }).findings.some((one) => /literal-delay/.test(one.text)), "judged by the folder's baseline");
});
// #1345 value 3: the base's lanes run, so a new command of the PR is said not to have run; a lane the base changed is not the PR's
test("a lane whose command the PR adds or changes is named after the green gate; one only the base changed is not", (t) => {
  const p = gating(t, { template: templates });
  const lanes = [...p.config.lanes.map((lane) => (lane.name === "A" ? { ...lane, command: `${lane.command} new` } : lane)), p.lane("C", "C", ["C/**"])];
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes }));
  p.commit("A/input.txt", "two"); secured(p, { sha: p.publish() });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const said = (name) => `Merge gate: warning: lane ${name}: this PR adds it or changes its command; this local check used the base branch's lanes, so the new command did not run here`;
  assert.deepEqual((run.stdout.split("Merge gate green")[1] || "").split(/\r?\n/).filter((line) => /warning: lane/.test(line)).sort(), [said("A"), said("C")], p.say(run));
  const behind = gating(t, { template: templates });
  behind.commit("A/input.txt", "two"); behind.publish();
  behind.onBase("trickster.config.json", minimalConfig({ ...behind.config, lanes: behind.config.lanes.map((lane) => (lane.name === "B" ? { ...lane, command: `${lane.command} new` } : lane)) }));
  const merged = behind.merge();
  assert.equal(merged.status, 0, behind.say(merged));
  assert.doesNotMatch(merged.stdout, /warning: lane/);
});
// #1345 value 4: a verdict repaired by hand (via "forced") is named at the merge, with its reason
test("merge names a verdict recorded by hand with its reason on one line; a reviewer's own verdict gets none", (t) => {
  const p = gating(t, { template: templates });
  p.commit("A/input.txt", "two"); const sha = p.publish(); secured(p, { sha });
  const data = { role: "card-reviewer", verdict: "APPROVED", sha, reason: `the report was lost\n\t${"x".repeat(300)}` };
  lib("story", "store.js").openStore(p.main).record({ story: "1", kind: "verdict", by: "claude", via: "forced", data });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const hand = run.stdout.split(/\r?\n/).filter((line) => line.startsWith("Verdict recorded by hand:"));
  assert.equal(hand.length, 1, p.say(run));
  const start = `Verdict recorded by hand: card-reviewer APPROVED at ${sha.slice(0, 7)}: `;
  assert.ok(hand[0].startsWith(start), hand[0]);
  assert.match(hand[0].slice(start.length), /^the report was lost +x+$/);
  assert.ok(hand[0].length - start.length <= 200, `at most 200 characters of reason: ${hand[0].length - start.length}`);
});
