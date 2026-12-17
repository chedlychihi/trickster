// Job cards (spec Order 4, "the job card"): one brief format for a builder and a Codex job. A card is a text with the
// sections of SECTIONS (skill orchestrate, job-card.md, describes them), saved on its story as <state>/cards/<id>.json.
// The tests-first gate (spec "Who can do what"): a card or a brief for a story whose kind is in prGate.testsFirst is
// refused without the story's tests-written fact on a risky or already started full chain; small-route builders write it.
// The review checks a card against a diff stat and the branch's commit order. The rules part of job-card.md is
// filled with the project's bits (project.brief, codex.worktreeRoot). Tests: test/phase4-tests-first.test.js.
const path = require("node:path");
const fs = require("node:fs");
const { readJson, writeJson } = require("../lib/artifacts");
const { resolve } = require("../lib/overrides");
const Facts = require("./facts");
const { refOf } = require("./clone");
const { builderCheckText } = require("./builder-check");
const { childrenOf } = require("./links");
const { KINDS, extensionKinds, likeOf } = require("./stages");

// Spec values: the exact values the spec fixes, word for word; You'd accept when: the spec's own checks, ticked with proof
const SECTIONS = ["Problem", "Files", "Build", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const FORS = ["builder", "codex", "either"];
// A card whose Files touch runtime.protected names how it fails: each mode, then its test or "n/a: <reason>"
const FAILURE_MODES = ["crash halfway", "stale state", "two at once", "a resumed agent", "a manual change"];
const FAILURE_REFUSAL = 'A card touching runtime.protected paths needs ## Failure modes: crash halfway, stale state, two at once, a resumed agent, a manual change (each with its test or "n/a: <reason>")';
// The risky route's core (route.js): runtime.protected and prGate.router.riskyPaths extend, never replace these safety gates.
const LIGHT_EXCLUDED = ["scripts/checks/**", "scripts/hooks/**", "scripts/ship/**", "scripts/git-guard.js",
  "hooks/pinned.js", "scripts/lib/git-hooks.js", "trickster.config.json"];

const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const plain = (name) => name.replace(/[’‘]/g, "'").toLowerCase();

/** The card's sections as { name: body }: a heading line "## Name" (# to ####, "The problem" for Problem) opens one */
function sectionsOf(text) {
  const found = {};
  let name = null;
  for (const line of lf(text).split("\n")) {
    const heading = /^#{1,4}\s+(.+?)\s*$/.exec(line);
    if (heading) {
      const title = plain(heading[1]).replace(/^the\s+/, "");
      name = [...SECTIONS, "Extras", "Failure modes", "First real run"].find((one) => plain(one) === title) || null;
      if (name) found[name] = found[name] || "";
      continue;
    }
    if (name) found[name] += `${line}\n`;
  }
  for (const key of Object.keys(found)) found[key] = found[key].trim();
  return found;
}

// A file name in a card line: a backticked word with a slash or an extension (not a flag, not a URL)
const looksLikePath = (word) => !word.startsWith("-") && (word.includes("/") || /[\w-]\.[a-z0-9]{1,6}$/i.test(word)) && !/^https?:/.test(word);
const cleanPath = (word) => word.replace(/^["'(]+|["'),:;]+$/g, "").replace(/\\/g, "/").replace(/^\.\//, "");
const pathWords = (text) => String(text).split(/\s+/).map(cleanPath)
  .filter((word) => word && looksLikePath(word) && !/^[<{]/.test(word));
const leadingPaths = (text) => [...String(text).matchAll(/^\s*[-*]\s+([^`\s]\S*)/gm)].flatMap((one) => pathWords(one[1]));
// Gates keep every word in backticks, including command arguments; bare bullets add their leading path.
const pathsIn = (text) => [...String(text).matchAll(/`([^`]+)`/g)].flatMap((one) => pathWords(one[1])).concat(leadingPaths(text));
// Review names a span's first word, never a command's arguments. Bare directories count only when explicitly listed.
const reviewPathsIn = (text, bare = false) => [
  ...[...String(text).matchAll(/`([^`]+)`/g)].flatMap((one) => pathWords(one[1].split(/\s+/)[0])),
  ...(bare ? leadingPaths(text).filter((file) => bare === true || (file.includes("/") && /[\w-]\.[a-z0-9]{1,6}$/i.test(file))) : []),
];
const bulletsOf = (body) => String(body || "").split("\n").filter((line) => /^\s*[-*]\s+/.test(line)).map((line) => line.replace(/^\s*[-*]\s+/, "").trim());

/** { ok, missing, refusal? }: the sections the card lacks (no heading or no text), in order; Failure modes when needed */
function check(text, config = {}) {
  const found = sectionsOf(text);
  const missing = SECTIONS.filter((name) => !found[name]);
  const guarded = config.runtime?.protected || [];
  if (pathsIn(found.Files).some((file) => guarded.some((one) => covers(one, file)))) {
    if (!found["Failure modes"]) missing.push("Failure modes");
    else missing.push(...FAILURE_MODES.filter((mode) => !bulletsOf(found["Failure modes"]).some((bullet) => bullet.toLowerCase().startsWith(`${mode}:`) && bullet.length > mode.length + 1)).map((mode) => `Failure modes: ${mode}`));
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

/** An open normal story that already started the full chain finishes on that chain. */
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
  if (item.route?.path === "risky") return "security-reviewer, isolation-reviewer, test-writer, builder, card-reviewer, security-reviewer";
  return fullChain(store, item) ? "spec-reviewer, test-writer, builder, card-reviewer" : "builder, card-reviewer";
}

/** A main story takes no card or agent (a parent with parts takes part A's until its PR merges, #993): name the sub-stories that can take the work instead */
function mainStoryRefusal(items, item, view) {
  const children = childrenOf(items, item.id);
  return children.length && !require("./spec-parts").ownCard(children, item, view) ? `#${item.id} is a main story; use its sub-stories: ${children.map((one) => `#${one.id} ${one.title}`).join(", ")}` : null;
}

/** null when the gates let the card or brief through; small-route builders write their own tests. */
function gateRefusal(store, item, { route = item.route?.path, for: who = "builder" } = {}) {
  const main = mainStoryRefusal(store.read().items, item, store.read().view) || require("./spec-ready").specReady(store, item, { route }); // the spec is ready first (#857)
  if (main) return main;
  if (who === "test-writer" || (who !== "codex" && (route === "tiny" || ((route || "normal") === "normal" && !fullChain(store, item))))
    || !needsTests(item, store.config) || testsWrittenOf(store, item.id, item.link?.branch)) return null;
  return `#${item.id} has no tests-written fact: a ${item.kind} story's card and brief wait for the test-writer's "Tests first:" commit and its fact (the agent-stop hook records it from the test-writer's report line "fact: tests-written branch=<b> commit=<sha> failing=<n>")${require("../hooks/fact-refusals").lastRefusal(item)}`;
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

function targetComparison(text, root, config) {
  if (!config.ui) return {};
  const { isScreenChange, readTargets } = require("../lib/ui-targets");
  const sections = sectionsOf(text), files = pathsIn(sections.Files);
  const specPaths = (body) => pathsIn(body).filter((file) => /^docs\/specs\/.+\.md$/.test(file));
  const named = specPaths(sections["Spec values"]), specs = [...new Set(named.length ? named : specPaths(text))];
  const sources = specs.map((spec) => {
    try { return { spec, text: fs.readFileSync(path.join(root, spec), "utf8") }; }
    catch { return { spec, text: "" }; }
  });
  const screenFiles = files.filter((file) => isScreenChange([file], config));
  if (!screenFiles.length) return {};
  if (!sources.length) sources.push({ spec: "(no spec path in card)", text: "" });
  const compare = [];
  for (const source of sources) {
    const { reason } = readTargets(source.text, root);
    if (reason) return { reason: `screen change without an owner-confirmed target picture: ${source.spec}: ${reason}; files: ${screenFiles.join(", ")}` };
    compare.push(/^## Compare list[^\S\r\n]*\r?\n(?:(?!^#{1,2} ).*(?:\n|$))*/m.exec(source.text)?.[0] || "no compare list: compare first was skipped");
  }
  return { compare: compare.join("\n\n") };
}

/** Does a card path (a file, `dir/`, `dir/**`, a `*` glob, or a short path) cover this changed file? */
function covers(pattern, file) {
  const wanted = pattern.replace(/\\/g, "/");
  if (wanted.endsWith("/") || wanted.endsWith("/**")) return file.startsWith(wanted.replace(/\*+$/, ""));
  if (wanted.includes("*")) return new RegExp(`^${wanted.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")}$`).test(file);
  return file === wanted || file.endsWith(`/${wanted}`);
}

/** The changed files of a `git diff --stat` (or --name-only) text */
const changedFiles = (diffStat) => lf(diffStat).split("\n").map((line) => line.split("|")[0].trim().replace(/\\/g, "/"))
  .filter((name) => name && !/^\d+ files? changed/.test(name) && !/\s/.test(name) && !name.includes("..."));

/** unmet: Build/Tests bullets whose files none changed; outside: changed files the card never names; forbidden: in Don't touch */
function review(card, diffStat) {
  const sections = sectionsOf(card);
  const files = changedFiles(diffStat);
  const unmet = ["Build", "Tests"].flatMap((name) => bulletsOf(sections[name]))
    .filter((bullet) => { const named = reviewPathsIn(`- ${bullet}`, "file"); return named.length > 0 && !files.some((file) => named.some((one) => covers(one, file))); });
  const allowed = ["Files", "Build", "Tests", "Done"].flatMap((name) => reviewPathsIn(sections[name], name === "Files"));
  const barred = pathsIn(sections["Don't touch"]);
  const forbidden = files.filter((file) => barred.some((one) => covers(one, file)));
  const outside = files.filter((file) => !allowed.some((one) => covers(one, file)));
  return { ok: !unmet.length && !outside.length && !forbidden.length, unmet, outside, forbidden };
}

function formatReview(result) {
  if (result.ok) return "Review: every Build and Tests bullet has its file in the diff; nothing outside the card.";
  return [
    ...result.unmet.map((bullet) => `Unmet Build/Tests bullet (its file is not in the diff): ${bullet}`),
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

/**
 * The rules of job-card.md (skill orchestrate; a project's override of that skill can bring its own) for one agent:
 * lines tagged [codex] / [builder] only for that agent (an indented line follows its numbered line's tag); {{brief}}
 * the project's paragraph, {{wt}} the worktree (Codex: codex.worktreeRoot; a builder: its scratchpad), {{prbody}} and
 * {{handoff}} the files to write
 */
function rules(who, { root, config, scratchpad } = {}) {
  const goals = config.project?.goals ? `\nThe project's goals: ${config.project.goals}\n` : "";
  if (who === "codex") {
    const file = resolve(root, config, "skill", "codex/codex-prompt-rules");
    return `The project: ${config.project?.brief || config.project?.name || "This project"}${goals}\nCodex clone root: ${(config.codex?.worktreeRoot || "<home>/codex-wt").replace(/\\/g, "/")}\n\n${lf(require("node:fs").readFileSync(file, "utf8")).trim()}`;
  }
  const file = resolve(root, config, "skill", "orchestrate/job-card");
  const text = lf(require("node:fs").readFileSync(file, "utf8"));
  const part = text.slice(text.indexOf("## Rules for this job"));
  const codexRoot = (config.codex?.worktreeRoot || "<codex worktree root>").replace(/\\/g, "/");
  const root_ = who === "codex" ? codexRoot : (scratchpad || "<scratchpad>").replace(/\\/g, "/");
  const wt = who === "either" ? "<worktree root>/<short-name>" : `${root_}/<short-name>`;
  // the shared card (either) names a folder inside the job's own worktree; a builder's hand-off sits in the profile folder
  const reports = who === "either" ? "<worktree root>/handoff" : require("./handoff-folder").handoffDir(root, config).replace(/\\/g, "/");
  const fill = {
    "{{brief}}": (config.project?.brief || `${config.project?.name || "This project"} (no project.brief in trickster.config.json)`) + goals,
    "{{wt}}": wt,
    "{{builderCheck}}": builderCheckText(root, config), // #863
    // a builder's PR body sits beside its hand-off (agents/builder.md names the same file)
    "{{prbody}}": `${reports}/<id>-pr-body.md`,
    "{{handoff}}": `${reports}/<id>-builder.md`,
  };
  let tag = null;
  const kept = part.split("\n").flatMap((line) => {
    const tagged = /^(\d+\.\s+)\[(codex|builder)\]\s+(.*)$/.exec(line);
    if (tagged) { tag = tagged[2]; return who === "either" || tag === who ? [`${tagged[1]}${who === "either" ? `(${tag}) ` : ""}${tagged[3]}`] : []; }
    if (/^\d+\./.test(line) || !line.trim()) tag = null;
    return tag && who !== "either" && tag !== who ? [] : [line];
  });
  return Object.entries(fill).reduce((out, [token, value]) => out.split(token).join(value), kept.join("\n")).trim();
}
/** The `## Cloud build` part of job-card.md (a project's override brings its own), up to the next `## ` heading */
function cloudRules({ root, config } = {}) {
  const text = lf(fs.readFileSync(resolve(root, config, "skill", "orchestrate/job-card"), "utf8"));
  const at = text.indexOf("## Cloud build");
  if (at < 0) return "";
  const end = text.indexOf("\n## ", at + 1);
  const history = config?.changelog?.fragments === false ? "`CHANGELOG.md`" : "the story's fragment under the changelog folder"; // #668
  return text.slice(at, end < 0 ? undefined : end).trim().split("{{history}}").join(history);
}

module.exports = { cloudRules, SECTIONS, FORS, FAILURE_MODES, LIGHT_EXCLUDED, sectionsOf, check, needsTests, testsWrittenOf, fullChain, chainOf, mainStoryRefusal, gateRefusal, kindFixed, readCard, saveCard, brief, targetComparison, covers, changedFiles, review, formatReview, commitsOf, testsFirst, pathsIn, rules, isTest };
