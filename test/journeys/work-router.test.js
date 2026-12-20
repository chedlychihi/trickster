// #300 work router, Part 1 (docs/specs/work-router.md Flow 1-2, Spec values; Test plan "Route" journeys 1-7 and 10,
// and journey 8's `--path light`): `trickster story card save` computes a story's route from its card's Files and
// Build, prints `#<id> route <route>: <reason>` and stores it (`{ path, by, why }`) unless the owner picked one; a
// tiny card needs no tests-written fact and its builder records it; a risky card needs ## First real run. The story CLI
// in a temp project (spaces, non-ASCII letters, helpers/story-mgmt.js); no gh, no codex.
// CLI choices of this test (not fixed by the spec): the triage pick is `story triage <id> accept --main <m> --route <r>`;
// `story show` names the route's word.
// Not here: journey 7's "the round cap still applies" (the round cap is Part 3, after #313 part 3); journeys 8-9's
// update steps are in test/journeys/update.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const Cards = require("../../scripts/story/cards");
const { routeOf } = require("../../scripts/story/route");

const T = { timeout: 120000 };
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const FIRST_RUN = "## First real run\n- a stale-branch test: a branch behind its base\n";
const RISKY_REFUSAL = "A risky card needs ## First real run: a dry run, a stale-branch test or a fresh temp project, before the first run on real state";

/** A complete card: Files as backticked bullets, the Build's text, any extra sections */
const cardOf = (files, build = "- The change", extra = "") => [
  `## Files\n${files.map((file) => `- \`${file}\``).join("\n")}\n`,
  `## Build\n${build}\n`,
  ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`),
  extra,
].join("\n");

/** A project; p.card(name, text) writes a card file; p.as(agent, …) runs the story CLI as a subagent */
function setup(t, config) {
  const p = storyProject(t, config);
  p.card = (name, text) => { const file = path.join(p.dir, `${name}.md`); fs.writeFileSync(file, text); return file; };
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: agent } });
  p.cardJson = (id) => { const file = path.join(p.state, "cards", `${id}.json`); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; };
  p.testsWritten = (id) => p.ok("fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", failing: 2 }));
  return p;
}
const saved = (done) => { assert.equal(done.status, 0, done.stdout + done.stderr); return done.stdout; };

test("journey 1: a docs-only card routes tiny; story show has it; its brief needs no tests-written fact; its builder records it", T, (t) => {
  const p = setup(t);
  p.ok("add", "Docs fix é", "--kind", "fix");
  const out = saved(p.run("card", "save", "1", p.card("docs", cardOf(["docs/guide.md"]))));
  assert.match(out, /[^\n]*\(#1\) route tiny: docs only/);
  assert.deepEqual([p.item(1).route?.path, p.item(1).route?.why], ["tiny", "docs only"]);
  assert.match(p.ok("show", "1"), /\btiny\b/);
  assert.match(saved(p.run("card", "brief", "1")).trim(), /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1$/);
  saved(p.run("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", JSON.stringify({ branch: "fix/docs", commit: "abc1234", failing: 1 })));
  assert.deepEqual(p.facts().filter((fact) => fact.kind === "tests-written").map((fact) => fact.by), ["builder"]);
});

test("journey 2: a card touching a safety gate's file with ## First real run routes risky, naming the path", T, (t) => {
  const p = setup(t);
  p.ok("add", "Ship change ü", "--kind", "chore");
  const out = saved(p.run("card", "save", "1", p.card("risky", cardOf(["scripts/ship/x.js"], "- The change", FIRST_RUN))));
  assert.match(out, /[^\n]*\(#1\) route risky: scripts\/ship\/x\.js/);
  assert.equal(p.item(1).route?.path, "risky");
});

test("journey 3: refused: a risky card without ## First real run; nothing saved", T, (t) => {
  const p = setup(t);
  p.ok("add", "Ship change ü", "--kind", "chore");
  const done = p.run("card", "save", "1", p.card("risky", cardOf(["scripts/ship/x.js"])));
  assert.equal(done.status, 1, done.stdout);
  assert.ok(done.stderr.includes(RISKY_REFUSAL), done.stderr);
  assert.equal(p.cardJson(1), null, "no card saved");
  assert.equal(p.item(1).route, undefined, "no route stored");
});

test("journey 4: the Build's 12 and 20 changed lines route tiny, 21 normal; config.json and CLAUDE.md normal", T, (t) => {
  const p = setup(t);
  const cases = [
    [["src/cart.js"], "- The total in `src/cart.js` (12 changed lines)", "tiny"],
    [["src/cart.js"], "- The total in `src/cart.js` (20 changed lines)", "tiny"],
    [["src/cart.js"], "- The total in `src/cart.js` (21 changed lines)", "normal"],
    [["config.json"], "- The port", "normal"],
    [["CLAUDE.md"], "- The rule", "normal"],
  ];
  cases.forEach(([files, build, want], at) => {
    const id = at + 1;
    p.ok("add", `Chore ${id} é`, "--kind", "chore");
    const out = saved(p.run("card", "save", String(id), p.card(`card-${id}`, cardOf(files, build))));
    assert.match(out, new RegExp(`[^\\n]*\\(#${id}\\) route ${want}\\b`), `${files} ${build}`);
    assert.equal(p.item(id).route?.path, want, `#${id}`);
  });
});

test("journey 5: an owner's triage pick is kept by card save; routing a risky card down needs the owner's decision entry", T, (t) => {
  const p = setup(t);
  p.ok("main", "add", "Area é");
  p.ok("idea", "Docs idea ü");
  const [main, idea] = [p.id("Area é"), p.id("Docs idea ü")];
  p.ok("triage", String(idea), "accept", "--main", String(main), "--route", "normal");
  assert.deepEqual([p.item(idea).route?.path, p.item(idea).route?.by], ["normal", "owner"], "the triage pick stored by owner");
  p.testsWritten(idea);
  assert.match(saved(p.run("card", "save", String(idea), p.card("docs", cardOf(["docs/guide.md"])))), new RegExp(`[^\\n]*\\(#${idea}\\) route normal\\b`));
  assert.deepEqual([p.item(idea).route?.path, p.item(idea).route?.by], ["normal", "owner"], "card save keeps the owner's pick");

  p.ok("add", "Ship change ü", "--kind", "chore");
  const risky = p.id("Ship change ü");
  const card = p.card("risky", cardOf(["scripts/ship/x.js"], "- The change", FIRST_RUN));
  const down = p.run("card", "save", String(risky), card, "--route", "tiny");
  assert.equal(down.status, 1, down.stdout);
  assert.ok(down.stderr.includes(`Ship change ü (#${risky}) is risky (scripts/ship/x.js): record the owner's decision first (trickster story log ${risky} --kind decision)`), down.stderr);
  assert.equal(p.cardJson(risky), null, "nothing saved");
  p.ok("log", String(risky), "--kind", "decision", "--source", "owner 28-11 22:00", "Owner: tiny is fine é");
  saved(p.run("card", "save", String(risky), card, "--route", "tiny"));
  assert.deepEqual([p.item(risky).route?.path, p.item(risky).route?.by], ["tiny", "owner"]);
});

test("journey 6: refused: --route or --path light from an agent (TRICKSTER_AGENT); the route and the card unchanged", T, (t) => {
  const p = setup(t);
  p.ok("add", "Docs chore é", "--kind", "chore");
  const card = p.card("docs", cardOf(["docs/guide.md"]));
  saved(p.run("card", "save", "1", card));
  const before = [JSON.stringify(p.item(1).route), JSON.stringify(p.cardJson(1))];
  for (const flags of [["--route", "normal"], ["--path", "light"]]) {
    const done = p.as("builder", "card", "save", "1", card, ...flags);
    assert.equal(done.status, 1, `${flags.join(" ")}: ${done.stdout}`);
    assert.deepEqual([JSON.stringify(p.item(1).route), JSON.stringify(p.cardJson(1))], before, `${flags.join(" ")}: nothing changed`);
  }
  assert.equal(p.item(1).route?.path, "tiny");
});

test("journey 6b: refused: triage --route from an agent, on a non-accept exit, or an unknown route; the idea stays in the Inbox unrouted", T, (t) => {
  const p = setup(t);
  p.ok("main", "add", "Area é");
  p.ok("idea", "Docs idea ü");
  const [main, idea] = [String(p.id("Area é")), String(p.id("Docs idea ü"))];
  const tries = [
    [p.as("builder", "triage", idea, "accept", "--main", main, "--route", "tiny"), `Docs idea ü (#${idea}): only the main conversation picks a route (--route)`],
    [p.run("triage", idea, "snooze", "--until", "2099-01-01", "--route", "tiny"), "--route tiny|normal|risky goes with accept"],
    [p.run("triage", idea, "accept", "--main", main, "--route", "fast"), "--route tiny|normal|risky goes with accept"],
  ];
  for (const [done, refusal] of tries) {
    assert.equal(done.status, 1, done.stdout);
    assert.ok(done.stderr.includes(refusal), done.stderr);
  }
  assert.deepEqual([p.item(idea).stage, p.item(idea).route], ["inbox", undefined], "nothing changed");
});

test("journey 7: prGate.router false routes every card normal, a risky path's too", T, (t) => {
  const p = setup(t, { prGate: { router: false } });
  p.ok("add", "Docs chore é", "--kind", "chore");
  p.ok("add", "Ship change ü", "--kind", "chore");
  assert.match(saved(p.run("card", "save", "1", p.card("docs", cardOf(["docs/guide.md"])))), /[^\n]*\(#1\) route normal\b/);
  assert.match(saved(p.run("card", "save", "2", p.card("risky", cardOf(["scripts/ship/x.js"])))), /[^\n]*\(#2\) route normal\b/);
  assert.deepEqual([p.item(1).route?.path, p.item(2).route?.path], ["normal", "normal"]);
});

test("journey 8: card save --path light is read as --route tiny, with a note naming --route", T, (t) => {
  const p = setup(t);
  p.ok("add", "Cart chore é", "--kind", "chore");
  const done = p.run("card", "save", "1", p.card("cart", cardOf(["src/cart.js"])), "--path", "light");
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout + done.stderr, /--route/);
  assert.deepEqual([p.item(1).route?.path, p.item(1).route?.by], ["tiny", "owner"]);
  assert.equal(p.cardJson(1).path, undefined, "no light path on the card");
});

test("journey 10: refused: a tiny card --for codex, nothing saved; --for either is saved --for builder", T, (t) => {
  const p = setup(t);
  p.ok("add", "Docs fix é", "--kind", "fix");
  const card = p.card("docs", cardOf(["docs/guide.md"]));
  const codex = p.run("card", "save", "1", card, "--for", "codex");
  assert.equal(codex.status, 1, codex.stdout);
  assert.ok(codex.stderr.includes("Docs fix é (#1) is on the tiny route: its builder writes the test; save it --for builder, or --route normal for Codex"), codex.stderr);
  assert.equal(p.cardJson(1), null, "nothing saved");
  assert.match(saved(p.run("card", "save", "1", card, "--for", "either")), /\(for builder\)/);
  assert.equal(p.cardJson(1).for, "builder");
});

// #393: notes never hide a leading Files path; review allowances stay narrower than the safety gates.
const withFiles = (bullets) => cardOf([]).replace("## Files\n", `## Files\n${bullets}\n`);
test("#393: card review accepts Files paths with trailing notes and still names a real outside file", T, (t) => {
  const p = setup(t), stat = path.join(p.dir, "diff-stat.txt");
  for (const bullets of ["- `scripts/x.js` (new, if needed)\n- test/x.test.js: coverage",
    "- scripts/x.js (new, if needed)\n* `test/x.test.js`: coverage"]) {
    const card = p.card("notes", withFiles(bullets));
    fs.writeFileSync(stat, " scripts/x.js | 2 +\n test/x.test.js | 1 +\n");
    assert.match(saved(p.run("card", "review", card, stat)), /nothing outside the card/);
    fs.appendFileSync(stat, " scripts/outside.js | 1 +\n");
    const outside = p.run("card", "review", card, stat);
    assert.equal(outside.status, 1, outside.stdout + outside.stderr);
    assert.equal(outside.stdout.trim(), "Outside the card's files: scripts/outside.js");
  }
});

for (const bullet of ["`scripts/ship/x.js` (new, if needed)", "scripts/ship/x.js (new, if needed)",
  "`scripts/ship/x.js (new)`", "`node scripts/ship/x.js`", "`src/a.js scripts/ship/x.js`", "`scripts/ship/x.js src/a.js`"]) {
  test(`#393: risky route, Failure modes and Don't touch keep reading ${bullet}`, () => {
    const card = withFiles(`- ${bullet}`);
    assert.equal(routeOf(card).path, "risky");
    assert.ok(Cards.check(card, { runtime: { protected: ["scripts/ship/"] } }).missing.includes("Failure modes"));
    const barred = card.replace("## Don't touch\n", `## Don't touch\n- ${bullet}\n`);
    assert.deepEqual(Cards.review(barred, "scripts/ship/x.js").forbidden, ["scripts/ship/x.js"]);
  });
}

test("#393: search commands and bare Done paths never widen review", () => {
  const card = withFiles("- `src/x.js` (changed)\nSearch: `rg scripts/search.js`\n- Search: `node scripts/command.js`")
    + "\n## Done\n- scripts/ stays green\n";
  const result = Cards.review(card, "src/x.js\nscripts/evil.js\nscripts/search.js\nscripts/command.js");
  assert.deepEqual(result.outside, ["scripts/evil.js", "scripts/search.js", "scripts/command.js"]);
});

test("#393: Build and Tests prose is never unmet; a bare file needs a slash and an extension", () => {
  const prose = "- Node.js 22 only\n- read/write stays";
  const card = cardOf(["src/x.js"], prose, `## Tests\n${prose}\n`);
  assert.deepEqual(Cards.review(card, "src/x.js"), { ok: true, unmet: [], outside: [], forbidden: [] });
  for (const section of ["Build", "Tests"]) {
    const bullet = "src/missing.js needs coverage";
    assert.deepEqual(Cards.review(`${card}\n## ${section}\n- ${bullet}\n`, "src/x.js").unmet, [bullet]);
  }
});
