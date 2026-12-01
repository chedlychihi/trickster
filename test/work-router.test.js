// #300 work router, Part 1: the route rule (docs/specs/work-router.md, Spec values "Route rule", "Defaults", "Reason
// text"; Test plan "Rules"): first match wins on the card's ## Files and ## Build: risky (LIGHT_EXCLUDED,
// runtime.protected, prGate.router.riskyPaths, core entries never removed), tiny (every Files path in tinyPaths, or the
// Build at most tinyMaxLines changed lines; no CLAUDE.md or AGENTS.md), normal (the rest, and empty Files).
// API choice of this test (not fixed by the spec): `routeOf(text, config[, root])` in scripts/story/route.js returns
// `{ path, why }` for a card's text and a config with its defaults.
// rounds() and the Away skip (#84 Part 0, built by docs/specs/orchestrator-guardrails.md): the last tests of this file.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const configOf = (extra = {}) => lib("lib", "config.js").withDefaults({ version: 1, trickster: PIN, ...extra });
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];

/** A complete card: Files as backticked bullets, the Build's text as given */
const cardOf = (files, build = "- The change") => [
  `## Files\n${files.map((file) => `- \`${file}\``).join("\n")}\n`,
  `## Build\n${build}\n`,
  ...SECTIONS.map((name) => `## ${name}\n- text for ${name}\n`),
].join("\n");
const route = (files, build, config = configOf()) => lib("story", "route.js").routeOf(cardOf(files, build), config);

test("route rule: risky wins over tiny, naming the first risky path", () => {
  assert.deepEqual(route(["docs/guide.md", "scripts/hooks/x.js"], "- 3 changed lines"), { path: "risky", why: "risky: scripts/hooks/x.js" });
});

test("route rule: a Files folder or glob that contains a guarded path routes risky, naming the Files path", () => {
  for (const folder of ["scripts/", "scripts/**", "scripts\\ship", "hooks/"]) {
    assert.deepEqual(route([folder], "- 5 changed lines"), { path: "risky", why: `risky: ${folder.replace(/\\/g, "/")}` }, folder);
  }
  assert.deepEqual(route(["scripts/story/"], "- 5 changed lines"), { path: "tiny", why: "tiny: 5 lines" }, "a folder holding no guarded path");
});

test("route rule: backslashes and letter case in Files paths match as forward-slash, any case", () => {
  assert.equal(route(["scripts\\ship\\x.js"]).path, "risky");
  assert.equal(route(["SCRIPTS/Ship/x.js"]).path, "risky");
  assert.deepEqual(route(["docs\\guide.md"]), { path: "tiny", why: "tiny: docs only" });
  assert.equal(route(["Docs/Guide.MD"]).path, "tiny");
});

test("route rule: the default risky paths and runtime.protected route risky", () => {
  for (const file of [".github/workflows/ci.yml", ".githooks/pre-push", "src/git/hooks/pre.js", "src/install/run.js", "lib/userAuth.js", "src/secrets.js", "src/permissions.js"]) {
    assert.equal(route([file]).path, "risky", file);
  }
  assert.equal(route(["src/core/store.js"], "- 2 changed lines", configOf({ runtime: { protected: ["src/core/"] } })).path, "risky");
});

test("route rule: a project's riskyPaths add to the core ones, never replace them", () => {
  const config = configOf({ prGate: { router: { riskyPaths: ["src/pay/**"] } } });
  assert.equal(route(["src/pay/charge.js"], "- 2 changed lines", config).path, "risky");
  assert.equal(route([".github/workflows/ci.yml"], "- 2 changed lines", config).path, "risky");
});

test("route rule: the Build's changed lines, summed, are tiny up to tinyMaxLines (<=) and normal past it", () => {
  assert.deepEqual(route(["src/cart.js"], "- The total (12 changed lines)"), { path: "tiny", why: "tiny: 12 lines" });
  assert.equal(route(["src/cart.js"], "- The total (20 changed lines)").path, "tiny");
  assert.deepEqual(route(["src/cart.js"], "- The total (21 changed lines)"), { path: "normal", why: "normal" });
  assert.equal(route(["src/cart.js"], "- The total (10 lines)\n- The badge (11 lines)").path, "normal");
  assert.equal(route(["src/cart.js"]).path, "normal", "no line count in Build");
});

test("route rule: tiny paths are docs/** and root *.md only; CLAUDE.md and AGENTS.md are never tiny; empty Files are normal", () => {
  assert.equal(route(["README.md"]).path, "tiny");
  assert.equal(route(["src/README.md"]).path, "normal", "a nested .md is not a root *.md");
  assert.equal(route(["config.json"]).path, "normal");
  assert.equal(route(["CLAUDE.md"]).path, "normal");
  assert.equal(route(["docs/AGENTS.md"]).path, "normal");
  assert.equal(route([], "- 5 changed lines").path, "normal");
});

test("route rule: prGate.router false routes every card normal; tinyMaxLines 0 and tinyPaths [] leave nothing tiny, risky kept", () => {
  const off = configOf({ prGate: { router: false } });
  assert.equal(route(["docs/guide.md"], "- 1 changed line", off).path, "normal");
  assert.equal(route(["scripts/ship/x.js"], "- 1 changed line", off).path, "normal");
  const none = configOf({ prGate: { router: { tinyMaxLines: 0, tinyPaths: [] } } });
  assert.equal(route(["docs/guide.md"], "- 1 changed line", none).path, "normal");
  assert.equal(route(["scripts/ship/x.js"], "- 1 changed line", none).path, "risky");
});

// ---------- #84 Part 0 (docs/specs/orchestrator-guardrails-parts.md): rounds(), the Away skip, the lens texts
// API choice of these tests (not fixed by the spec): `rounds(facts, steps)` takes one story's facts and steps and returns
// { rounds: [{ sha, verdict }] (the rounds since the reset, in order), changes: <the CHANGES rounds among them> }.
const fs = require("node:fs");
const T0 = Date.parse("2026-12-01T10:00:00Z");
const at = (minutes) => new Date(T0 + minutes * 60000).toISOString();
const verdict = (sha, said, minutes, role = "card-reviewer") => ({ ts: at(minutes), story: "a-1", kind: "verdict", by: "hook", data: { role, verdict: said, sha } });
const cap = (done, minutes, text = "Round cap: #1 still CHANGES after 2 fix rounds. Open findings: x.js:1 y") => ({ id: 3, type: "question", text, done, answer: done ? "more" : null, ...(done ? { doneAt: at(minutes) } : {}) });
const rounds = (facts, steps = []) => lib("story", "route.js").rounds(facts, steps);

test("rounds: verdicts group by sha in order; any CHANGES makes it CHANGES, all BLOCKED is BLOCKED, else APPROVED", () => {
  const facts = [verdict("a".repeat(40), "CHANGES", 1), verdict("a".repeat(40), "APPROVED", 2, "security-reviewer"),
    verdict("b".repeat(40), "BLOCKED", 3), verdict("b".repeat(40), "BLOCKED", 4, "security-reviewer"),
    verdict("c".repeat(40), "APPROVED", 5), verdict("c".repeat(40), "BLOCKED", 6, "security-reviewer"), verdict("unknown", "CHANGES", 7)];
  assert.deepEqual(rounds(facts), { rounds: [{ sha: "a".repeat(40), verdict: "CHANGES" }, { sha: "b".repeat(40), verdict: "BLOCKED" },
    { sha: "c".repeat(40), verdict: "APPROVED" }, { sha: "unknown", verdict: "CHANGES" }], changes: 2 });
});

test("rounds: a BLOCKED round is neither counted nor a reset: BLOCKED, CHANGES, BLOCKED, CHANGES counts two", () => {
  const facts = ["BLOCKED", "CHANGES", "BLOCKED", "CHANGES"].map((said, at) => verdict(String(at).repeat(40), said, at + 1));
  assert.equal(rounds(facts).changes, 2);
});

test("rounds: counting starts after the story's latest merged fact", () => {
  const facts = [verdict("1".repeat(40), "CHANGES", 1), verdict("2".repeat(40), "CHANGES", 2), { ts: at(3), story: "a-1", kind: "merged", by: "tool", data: { pr: 5 } }, verdict("3".repeat(40), "CHANGES", 4)];
  assert.deepEqual(rounds(facts).rounds.map((one) => one.sha), ["3".repeat(40)]);
  assert.equal(rounds(facts).changes, 1);
});

test("rounds: counting starts after an answered round-cap question; the later of it and a merged fact wins", () => {
  const facts = [verdict("1".repeat(40), "CHANGES", 1), verdict("2".repeat(40), "CHANGES", 2), verdict("3".repeat(40), "CHANGES", 3), verdict("4".repeat(40), "CHANGES", 6)];
  assert.equal(rounds(facts, [cap(true, 4)]).changes, 1, "after the answer at minute 4");
  const merged = { ts: at(5), story: "a-1", kind: "merged", by: "tool", data: { pr: 5 } };
  assert.equal(rounds([...facts, merged, verdict("5".repeat(40), "CHANGES", 7)], [cap(true, 4)]).changes, 2, "the merged fact at minute 5 is later than the answer");
});

test("rounds: an open round-cap question, an answered question of another kind, other facts and a card save reset nothing", () => {
  const facts = [verdict("1".repeat(40), "CHANGES", 1), { ts: at(2), story: "a-1", kind: "triaged", by: "you", data: { exit: "accept" } }, verdict("2".repeat(40), "CHANGES", 3)];
  assert.equal(rounds(facts, [cap(false, 0), cap(true, 5, "Which tax rule applies?")]).changes, 2);
});

test("awayPlan skips a story with an open round-cap question and plans the next story", () => {
  const ask = { id: 1, type: "question", text: "Round cap: #1 still CHANGES after 2 fix rounds. Open findings: x.js:1 y", done: false, answer: null };
  const story = (id, steps = []) => ({ id, title: `Story ${id}`, stage: "checks", kind: "fix", steps, log: [], needs: null });
  const plan = lib("story", "needs-you.js").awayPlan({ stories: [story(1, [ask]), story(2)], config: configOf() });
  assert.deepEqual(plan.ids, [2]);
});

test("lens rules: windows-process and performance exist, hold their checklists and name no project path; orchestrate starts both lens briefs", () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
  const windows = read("rules", "lens-windows-process.md");
  for (const word of [/realpath/, /argument array/i, /exitCode/, /non-ASCII/, /retr/i]) assert.match(windows, word);
  const speed = read("rules", "lens-performance.md");
  for (const word of [/compression/i, /caching/i, /pagination/i, /timeouts?/i]) assert.match(speed, word);
  const skill = ["SKILL.md", "notice.md"].map((name) => read("skills", "orchestrate", name)).join("\n");
  for (const lens of ["windows-process", "performance"]) assert.ok(skill.includes(`Lens: ${lens}`), `orchestrate names the brief line Lens: ${lens}`);
});
