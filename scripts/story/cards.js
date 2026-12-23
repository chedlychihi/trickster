// Job cards (spec Order 4, "the job card"): one brief format for a builder and a Codex job, in the shape card-shape.js
// reads (skill orchestrate, job-card.md, describes it), saved on its story as <state>/cards/<id>.json.
// The tests-first gate (spec "Who can do what"): a card or a brief for a story whose kind is in prGate.testsFirst is
// refused without the story's tests-written fact on a risky or already started full chain; small-route builders write it.
// The review checks a card against a diff stat and the branch's commit order. The rules part of job-card.md is
// filled with the project's bits (project.brief, codex.worktreeRoot). Tests: test/story/phase4-tests-first.test.js.
const path = require("node:path");
const fs = require("node:fs");
const { readJson, writeJson } = require("../lib/artifacts");
const Facts = require("./facts");
const { refOf } = require("./clone");
// Loaded when a card is written, not by every gate reader (the module budget)
const rules = (...args) => require("./card-rules").rules(...args);
const cloudRules = (...args) => require("./card-rules").cloudRules(...args);
const { childrenOf } = require("./links");
const { KINDS, extensionKinds, likeOf } = require("./stages");

const FORS = ["builder", "codex", "either"];
// A card whose File column touches runtime.protected names how it fails: each mode, then its test or "none: <why>"
const FAILURE_MODES = ["crash halfway", "stale state", "two at once", "a resumed agent", "a manual change"];
const FAILURE_REFUSAL = 'A card touching runtime.protected paths needs "| Can fail | Test |" rows: crash halfway, stale state, two at once, a resumed agent, a manual change (each with its test or "none: <why>")';
// The risky route's core (route.js): runtime.protected and prGate.router.riskyPaths extend, never replace these safety gates.
const LIGHT_EXCLUDED = ["scripts/checks/**", "scripts/hooks/**", "scripts/ship/**", "scripts/git-guard.js",
  "hooks/pinned.js", "scripts/lib/git-hooks.js", "trickster.config.json"];

const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const plain = (name) => name.replace(/[’‘]/g, "'").toLowerCase();

/** The body under a "## Name" heading (# to ####, "The" optional): old saved cards and specs */
function headingSection(text, name) {
  let on = false;
  const body = [];
  for (const line of lf(text).split("\n")) {
    const heading = /^#{1,4}\s+(.+?)\s*$/.exec(line);
    if (heading) on = plain(heading[1]).replace(/^the\s+/, "") === plain(name);
    else if (on) body.push(line);
  }
  return body.join("\n").trim();
}

// The paths of a text, by card-shape.js's one cleaner
const pathWords = (text) => require("./card-shape").pathWords(text);
const leadingPaths = (text) => [...String(text).matchAll(/^\s*[-*]\s+([^`\s]\S*)/gm)].flatMap((one) => pathWords(one[1]));
// Gates keep every word in backticks, including command arguments; bare bullets add their leading path.
const pathsIn = (text) => [...String(text).matchAll(/`([^`]+)`/g)].flatMap((one) => pathWords(one[1])).concat(leadingPaths(text));
// A Test cell names a backticked span's first word, never a command's arguments; a `none:` reason names nothing.
const testPaths = (cell) => (/^none\b/i.test(cell) ? [] : [...cell.matchAll(/`([^`]+)`/g)].flatMap((one) => pathWords(one[1].split(/\s+/)[0])));

// A card's test files: the project's test names, and a lane's own testGlob (never its `files`, which hold sources)
const cardTests = (config) => ({ runtime: config.runtime, lanes: [{ files: [...(config.lanes || []), ...(config.extensions || []).filter((one) => one.kind === "lane")].flatMap((lane) => lane.testGlob || []) }] });

// Loaded when a card is read, not by every gate (the module budget)
const parseCard = (text) => require("./card-shape").parse(text);

/** The files a card changes: its File column, else an old saved card's `## Files`; a list passes through */
const filesOf = (text) => {
  if (Array.isArray(text)) return text;
  const { steps } = parseCard(text);
  return steps ? [...new Set(steps.flatMap((step) => step.files))] : pathsIn(headingSection(text, "Files"));
};

/** Why `brief`, `review` and Codex cannot work from a saved card (old shape or an unreadable part), or null */
function unreadable(text) {
  const card = parseCard(text);
  return card.steps && !card.problems.length ? null : card.problems.join(", ") || "it is in the old shape";
}

/** { ok, missing, refusal? }: what the card lacks, then the failure modes a protected file asks for */
function check(text, config = {}, { for: who = "either" } = {}) {
  const shape = require("./card-shape"), card = shape.parse(text);
  const missing = shape.gaps(card, who);
  // review allows a Test cell's paths but the route reads File only: a path there that is no test would slip past it
  const { isTestFile } = require("../checks/feature-tests");
  (card.steps || []).forEach((step, at) => missing.push(...testPaths(step.test).filter((file) => !isTestFile(file, cardTests(config)))
    .map((file) => `step ${at + 1} Test names ${file}, no test file: it belongs in File`)));
  const guarded = config.runtime?.protected || [];
  // `src/core` is the protected folder `src/core/` too
  if (filesOf(text).some((file) => guarded.some((one) => covers(one, file) || covers(one, `${file}/`)))) {
    missing.push(...FAILURE_MODES.filter((mode) => !shape.answered(card.risk?.[mode])).map((mode) => `Failure modes: ${mode}`));
  }
  const result = { ok: missing.length === 0, missing };
  return missing.some((name) => name.startsWith("Failure modes")) ? { ...result, refusal: FAILURE_REFUSAL } : result;
}

/** Whether a story's card or brief needs its tests-written fact (its kind is one of prGate.testsFirst) */
// a project's own kind is gated when it or the kind it behaves as (its like) is listed; a kind neither core nor
// configured (a config without its extension, e.g. the base's) is gated: the gate fails closed
function needsTests(item, config) {
  const extra = extensionKinds(config);
  if (!KINDS.includes(item.kind) && !extra.some((one) => one.name === item.kind)) return true;
  return [item.kind, likeOf(item.kind, extra)].some((kind) => (config.prGate?.testsFirst || []).includes(kind));
}

/** The story's last tests-written fact (its ref with or without the clone letter), of `branch` when given, or null */
function testsWrittenOf(store, id, branch) {
  const refs = [String(id), refOf(id, store.clone())];
  return Facts.readFacts(store.factsFile).facts.filter((one) => one.kind === "tests-written" && refs.includes(String(one.story)) && (!branch || one.data?.branch === branch)).at(-1) || null;
}

/** An open normal story that already started the full chain finishes on that chain (old facts keep the removed isolation-reviewer). */
function fullChain(store, item) {
  if (item.route?.path === "risky") return true;
  if (item.route?.path === "tiny") return false;
  const refs = [String(item.id), refOf(item.id, store.clone())];
  return Facts.readFacts(store.factsFile).facts.some((one) => refs.includes(String(one.story))
    && ((one.kind === "agent-started" && ["test-writer", "security-reviewer", "isolation-reviewer"].includes(one.data?.role))
      || (one.kind === "tests-written" && one.by === "test-writer")));
}

/** Brief roles for the chosen route, preserving an already started normal chain. */
function chainOf(store, item) {
  if (item.route?.path === "risky") return "security-reviewer, test-writer, builder, card-reviewer, security-reviewer";
  return fullChain(store, item) ? "spec-reviewer, test-writer, builder, card-reviewer" : "builder, card-reviewer";
}

/** A main story takes no card or agent (a parent with parts takes part A's until its PR merges, #993): name the sub-stories that can take the work instead */
function mainStoryRefusal(items, item, view) {
  const children = childrenOf(items, item.id);
  const open = children.filter((one) => !["done", "inbox"].includes(one.stage));
  return open.length && !item.leaf && !require("./spec-parts").ownCard(children, item, view) ? `#${item.id} is a main story; use its sub-stories: ${open.map((one) => `#${one.id} ${one.title}`).join(", ")}` : null;
}

/** null when the gates let the card or brief through; small-route builders write their own tests. */
function gateRefusal(store, item, { route = item.route?.path, for: who = "builder", start = true } = {}) {
  const main = mainStoryRefusal(store.read().items, item, store.read().view) || require("./spec-ready").specReady(store, item, { route }) // the spec is ready first (#857)
    || (start ? require("./spec-ready").readRefusal(store, item, { route }) : null); // a start, not a card: read as its builder (#1189)
  if (main) return main;
  if (who === "test-writer" || (who !== "codex" && (route === "tiny" || ((route || "normal") === "normal" && !fullChain(store, item))))
    || !needsTests(item, store.config) || testsWrittenOf(store, item.id, item.link?.branch)) return null;
  return `#${item.id} has no tests-written fact: a ${item.kind} story's card and brief wait for the test-writer's "Tests first:" commit and its fact (the agent-stop hook records it from the test-writer's report line "fact: tests-written branch=<b> commit=<sha> failing=<n>")${require("../hooks/fact-refusals").lastRefusal(item)}`;
}

/** New build starts stay in the current batch; exemptions belong to this story only. Reads local state, never gh. */
function batchRefusal(store, item) {
  const list = store.read(), { batch } = list;
  if (!batch || require("./batch").planned(batch, item) || item.tag === "ship-blocker" || item.kind === "hotfix") return null;
  if (Date.parse(item.outsideBatch?.at) >= Date.parse(batch.at)) return null;
  const refs = [String(item.id), refOf(item.id, store.clone())];
  const pr = list.facts.findLast((one) => one.kind === "pr" && one.via !== "forced" && refs.includes(String(one.story))
    && one.data?.pr === item.link?.pr && one.data?.branch === item.link?.branch);
  const observed = list.view.prs?.[pr?.data?.pr];
  if (pr && item.link?.branch && observed?.state === "OPEN" && observed.branch === item.link.branch) return null;
  const how = item.inbox && item.parent ? `triage ${item.id} accept --main ${item.parent}` : `batch add ${item.parent ?? item.id}`;
  return `#${item.id} is outside the open batch: trickster story ${how} --why "<reason>"`;
}

/** Why a story's kind can't change any more (it has a job card, or an agent started on it), else null: the gate reads the kind */
function kindFixed(store, item) {
  const refs = [String(item.id), refOf(item.id, store.clone())];
  const started = Facts.readFacts(store.factsFile).facts.some((one) => ["agent-started", "codex-started"].includes(one.kind) && refs.includes(String(one.story)));
  if (!readCard(store.dir, item.id) && !started) return null;
  return `#${item.id}'s kind is fixed (${item.kind}): it has ${started ? "an agent started on it" : "a job card"}, and the tests-first gate reads its kind; add a new story instead`;
}

const cardFile = (stateDir, id) => path.join(stateDir, "cards", `${Number(id)}.json`);
const readCard = (stateDir, id) => readJson(cardFile(stateDir, id), null);
const saveCard = (stateDir, id, text, { for: who = "either", now = Date.now() } = {}) => writeJson(cardFile(stateDir, id), { id: Number(id), for: who, text: lf(text), at: new Date(now).toISOString() });

/** A builder's brief keeps the spec's compare-first answers verbatim. */
const brief = ({ id, branch, compare = "" }) => `Job card on story #${id}, branch ${branch}. Read it with: trickster story card show ${id}${compare ? `\n\n${compare}` : ""}`;

function targetComparison(text, root, config, story) {
  if (!config.ui) return {};
  const { isScreenChange, readTargets, otherStorys } = require("../lib/ui-targets");
  const files = filesOf(text);
  const specPaths = (body) => pathsIn(body).filter((file) => /^docs\/specs\/.+\.md$/.test(file));
  const named = specPaths(parseCard(text).know?.Spec || ""), specs = [...new Set(named.length ? named : specPaths(text))];
  const sources = specs.map((spec) => {
    try { return { spec, text: fs.readFileSync(path.join(root, spec), "utf8") }; }
    catch { return { spec, text: "" }; }
  });
  const screenFiles = files.filter((file) => isScreenChange([file], config));
  if (!screenFiles.length) return {};
  if (!sources.length) sources.push({ spec: "(no spec path in card)", text: "" });
  const compare = [];
  for (const source of sources) {
    let { reason, words } = readTargets(source.text, root);
    if (words && otherStorys(root, config.branches.base, source.spec, source.text, story)) reason = `its Words: line is unproven (the spec is on the base and is not #${story}'s)`;
    if (reason) return { reason: `screen change without an owner-confirmed target picture: ${source.spec}: ${reason}; files: ${screenFiles.join(", ")}` };
    if (!words) compare.push(/^## Compare list[^\S\r\n]*\r?\n(?:(?!^#{1,2} ).*(?:\n|$))*/m.exec(source.text)?.[0] || "no compare list: compare first was skipped");
  }
  return { compare: compare.join("\n\n") };
}

/** Does a card path (a file, `dir/`, `dir/**`, a `*` glob, or a short path) cover this changed file? */
function covers(pattern, changed) {
  // #1184: Windows names a file in any case, so a card's path matches in any case there
  const one = (text) => (process.platform === "win32" ? text.toLowerCase() : text);
  const wanted = one(pattern.replace(/\\/g, "/")), file = one(changed);
  if (wanted.endsWith("/") || wanted.endsWith("/**")) return file.startsWith(wanted.replace(/\*+$/, ""));
  if (wanted.includes("*")) return new RegExp(`^${wanted.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")}$`).test(file);
  return file === wanted || file.endsWith(`/${wanted}`);
}

/** The changed files of a `git diff --stat` (or --name-only) text */
const changedFiles = (diffStat) => lf(diffStat).split("\n").map((line) => line.split("|")[0].trim().replace(/\\/g, "/"))
  .filter((name) => name && !/^\d+ files? changed/.test(name) && !/\s/.test(name) && !name.includes("..."));

/** unmet: steps none of whose File paths changed; outside: changed files the card never names; forbidden: in Don't touch */
function review(text, diffStat, config = {}) {
  const card = parseCard(text), steps = card.steps || [];
  const files = changedFiles(diffStat);
  const changed = (paths) => files.some((file) => paths.some((one) => covers(one, file)));
  const unmet = steps.flatMap((step, at) => (step.files.length && !changed(step.files) ? [`step ${at + 1}: ${step.change}`] : []));
  // what the route read (File) plus test files; a path anywhere else in the card allows nothing
  const { isTestFile } = require("../checks/feature-tests");
  const allowed = filesOf(text);
  const barred = pathWords((card.know?.["Don't touch"] || "").replace(/`/g, " ")); // a bare path bars too
  const forbidden = files.filter((file) => barred.some((one) => covers(one, file)));
  const outside = files.filter((file) => !allowed.some((one) => covers(one, file)) && !isTestFile(file, cardTests(config)));
  return { ok: !unmet.length && !outside.length && !forbidden.length, unmet, outside, forbidden };
}

function formatReview(result) {
  if (result.ok) return "Review: every step has its file in the diff; nothing outside the card.";
  return [
    ...result.unmet.map((step) => `Unmet ${step} (none of its File paths is in the diff)`),
    ...result.forbidden.map((file) => `In Don't touch: ${file}`),
    ...result.outside.filter((file) => !result.forbidden.includes(file)).map((file) => `Outside the card's files: ${file}`),
  ].join("\n");
}

/** The commits of `git log --reverse --name-only --format=%x01%s`: [{ subject, files }] */
const commitsOf = (text) => lf(text).split("\x01").slice(1).map((chunk) => {
  const [subject, ...rest] = chunk.split("\n");
  return { subject: subject.trim(), files: rest.map((line) => line.trim()).filter(Boolean) };
});

// A test file in any language: a test(s)/ folder, or *.test.* / *_test.* / test_*.* / *.spec.*
const isTest = (file) => /(^|\/)(tests?|__tests__|spec)\//.test(file) || /(\.|_)(test|spec)\.[a-z]+$/i.test(file) || /(^|\/)test_[^/]+$/.test(file);
const isCode = (file) => !isTest(file) && !file.startsWith("docs/") && !/\.md$/i.test(file);

/** { ok } or { ok: false, problem }: a "Tests first" commit touching a test file, before every code commit */
function testsFirst(commits) {
  if (!commits.length) return { ok: false, problem: "no commits on the branch" };
  const at = commits.findIndex((one) => /^tests first\b/i.test(one.subject));
  if (at < 0) return { ok: false, problem: 'no "Tests first:" commit' };
  if (!commits[at].files.some(isTest)) return { ok: false, problem: `"${commits[at].subject}" touches no test file` };
  const late = commits.slice(0, at).find((one) => one.files.some(isCode));
  return late ? { ok: false, problem: `"${late.subject}" changes code before the "Tests first:" commit` } : { ok: true };
}


module.exports = { cloudRules, FORS, FAILURE_MODES, LIGHT_EXCLUDED, headingSection, parseCard, filesOf, unreadable, check,needsTests, testsWrittenOf, fullChain, chainOf, mainStoryRefusal, gateRefusal, batchRefusal, kindFixed, readCard, saveCard, brief, targetComparison, covers, changedFiles, review, formatReview, commitsOf, testsFirst, pathsIn, rules, isTest, isCode };
