// #1181 (docs/features/screen-work.md, journey polish-gate): a story that changes a screen file does not reach
// the reviewers or `trickster merge` without a ux-reviewer's result verdict; the user's own "Skip design check #<id>" lifts it.
// Real merge (fake gh, bare remote) and real hooks. The stories here have no Targets line, no built fact (#1160, #1020).
// Choices of these tests: the refusal names the ux-reviewer or the design check; verdict facts are recorded straight into the store.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn, templateSet } = require("../helpers/project");
const { lookProject } = require("../helpers/look-ok-chat");
const { designScreen } = require("../helpers/design-screen");
const { gating } = require("../helpers/review-gate");
const { routeOf } = require("../helpers/review-hook");
const { read } = require("../helpers/ship");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const T = { timeout: 240000 };
const ASKS = /ux-reviewer|design check/i;

/** story #1 with an open PR #1 that changes web/page.html; p.verdict(value, sha) records a ux-reviewer's verdict */
function shop(t, ui = {}, before, more = {}) {
  // #1307: review none, so only the design gate speaks here
  const p = lookProject(t, { lookStep: false, uxReviewer: true, ...ui }, before, { template: tpls, config: { prGate: { profiles: { standard: { review: "none" } } }, ...more } });
  p.verdict = (value, sha = p.head(), mark = { lenses: 4 }) => { // lenses: the mark of a check of the built screen
    const wait = Date.now() + 15; while (Date.now() < wait); // fact times differ by a tick
    p.store.record({ story: "1", kind: "verdict", by: "hook", data: { role: "ux-reviewer", verdict: value, sha, ...mark } });
  };
  p.draft = () => p.verdict("APPROVED", gitIn(p.main, "rev-parse", "main").trim());
  p.refused = (why) => {
    const run = p.run("merge", ["1"]);
    assert.notEqual(run.status, 0, `${why}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, ASKS, why);
    assert.notEqual(read(p.file)[0].state, "MERGED", why);
  };
  p.merges = (why) => {
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 0, `${why}: ${run.stdout}${run.stderr}`);
    assert.equal(read(p.file)[0].state, "MERGED", why);
  };
  return p;
}

test("a confirmed Words spec stays free of the design gate", T, (t) => {
  const p = shop(t, {}, (made) => {
    const fs = require("node:fs"), path = require("node:path");
    fs.mkdirSync(path.join(made.main, "web"), { recursive: true });
    fs.writeFileSync(path.join(made.main, "web", "page.html"), "<p>old é</p>\n");
    gitIn(made.main, "add", "-A"); gitIn(made.main, "commit", "-qm", "page é"); gitIn(made.main, "push", "-q", "origin", "main");
    gitIn(made.wt, "merge", "-q", "main");
    made.commit("docs/specs/words.md", '# Words é (#1)\n\nWords: "old é" → "new" (owner confirmed)\n');
  });
  p.merges("words only, no verdict");
});

test("a screen story with only a draft read, or CHANGES last, is refused at the merge; an APPROVED on the screen change merges", T, (t) => {
  const p = shop(t);
  p.refused("no verdict at all");
  p.draft();
  p.refused("a draft read is no result");
  p.verdict("APPROVED");
  p.verdict("CHANGES");
  p.refused("the newest result verdict is CHANGES");
  p.verdict("APPROVED");
  p.merges("approved");
});

test("only the user's own Skip design check lifts the merge gate; an agent's is refused", T, (t) => {
  const p = shop(t);
  p.say("Skip design check #1", { agent_id: "a1", agent_type: "trickster:builder" });
  p.refused("an agent's skip");
  assert.deepEqual(p.facts("design-skipped"), []);
  p.say("Skip design check #1");
  assert.equal(p.facts("design-skipped").length, 1, "the user's skip is kept as a fact");
  p.merges("skipped by the user");
});

// #1228 Part 5 (spec value 7): small screen changes are checked too
test("the tiny route is held like a normal one", T, (t) => {
  const p = shop(t);
  p.refused("normal route");
  routeOf(p, 1, "tiny");
  p.refused("tiny");
});

test("the reviewers are held with no Targets line, no built fact and no branch in the brief", T, (t) => {
  const p = gating(t, { template: tpls });
  const config = require("node:path").join(p.main, "trickster.config.json");
  const fs = require("node:fs");
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), ui: { files: ["**/*.html"], uxReviewer: true } }, null, 2));
  require("../../scripts/story/store").openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 1 ? { ...item, link: { ...item.link, branch: "feature/x" } } : item)) } }));
  p.commit("web/page.html", "<p>é</p>");
  const run = p.start("card-reviewer", { branch: "" });
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.match(run.stderr, ASKS);
});

test("while the user is there an open design question holds the reviewers; in Away it does not", T, (t) => {
  const { makeStep } = require("../../scripts/story/steps");
  const open = (profile) => {
    const p = designScreen(t, { template: tpls });
    if (profile) gitIn(p.main, "config", "--local", "trickster.work", profile); // night is no work.default: the clone chooses it
    if (profile) require("../helpers/switch").seedAway(p.main); // #1491: Away is what lifts the question
    p.verdict("ux-reviewer", "APPROVED");
    require("../../scripts/story/store").openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 1
      ? { ...item, steps: [...(item.steps || []), { ...makeStep(90, "Design, Look: small price column: aligned, because it reads faster", { now: Date.now(), type: "question" }), by: "hook" }] } : item)) } }));
    return p.start("card-reviewer");
  };
  const day = open();
  assert.equal(day.status, 2, day.stdout + day.stderr);
  assert.match(day.stderr, /design/i);
  const night = open("night");
  assert.equal(night.status, 0, night.stderr);
});

test("a drawing's page under docs/specs/ is no screen change: a verdict on its commit is no result verdict", T, (t) => {
  const { isScreenChange } = require("../../scripts/lib/ui-targets");
  const DRAWING = "docs/specs/pictures/x-1.html", files = ["**/*.html"];
  assert.equal(isScreenChange([DRAWING], { ui: { files } }), false);
  let drawn;
  const p = shop(t, { files }, (made) => { drawn = made.commit(DRAWING, "<p>drawn é</p>\n"); });
  p.verdict("APPROVED", drawn);
  p.refused("the verdict is on the drawing's page only");
});

test("a draft read after the build is no check of the built screen, and a later screen change voids an APPROVED", T, (t) => {
  const p = shop(t);
  p.verdict("APPROVED", p.head(), {});
  p.refused("a draft read or Confirm: run on the built commit");
  p.verdict("APPROVED");
  p.fix("web/page.html");
  p.refused("the screen changed after the check");
  p.verdict("APPROVED");
  p.fix("notes é.txt");
  p.merges("checked, then no screen change");
});

test("reviewers: a draft read holds, a check of the built screen passes, a later screen change holds again", T, (t) => {
  const p = designScreen(t, { template: tpls });
  p.fact({ story: "1", kind: "verdict", data: { role: "ux-reviewer", verdict: "APPROVED", sha: p.head() } });
  const draft = p.start("card-reviewer");
  assert.equal(draft.status, 2, draft.stdout + draft.stderr);
  p.verdict("ux-reviewer", "APPROVED");
  const checked = p.start("card-reviewer");
  assert.equal(checked.status, 0, checked.stderr);
  p.commit("web/page.html", "<p>fixed é</p>");
  const changed = p.start("card-reviewer");
  assert.equal(changed.status, 2, changed.stdout + changed.stderr);
});

test("a forced design-skipped fact lifts nothing, and no refusal offers to force one", T, (t) => {
  const p = shop(t);
  const typed = p.run("story", ["fact", "1", "design-skipped", "--by", "you"]);
  assert.notEqual(typed.status, 0);
  assert.doesNotMatch(typed.stderr, /--force|story fact 1/);
  p.run("story", ["fact", "1", "design-skipped", "--by", "you", "--force", "é"]);
  assert.equal(p.facts("design-skipped").length, 1, "the forced fact is on the record");
  p.refused("a forced skip");
  p.say("Skip design check #1");
  p.merges("the user's words in the chat");
});

// #1228 Part 5, journey off: ui.uxReviewer false is the one off switch
test("uxReviewer false holds nothing at the merge; rounds 0 still holds it", T, (t) => {
  shop(t, { uxReviewer: false }).merges("the off switch");
  shop(t, {}, undefined, { work: { profiles: { normal: { uxFindings: { proposals: 3, rounds: 0 } } } } }).refused("rounds 0");
});
