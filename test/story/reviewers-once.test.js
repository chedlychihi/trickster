// #966 (docs/features/reviews-and-building.md, Test plan "Journey reviewers-once"): on a screen change a card, lens card, security or
// isolation reviewer does not start until the story has its picture check (a ux-reviewer verdict after the `built` fact: APPROVED,
// or CHANGES followed by a newer `built`); later heads never ask again. Through the hook's input, in story #1 on feature/x.
// Choices of these tests (the spec leaves them open):
//   - the picture check is the ux-reviewer's verdict fact (role ux-reviewer) recorded after the last `built` fact; the draft read's
//     APPROVED is recorded before the build, so it never counts;
//   - the refusal is exit 2 and its text names the picture check and the ux-reviewer (the next step);
//   - the screen file is web/page.html (`ui.files` **/*.html); the spec is docs/specs/screen.md on the branch, `Targets:` over one picture;
//   - `rounds: 0` and the tiny route are held too (#1228); the unreadable diff is a base branch that does not exist.
//   - #1181: the screen files decide, so a spec without Targets and a story without a spec are held too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn, templateSet } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { routeOf: saveRoute } = require("../helpers/review-hook");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const ASKS = /picture check[\s\S]*ux-reviewer|ux-reviewer[\s\S]*picture check/i;
const GATED = [["card-reviewer", {}], ["card-reviewer (lens)", { lens: "performance" }], ["security-reviewer", {}]];
const start = (p, [name, options]) => p.start(name.split(" ")[0], options);

/**
 * Story #1 built on feature/x. `file`: the changed file; `ui`, `work`, `base`: config rows (uncommitted, as test/story/story-screens.test.js does);
 * `targets`: false writes a spec without a Targets line, "none" no spec; `draft`: a ux-reviewer APPROVED before the build (the draft read);
 * `built: false`: the spec only, no code, no build (the spec pass); `route`: the card's route.
 */
function screen(t, { file = "web/page.html", ui = { files: ["**/*.html"], uxReviewer: true }, work, base, targets = true, draft = false, built = true, route } = {}) {
  const p = gating(t, { template: tpls });
  const config = path.join(p.main, "trickster.config.json");
  const was = JSON.parse(fs.readFileSync(config, "utf8"));
  fs.writeFileSync(config, JSON.stringify({ ...was, ...(ui ? { ui } : {}), ...(work ? { work } : {}), ...(base ? { branches: { ...was.branches, base } } : {}) }, null, 2));
  if (draft) p.verdict("ux-reviewer", "APPROVED");
  if (targets !== "none") {
    const picture = path.join(p.wt, "docs", "specs", "pictures", "a-1.png");
    fs.mkdirSync(path.dirname(picture), { recursive: true });
    fs.writeFileSync(picture, "PNG é");
    const sha = gitIn(p.wt, "hash-object", picture).trim().slice(0, 7);
    p.commit("docs/specs/screen.md", `# A screen change é (#1)\n\n${targets ? `Targets: docs/specs/pictures/a-1.png@${sha} (owner confirmed)\n` : "No pictures.\n"}`);
  }
  if (!built) return p;
  p.commit(file, "<p>é</p>");
  if (route) saveRoute(p, 1, route);
  const png = path.join(p.dir, "after é.png"); // the After picture a screen build hands back with (#892)
  fs.writeFileSync(png, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]));
  assert.equal(p.story(["picture", "1", png, "--label", "After: Board 1440"]).status, 0);
  assert.equal(p.build().status, 0);
  assert.equal(p.factsOf("built").length, 1, JSON.stringify(p.item().log));
  return p;
}
const refused = (run) => { assert.equal(run.status, 2, run.stdout + run.stderr); assert.match(run.stderr, ASKS); };

for (const gated of GATED) {
  test(`${gated[0]}: its start is refused on a built screen story with no picture check, naming the next step`, { timeout: 180000 }, (t) => {
    const p = screen(t);
    refused(start(p, gated));
  });
}

test("the picture check's APPROVED at the built head lets card, lens card and security start", { timeout: 180000 }, (t) => {
  const p = screen(t);
  p.verdict("ux-reviewer", "APPROVED");
  for (const gated of GATED) assert.equal(start(p, gated).status, 0, gated[0]);
});

test("a picture check CHANGES keeps them out until a newer built fact: a fix commit alone does not lift it", { timeout: 180000 }, (t) => {
  const p = screen(t);
  p.changes(["web/page.html:1 the head sits wrong"], "ux-reviewer");
  refused(p.start("card-reviewer"));
  p.fix();
  refused(p.start("card-reviewer"));
  assert.equal(p.build().status, 0);
  assert.equal(p.factsOf("built").length, 2);
  for (const gated of GATED) assert.equal(start(p, gated).status, 0, gated[0]);
});

test("a later head never asks again: after the picture check APPROVED a fix commit and a card CHANGES round start the next reviewer", { timeout: 180000 }, (t) => {
  const p = screen(t);
  p.verdict("ux-reviewer", "APPROVED");
  p.changes(["src/a.js:1 a problem"]);
  p.fix();
  assert.equal(p.build().status, 0); // every fix round writes a new built fact: the later head still never asks again
  assert.equal(p.factsOf("built").length, 2);
  for (const gated of GATED) assert.equal(start(p, gated).status, 0, gated[0]);
});

test("a builder that stopped with no built fact leaves the hold on: the draft read's APPROVED never lifts it", { timeout: 180000 }, (t) => {
  const p = screen(t, { draft: true, built: false });
  p.commit("web/page.html", "<p>é</p>");
  assert.equal(p.build({ fact: false }).status, 0);
  assert.equal(p.factsOf("built").length, 0);
  refused(p.start("card-reviewer"));
});

test("another story's picture check never lifts this story's hold (two stories, one clone)", { timeout: 180000 }, (t) => {
  const p = screen(t);
  p.fact({ story: "2", kind: "built", data: { branch: "feature/y" } });
  p.fact({ story: "2", kind: "verdict", data: { role: "ux-reviewer", verdict: "APPROVED", sha: p.head() } });
  refused(p.start("card-reviewer"));
  p.verdict("ux-reviewer", "APPROVED");
  assert.equal(p.start("card-reviewer").status, 0);
});

test("a reviewer whose start was lost gets the same hold: no agent-resumed fact until the picture check has its verdict", { timeout: 180000 }, (t) => {
  const p = screen(t);
  p.env.CLAUDE_CONFIG_DIR = path.join(p.dir, "claude é");
  const main = path.join(p.env.CLAUDE_CONFIG_DIR, "projects", "a folder é", "session-1.jsonl");
  // a held lost start leaves the agent listed with no story, so the second run is another agent (the same brief)
  const use = (id) => {
    const own = path.join(main.slice(0, -6), "subagents", `agent-${id}.jsonl`);
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, `${JSON.stringify({ isSidechain: true, type: "user", message: { role: "user", content: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } })}\n`);
    return p.hook({ hook_event_name: "PostToolUse", session_id: "session-1", agent_id: id, agent_type: "trickster:card-reviewer", transcript_path: main, tool_name: "Bash", tool_input: { command: "git log é" } });
  };
  assert.equal(use("lost-1").status, 0);
  assert.equal(p.factsOf("agent-resumed").length, 0, "held: the lost start is refused like a live one");
  p.verdict("ux-reviewer", "APPROVED");
  assert.equal(use("lost-2").status, 0);
  assert.equal(p.factsOf("agent-resumed").length, 1);
});

test("the draft read's APPROVED (before the build) does not count as the picture check", { timeout: 180000 }, (t) => {
  const p = screen(t, { draft: true });
  assert.equal(p.factsOf("verdict").length, 1, "the draft read is on record");
  refused(p.start("card-reviewer"));
});

test("a picture check CHANGES does not count toward the fix-round cap: three heads of them ask no question", { timeout: 180000 }, (t) => {
  const p = screen(t);
  for (const at of [1, 2, 3]) { p.changes([`web/page.html:${at} problem ${at}`], "ux-reviewer"); p.fix(); }
  assert.equal(p.questions().length, 0, JSON.stringify(p.item().steps));
});

const OFF = {
  "the diff is no screen change": { file: "notes/page.txt" },
  "the project has no ui rows": { ui: null },
  "ui.uxReviewer is off": { ui: { files: ["**/*.html"], uxReviewer: false } },
  "the diff cannot be read (the base branch is gone)": { base: "no-such-base" },
};
for (const [why, options] of Object.entries(OFF)) {
  test(`no hold when ${why}: the card-reviewer starts as today`, { timeout: 180000 }, (t) => {
    const p = screen(t, options);
    assert.equal(p.start("card-reviewer").status, 0);
  });
}

for (const [why, options] of [["uxFindings.rounds is 0 (#1228 Part 5)", { work: { default: "light", profiles: { light: { builders: 1, uxFindings: { proposals: 3, rounds: 0 } } } } }], ["the route is tiny (#1228 Part 5)", { route: "tiny" }]]) {
  test(`a screen change is held also when ${why}`, { timeout: 180000 }, (t) => {
    refused(screen(t, options).start("card-reviewer"));
  });
}

for (const [why, targets] of [["the spec has no Targets line", false], ["the story has no spec to read", "none"]]) {
  test(`a screen change is held also when ${why} (#1181)`, { timeout: 180000 }, (t) => {
    refused(screen(t, { targets }).start("card-reviewer"));
  });
}

test("the spec pass is not held: security-reviewer starts on a spec-only branch with no build", { timeout: 180000 }, (t) => {
  const p = screen(t, { built: false });
  assert.equal(p.start("security-reviewer").status, 0);
});

test("the picture check itself, the builder and a fix start are never held", { timeout: 180000 }, (t) => {
  const p = screen(t);
  for (const role of ["ux-reviewer", "builder"]) assert.equal(p.start(role).status, 0, role);
});

test("a story whose files touch no safety gate takes the normal route; one that touches a gate takes the risky route (#871)", { timeout: 180000 }, () => {
  const { routeOf, riskyHit } = require(path.join(ROOT, "scripts", "story", "route.js"));
  const card = (files) => require("../helpers/card").cardFor(files);
  assert.equal(routeOf(card(["web/page.html", "src/cart.js"]), {}, null).path, "normal");
  assert.equal(riskyHit(["web/page.html", "src/cart.js"], {}, null), null);
  assert.equal(routeOf(card(["web/page.html", "scripts/hooks/review-gate.js"]), {}, null).path, "risky");
});
