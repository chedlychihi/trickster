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
  return card.steps && !card.problems.length ? null : card.problems.join(", ") || "it is in the old shape, with no steps table (| # | Change | File | Test |)";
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
  if (item.repair && require("../ship/main-red").activeRepair(item)) return false; // #1288: main's red run is its failing test and its spec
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

/** Every reason the gates refuse the card or brief with (none: it passes); small-route builders write their own tests. */
function gateReasons(store, item, { route = item.route?.path, for: who = "builder", start = true } = {}) {
  const Spec = require("./spec-ready"), held = start && Spec.riskyHeld(store, item, { route }); // #1289: before the tests refusal, Codex prints the first
  return [Spec.specReady(store, item, { route }), // the spec is ready first (#857)
    start ? Spec.readRefusal(store, item, { route }) : null, // a start, not a card: read as its builder (#1189)
    held ? `#${item.id}: ${held}` : null,
    testsRefusal(store, item, route, who)].filter(Boolean);
}

/** The first of them, or null */
const gateRefusal = (store, item, options) => gateReasons(store, item, options)[0] || null;

function testsRefusal(store, item, route, who) {
  if (who === "test-writer" || (who !== "codex" && (route === "tiny" || ((route || "normal") === "normal" && !fullChain(store, item))))
    || !needsTests(item, store.config) || testsWrittenOf(store, item.id, item.link?.branch)) return null;
  return `#${item.id} has no tests-written fact: a ${item.kind} story's card and brief wait for the test-writer's commit with a "Tests first:" line and its fact (the agent-stop hook records it from the test-writer's report line "fact: tests-written branch=<b> commit=<sha> failing=<n>")${require("../hooks/fact-refusals").lastRefusal(item)}`;
}

/** Nothing starts below the line (#1191 value 6): a blocker, a hotfix and a story with its own open PR still do. Local state, never gh */
function batchRefusal(store, item) {
  const list = store.read(), { isAbove, blocker } = require("./one-list");
  if (isAbove(list, item) || blocker(item)) return null;
  const refs = [String(item.id), refOf(item.id, store.clone())];
  const pr = list.facts.findLast((one) => one.kind === "pr" && one.via !== "forced" && refs.includes(String(one.story))
    && one.data?.pr === item.link?.pr && one.data?.branch === item.link?.branch);
  const observed = list.view.prs?.[pr?.data?.pr];
  if (pr && item.link?.branch && observed?.state === "OPEN" && observed.branch === item.link.branch) return null;
  return `#${item.id} is below the line: trickster story ${item.inbox ? `accept ${item.id}` : `move ${item.id} above --why "<reason>"`}`;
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
// #1273 value 13: a new save keeps the earlier cards' files; with a parted spec (specs.js) they count at ship and as the claim
const cardFiles = (card) => [...new Set([...filesOf(card.text), ...(card.earlier || [])])];
const saveCard = (stateDir, id, text, { for: who = "either", now = Date.now() } = {}) => {
  const old = readCard(stateDir, id), earlier = old?.text ? cardFiles(old) : [];
  return writeJson(cardFile(stateDir, id), { id: Number(id), for: who, text: lf(text), at: new Date(now).toISOString(), ...(earlier.length && { earlier }) });
};

/** A builder's brief keeps the spec's compare-first answers verbatim. */
const brief = ({ id, branch, compare = "", limit = "" }) => `Job card on story #${id}, branch ${branch}. Read it with: trickster story card show ${id}${limit ? `\n${limit}` : ""}${compare ? `\n\n${compare}` : ""}`;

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
    let { reason, words } = readTargets(source.text, root, { spec: /\.md$/.test(source.spec) ? source.spec : undefined, story, fetch: true });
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

/** The tests-first label: a line of the commit message, the subject or any body line */
const labelled = (message) => /^Tests first:/im.test(String(message));

/** The commits of `git log --reverse --name-only -z --format=%x01%B%x02` (-z: git quotes no path): [{ subject, message, files }] */
const commitsOf = (text) => lf(text).split("\x01").slice(1).map((chunk) => {
  const [message, files = ""] = chunk.split("\x02");
  return { subject: message.split("\n")[0].trim(), message, files: files.split(/[\0\n]/).map((line) => line.trim()).filter(Boolean) };
});

// A test file in any language: a test(s)/ folder, or *.test.* / *_test.* / test_*.* / *.spec.*
const isTest = (file) => /(^|\/)(tests?|__tests__|spec)\//.test(file) || /(\.|_)(test|spec)\.[a-z]+$/i.test(file) || /(^|\/)test_[^/]+$/.test(file);
const isCode = (file) => !isTest(file) && !file.startsWith("docs/") && !/\.md$/i.test(file);

/** { ok } or { ok: false, problem }: a "Tests first:" commit touching a test file, with no code in it or before it (code as the gate judges it) */
function testsFirst(commits, config = {}) {
  const { isCodeFile } = require("../checks/feature-tests"); // late: feature-tests requires this module
  if (!commits.length) return { ok: false, problem: "no commits on the branch" };
  const found = commits.filter((one) => labelled(one.message ?? one.subject));
  if (!found.length) return { ok: false, problem: 'no "Tests first:" commit' };
  const first = found.find((one) => one.files.some(isTest));
  if (!first) return { ok: false, problem: `"${found[0].subject}" touches no test file` };
  const late = commits.slice(0, commits.indexOf(first) + 1).find((one) => one.files.some((file) => isCodeFile(file, config)));
  if (!late) return { ok: true };
  return { ok: false, problem: late === first ? `"${late.subject}" is the "Tests first:" commit and changes code` : `"${late.subject}" changes code before the "Tests first:" commit` };
}

module.exports = { cloudRules, FORS, FAILURE_MODES, LIGHT_EXCLUDED, headingSection, parseCard, filesOf, unreadable, check,needsTests, testsWrittenOf, fullChain, chainOf, gateReasons, gateRefusal, testsRefusal, batchRefusal, kindFixed, readCard, saveCard, cardFiles, brief, targetComparison, covers, changedFiles, review, formatReview, labelled, commitsOf, testsFirst, pathsIn, testPaths, rules, isTest, isCode };
