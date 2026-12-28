// #300 work router, Part 1: the route rule (docs/features/reviews-and-building.md, Spec values "Route rule", "Defaults", "Reason
// text"; Test plan "Rules"): first match wins on the card's ## Files and ## Build: risky (LIGHT_EXCLUDED,
// runtime.protected, prGate.router.riskyPaths, core entries never removed), tiny (every Files path in tinyPaths, or the
// Build at most tinyMaxLines changed lines; no CLAUDE.md or AGENTS.md), normal (the rest, and empty Files).
// API choice of this test (not fixed by the spec): `routeOf(text, config[, root])` in scripts/story/route.js returns
// `{ path, why }` for a card's text and a config with its defaults.
// rounds() and the Away skip (#84 Part 0, built by docs/specs/orchestrator-guardrails.md): the last tests of this file.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const configOf = (extra = {}) => lib("lib", "config.js").withDefaults({ version: 1, trickster: PIN, ...extra });
const { cardText } = require("../helpers/card");

/** A complete card: a step per file, the changes' text on the first */
const cardOf = (files, change = "The change") => cardText({ risk: [],
  steps: files.map((file, at) => [at ? "The rest" : change.replace(/\n/g, " "), `\`${file}\``, "`test/cart.test.js`"]) });
const route = (files, build, config = configOf()) => lib("story", "route.js").routeOf(cardOf(files, build), config);

test("route rule: risky wins over tiny, naming the first risky path", () => {
  assert.deepEqual(route(["docs/guide.md", "scripts/hooks/x.js"], "- 3 changed lines"), { path: "risky", why: "risky: scripts/hooks/x.js" });
});

test("route rule: a Files folder or glob that contains a guarded path routes risky, naming the Files path", () => {
  for (const folder of ["scripts/", "scripts/**", "scripts\\ship", "hooks/"]) {
    assert.deepEqual(route([folder], "- 5 changed lines"), { path: "risky", why: `risky: ${folder.replace(/\\/g, "/")}` }, folder);
  }
  assert.deepEqual(route(["scripts/dashboard/"], "- 5 changed lines"), { path: "tiny", why: "tiny: 5 lines" }, "a folder holding no guarded path (scripts/story/ holds route.js since #677 P8)");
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
// A legitimate reset: the question step the hook wrote (by hook), answered by the owner with one of the four words through
// `story answer` (doneBy owner), with its decision entry (source owner) at the step's doneAt; `rounds(facts, steps, log)`.
const cap = (done, minutes, extra = {}) => ({ id: 3, type: "question", by: "hook", text: "Round cap: #1 still CHANGES after 2 fix rounds. Open findings: x.js:1 y", done, answer: done ? "more" : null, ...(done ? { doneBy: "owner", doneAt: at(minutes) } : {}), ...extra });
const ruled = (minutes) => ({ at: at(minutes), by: "you", type: "decision", kind: "decision", source: "owner", text: "Round cap: · You: more" });
const merged = (minutes, extra = {}) => ({ ts: at(minutes), story: "a-1", kind: "merged", by: "tool", via: "tool", data: { pr: 5 }, ...extra });
const rounds = (facts, steps = [], log = []) => lib("story", "route.js").rounds(facts, steps, log);
const sha = (one) => String(one).repeat(40);

test("rounds: verdicts group by sha in order; any CHANGES makes it CHANGES, all BLOCKED is BLOCKED, else APPROVED", () => {
  const facts = [verdict(sha("a"), "CHANGES", 1), verdict(sha("a"), "APPROVED", 2, "security-reviewer"),
    verdict(sha("b"), "BLOCKED", 3), verdict(sha("b"), "BLOCKED", 4, "security-reviewer"),
    verdict(sha("c"), "APPROVED", 5), verdict(sha("c"), "BLOCKED", 6, "security-reviewer"), verdict("unknown", "CHANGES", 7)];
  assert.deepEqual(rounds(facts), { rounds: [{ sha: sha("a"), verdict: "CHANGES" }, { sha: sha("b"), verdict: "BLOCKED" },
    { sha: sha("c"), verdict: "APPROVED" }, { sha: "unknown", verdict: "CHANGES" }], changes: 2 });
});

test("rounds: a BLOCKED round is neither counted nor a reset: BLOCKED, CHANGES, BLOCKED, CHANGES counts two", () => {
  const facts = ["BLOCKED", "CHANGES", "BLOCKED", "CHANGES"].map((said, at) => verdict(String(at).repeat(40), said, at + 1));
  assert.equal(rounds(facts).changes, 2);
});

test("rounds: counting starts after the story's latest merged fact written by a tool", () => {
  const facts = [verdict(sha(1), "CHANGES", 1), verdict(sha(2), "CHANGES", 2), merged(3), verdict(sha(3), "CHANGES", 4)];
  assert.deepEqual(rounds(facts).rounds.map((one) => one.sha), [sha(3)]);
  assert.equal(rounds(facts).changes, 1);
});

test("rounds: a forced merged fact (the main conversation's repair path) resets nothing", () => {
  const facts = [verdict(sha(1), "CHANGES", 1), verdict(sha(2), "CHANGES", 2), merged(3, { via: "forced", by: "claude" }), verdict(sha(3), "CHANGES", 4)];
  assert.equal(rounds(facts).changes, 3);
});

test("rounds: counting starts after a question answered by the owner; the later of it and a merged fact wins", () => {
  const facts = [verdict(sha(1), "CHANGES", 1), verdict(sha(2), "CHANGES", 2), verdict(sha(3), "CHANGES", 3), verdict(sha(4), "CHANGES", 6)];
  assert.equal(rounds(facts, [cap(true, 4)], [ruled(4)]).changes, 1, "after the answer at minute 4");
  assert.equal(rounds([...facts, merged(5), verdict(sha(5), "CHANGES", 7)], [cap(true, 4)], [ruled(4)]).changes, 2, "the merged fact at minute 5 is later than the answer");
});

test("rounds: each of the four answers, with or without a reason, resets", () => {
  const facts = [verdict(sha(1), "CHANGES", 1), verdict(sha(2), "CHANGES", 6)];
  for (const answer of ["more", "accept", "split", "drop: not worth it"]) assert.equal(rounds(facts, [cap(true, 4, { answer })], [ruled(4)]).changes, 1, answer);
});

test("rounds: a verdict at the very instant of the answer is counted (a fix round is never lost)", () => {
  assert.equal(rounds([verdict(sha(1), "CHANGES", 1), verdict(sha(2), "CHANGES", 4)], [cap(true, 4)], [ruled(4)]).changes, 1);
});

test("rounds: an answer that is no ruling resets nothing: not by the owner, no decision entry, not one of the four words, not the hook's step", () => {
  const facts = [verdict(sha(1), "CHANGES", 1), verdict(sha(2), "CHANGES", 2), verdict(sha(3), "CHANGES", 6)];
  const cases = { "ticked by someone else": [[cap(true, 4, { doneBy: "claude" })], [ruled(4)]], "no decision entry": [[cap(true, 4)], []],
    "a decision entry not by the owner": [[cap(true, 4)], [{ ...ruled(4), source: "agent" }]], "free text": [[cap(true, 4, { answer: "maybe" })], [ruled(4)]],
    "a step the hook did not write": [[cap(true, 4, { by: "claude" })], [ruled(4)]], "a decision entry at another time": [[cap(true, 4)], [ruled(5)]] };
  for (const [name, [steps, log]] of Object.entries(cases)) assert.equal(rounds(facts, steps, log).changes, 3, name);
});

test("rounds: an open round-cap question, an answered question of another kind and other facts reset nothing", () => {
  const facts = [verdict(sha(1), "CHANGES", 1), { ts: at(2), story: "a-1", kind: "triaged", by: "you", data: { exit: "accept" } }, verdict(sha(2), "CHANGES", 3)];
  assert.equal(rounds(facts, [cap(false, 0), cap(true, 5, { text: "Which tax rule applies?" })], [ruled(5)]).changes, 2);
});

test("awayPlan skips a story with an open round-cap question and plans the next story", () => {
  const ask = { id: 1, type: "question", text: "Round cap: #1 still CHANGES after 2 fix rounds. Open findings: x.js:1 y", done: false, answer: null };
  const story = (id, steps = []) => ({ id, title: `Story ${id}`, stage: "checks", kind: "fix", steps, log: [], needs: null });
  const plan = lib("story", "needs-you.js").awayPlan({ stories: [story(1, [ask]), story(2)], config: configOf() });
  assert.deepEqual(plan.ids, [2]);
});

test("lens rules: windows-process and performance exist, hold their checklists and name no project path; orchestrate starts both lens briefs once per night or batch", () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
  const windows = read("rules", "lens-windows-process.md");
  for (const word of [/realpath/, /argument array/i, /exitCode/, /non-ASCII/, /retr/i]) assert.match(windows, word);
  const speed = read("rules", "lens-performance.md");
  for (const word of [/compression/i, /caching/i, /pagination/i, /timeouts?/i]) assert.match(speed, word);
  const [batch, modes, notice] = ["batch.md", "modes.md", "notice.md"].map((name) => read("skills", "orchestrate", name).replace(/\s+/g, " "));
  const end = batch.split("## Line reached")[1];
  for (const lens of ["windows-process", "performance"]) assert.ok(end.includes(`Lens: ${lens}`), `the line-reached steps name the brief line Lens: ${lens}`);
  assert.match(end, /`trickster:module-reviewer`, one after the other/); // a card-reviewer that names no story is refused at its start
  assert.match(end, /`lens-<name>-module-reviewer\.md`[^.]*`Reviewed to: <head sha>`/); // the run's record
  assert.match(end, /no file: the batch's first merge/);
  assert.match(modes, /lens pair \(`batch\.md`, "Line reached"\); an Away block ends with the lens pair too\. A night run or an Away block ends with one recap/);
  assert.match(notice, /once per night or batch, not per story \(`batch\.md`/);
  assert.match(read("agents", "module-reviewer.md"), /brief line `Lens: <name>`[^.]*rule `lens-<name>`/);
  assert.match(read("agents", "module-reviewer.md"), /brief line `Lens: <name>`[^\n]*`lens-<name>-module-reviewer\.md`[^\n]*each finding becomes a story/);
});

// #438 Fix 6 (spec workflow-simplify-part2): the files whose change starts a process or guards a commit or a
// lane approval route risky; the story CLI's own scripts stay normal.
test("route rule (#438 Fix 6): scripts/git-guard.js, scripts/lib/process-start.js and scripts/lanes/approval*.js route risky", () => {
  for (const file of ["scripts/git-guard.js", "scripts/lib/process-start.js", "scripts/lanes/approval.js", "scripts/lanes/approval-cache.js"]) {
    assert.deepEqual(route([file], "- 3 changed lines"), { path: "risky", why: `risky: ${file}` }, file);
  }
});

test("route rule (#438 Fix 6): scripts/story/** is normal", () => {
  assert.equal(route(["scripts/story/sweep.js", "scripts/story/inbox.js"], "- a 200 line change").path, "normal");
});

// #677 part 1a: riskyHit(files, config, root) in scripts/story/route.js is the
// one risky list routeOf builds; it returns a truthy value when a changed file is on it. Interface chosen by these tests.
const hit = (files, config = configOf(), root) => {
  const { riskyHit } = lib("story", "route.js");
  assert.equal(typeof riskyHit, "function", "scripts/story/route.js exports riskyHit");
  return riskyHit(files, config, root);
};
const GATE_PATHS = ["scripts/lanes/check.js", "scripts/lanes/cache.js", "scripts/lanes/plan.js", "scripts/lanes/import-map.js",
  "scripts/lib/profile.js", "scripts/lib/config-profiles.js", "scripts/lib/config-ci.js", "scripts/lib/config-router.js", "scripts/lib/migrations.js",
  "scripts/story/route.js", "scripts/story/cards.js", "scripts/profile/cli.js"];

for (const file of GATE_PATHS) test(`risky list (P8): ${file} routes risky and riskyHit agrees`, () => {
  assert.equal(route([file], "- 3 changed lines").path, "risky", "routeOf");
  assert.ok(hit([file]), "riskyHit");
});

test("risky list: routeOf and riskyHit agree on every source of the list and on a plain path", () => {
  const config = configOf({ runtime: { protected: ["vault/**"] }, prGate: { router: { riskyPaths: ["src/pay/**"] } } });
  // #1265 value 7: a card naming the settings file is not risky by that name; the merge judges the real change
  assert.notEqual(route(["trickster.config.json"], "- 3 changed lines", config).path, "risky");
  assert.ok(hit(["trickster.config.json"], config));
  for (const file of ["scripts/ship/x.js", "scripts/hooks/y.js", "vault/key.txt", "src/pay/a.js", "scripts/git-guard.js", ".github/workflows/ci.yml"]) {
    assert.equal(route([file], "- 3 changed lines", config).path, "risky", `routeOf ${file}`);
    assert.ok(hit([file], config), `riskyHit ${file}`);
  }
  assert.equal(route(["docs/guide.md"], "- 3 changed lines", config).path, "tiny");
  assert.ok(!hit(["docs/guide.md", "src/other/a.js"], config), "a plain diff is no hit");
});

test("risky list: any one changed file of a diff is a hit, either name of a rename", () => {
  assert.ok(hit(["docs/a.md", "scripts/hooks/x.js", "docs/b.md"]));
  assert.ok(hit(["docs/plain.md", "scripts/hooks/x.js"]), "a risky file renamed out to a plain path");
});

test("prGate.router false: riskyHit still finds the core and protected paths; routeOf still says normal (guard)", () => {
  const config = configOf({ runtime: { protected: ["vault/**"] }, prGate: { router: false } });
  assert.ok(hit(["scripts/hooks/x.js"], config), "core list");
  assert.ok(hit(["vault/key.txt"], config), "runtime.protected");
  assert.ok(!hit(["docs/guide.md"], config));
  assert.deepEqual(route(["scripts/hooks/x.js"], "- 3 changed lines", config), { path: "normal", why: "normal" });
});

// #1406 (docs/features/reviews-and-building.md, rule route-guard)
test("route guard: a first-round answer is not the decision that lowers a risky route", { timeout: 120000 }, () => {
  const item = { id: 1, log: [{ type: "decision", firstRound: true, source: "their words", at: at(1) }] };
  const chosen = lib("story", "route.js").chooseRoute(item, cardOf(["scripts/hooks/x.js"], "- 3 changed lines"), { config: configOf(), flag: "normal", savedAt: at(0) });
  assert.match(chosen.error || "", /is risky/);
});

test("route guard: an idea entry is not the decision that lowers a risky route either", { timeout: 120000 }, () => {
  const item = { id: 1, log: [{ type: "decision", idea: 1, source: "their words", at: at(1) }] };
  const chosen = lib("story", "route.js").chooseRoute(item, cardOf(["scripts/hooks/x.js"], "- 3 changed lines"), { config: configOf(), flag: "normal", savedAt: at(0) });
  assert.match(chosen.error || "", /is risky/);
});
