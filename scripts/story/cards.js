// Job cards (spec Order 4, "the job card"): one brief format for a builder and a Codex job. A card is a text with the
// sections of SECTIONS (skill orchestrate, job-card.md, describes them), saved on its story as <state>/cards/<id>.json.
// The tests-first gate (spec "Who can do what"): a card or a brief for a story whose kind is in prGate.testsFirst is
// refused without the story's tests-written fact, except a saved light path card; overrides cannot change the gate.
// The review checks a card against a diff stat and the branch's commit order. The rules part of job-card.md is
// filled with the project's bits (project.brief, codex.worktreeRoot). Tests: test/phase4-tests-first.test.js.
const path = require("node:path");
const fs = require("node:fs");
const { readJson, writeJson } = require("../lib/artifacts");
const { resolve } = require("../lib/overrides");
const Facts = require("./facts");
const { refOf } = require("./clone");
const { childrenOf } = require("./links");
const { KINDS, extensionKinds, likeOf } = require("./stages");

// Spec values: the exact values the spec fixes, word for word; You'd accept when: the spec's own checks, ticked with proof
const SECTIONS = ["Problem", "Files", "Build", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const FORS = ["builder", "codex", "either"];
// A card whose Files touch runtime.protected names how it fails: each mode, then its test or "n/a: <reason>"
const FAILURE_MODES = ["crash halfway", "stale state", "two at once", "a resumed agent", "a manual change"];
const FAILURE_REFUSAL = 'A card touching runtime.protected paths needs ## Failure modes: crash halfway, stale state, two at once, a resumed agent, a manual change (each with its test or "n/a: <reason>")';
// Light path exclusions are additive: runtime.protected can extend, never replace these safety gates.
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
      name = [...SECTIONS, "Extras", "Failure modes"].find((one) => plain(one) === title) || null;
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
const pathsIn = (text) => [...String(text).matchAll(/`([^`]+)`/g)]
  .flatMap((one) => one[1].split(/\s+/))
  .map((word) => word.replace(/^["'(]+|["'),:;]+$/g, "").replace(/\\/g, "/").replace(/^\.\//, ""))
  .filter((word) => word && looksLikePath(word) && !/^[<{]/.test(word));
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

// ---------- the tests-first gate

/** Whether a story's card or brief needs its tests-written fact (its kind is one of prGate.testsFirst) */
// a project's own kind is gated when it or the kind it behaves as (its like) is listed; a kind neither core nor
// configured (a config without its extension, e.g. the base's) is gated: the gate fails closed
function needsTests(item, config) {
  const extra = extensionKinds(config);
  if (!KINDS.includes(item.kind) && !extra.some((one) => one.name === item.kind)) return true;
  return [item.kind, likeOf(item.kind, extra)].some((kind) => (config.prGate?.testsFirst || []).includes(kind));
}

/** The story's last tests-written fact (its ref with or without the clone letter), or null */
function testsWrittenOf(store, id) {
  const refs = [String(id), refOf(id, store.clone())];
  return Facts.readFacts(store.factsFile).facts.filter((one) => one.kind === "tests-written" && refs.includes(String(one.story))).at(-1) || null;
}

/** A main story takes no card or agent: name the sub-stories that can take the work instead */
function mainStoryRefusal(items, item) {
  const children = childrenOf(items, item.id);
  return children.length ? `#${item.id} is a main story; use its sub-stories: ${children.map((one) => `#${one.id} ${one.title}`).join(", ")}` : null;
}

/** null when the gates let the story's card or brief through, else the refusal */
function gateRefusal(store, item, { card = readCard(store.dir, item.id), for: who = "builder" } = {}) {
  const main = mainStoryRefusal(store.read().items, item);
  if (main) return main;
  if (card?.path === "light" && who !== "codex") return lightPathRefusal(store, item, card);
  if (!needsTests(item, store.config) || testsWrittenOf(store, item.id)) return null;
  return `#${item.id} has no tests-written fact: a ${item.kind} story's card and brief wait for the test-writer's "Tests first:" commit and its fact (trickster story fact ${item.id} tests-written --by test-writer --data '{"branch":…,"commit":…,"failing":…}')`;
}

// Resolve existing ancestors too: new files and Windows short names/junctions use the same canonical root.
function lightFile(root, file) {
  if (!root) return path.posix.normalize(file.replace(/\\/g, "/")).toLowerCase();
  let ancestor = path.resolve(root, file);
  const tail = [];
  while (!fs.existsSync(ancestor)) { tail.unshift(path.basename(ancestor)); ancestor = path.dirname(ancestor); }
  const directory = /[\\/]$/.test(file) || (!tail.length && fs.statSync(ancestor).isDirectory());
  const relative = path.relative(fs.realpathSync.native(root), path.join(fs.realpathSync.native(ancestor), ...tail)).replace(/\\/g, "/").toLowerCase();
  return relative + (directory ? "/" : "");
}

/** The spec's qualifying rule, from story + card data; no diff sizing before the build. */
function lightPathRefusal(store, item, card) {
  const settings = require("../lib/config").withDefaults(store.config).prGate.lightPath;
  const refuse = (reason) => `#${item.id} can't take the light path: ${reason}; save the card without --path light`;
  if (settings === false) return refuse("prGate.lightPath is false");
  if (!["fix", "chore"].includes(item.kind) || !settings.kinds.includes(item.kind)) return refuse(`kind ${item.kind} does not qualify`);
  if (card.for === "codex") return refuse("Codex jobs keep the test-writer");
  const sections = sectionsOf(card.text);
  const files = pathsIn(sections.Files).map((file) => lightFile(store.root, file));
  const guarded = [...LIGHT_EXCLUDED, ...(store.config.runtime?.protected || [])].map((file) => lightFile(store.root, file));
  const safety = files.find((file) => guarded.some((one) => covers(one, file) || covers(`${one.replace(/\/$/, "")}/**`, file) || covers(file, one)));
  if (safety) return refuse(`safety gate or runtime.protected path ${safety}`);
  const lines = [...String(sections.Build || "").matchAll(/\b(\d+)\s+(?:changed\s+)?lines?\b/gi)].map((one) => Number(one[1]));
  const small = lines.length > 0 && lines.reduce((sum, count) => sum + count, 0) <= settings.maxLines;
  const visual = files.length > 0 && files.every((file) => /\.(css|scss|html|svg|png)$/.test(file));
  return settings.sizes.includes(item.size) || small || visual ? null : refuse(`needs size ${settings.sizes.join("/")}, at most ${settings.maxLines} changed lines in Build, or visual-only Files`);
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
const saveCard = (stateDir, id, text, { for: who = "either", path: route, now = Date.now() } = {}) => writeJson(cardFile(stateDir, id), { id: Number(id), for: who, ...(route ? { path: route } : {}), text: lf(text), at: new Date(now).toISOString() });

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
  if (!screenFiles.length && (config.ui.files !== undefined || !sources.some((one) => /^Targets:/m.test(one.text)))) return {};
  if (!sources.length) sources.push({ spec: "(no spec path in card)", text: "" });
  const compare = [];
  for (const source of sources) {
    const { reason } = readTargets(source.text, root);
    if (reason) return { reason: `screen change without an owner-confirmed target picture: ${source.spec}: ${reason}; files: ${(screenFiles.length ? screenFiles : files).join(", ")}` };
    compare.push(/^## Compare list[^\S\r\n]*\r?\n(?:(?!^#{1,2} ).*(?:\n|$))*/m.exec(source.text)?.[0] || "no compare list: compare first was skipped");
  }
  return { compare: compare.join("\n\n") };
}

// ---------- the review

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
    .filter((bullet) => { const named = pathsIn(bullet); return named.length > 0 && !files.some((file) => named.some((one) => covers(one, file))); });
  const allowed = ["Files", "Build", "Tests", "Done"].flatMap((name) => pathsIn(sections[name]));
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

// ---------- the rules part of job-card.md

/**
 * The rules of job-card.md (skill orchestrate; a project's override of that skill can bring its own) for one agent:
 * lines tagged [codex] / [builder] only for that agent (an indented line follows its numbered line's tag); {{brief}}
 * the project's paragraph, {{wt}} the worktree (Codex: codex.worktreeRoot; a builder: its scratchpad), {{prbody}} and
 * {{handoff}} the files to write
 */
function rules(who, { root, config, scratchpad } = {}) {
  if (who === "codex") {
    const file = resolve(root, config, "skill", "codex/codex-prompt-rules");
    return `The project: ${config.project?.brief || config.project?.name || "This project"}\nCodex clone root: ${(config.codex?.worktreeRoot || "<home>/codex-wt").replace(/\\/g, "/")}\n\n${lf(require("node:fs").readFileSync(file, "utf8")).trim()}`;
  }
  const file = resolve(root, config, "skill", "orchestrate/job-card");
  const text = lf(require("node:fs").readFileSync(file, "utf8"));
  const part = text.slice(text.indexOf("## Rules for this job"));
  const codexRoot = (config.codex?.worktreeRoot || "<codex worktree root>").replace(/\\/g, "/");
  const root_ = who === "codex" ? codexRoot : (scratchpad || "<scratchpad>").replace(/\\/g, "/");
  const wt = who === "either" ? "<worktree root>/<short-name>" : `${root_}/<short-name>`;
  const fill = {
    "{{brief}}": config.project?.brief || `${config.project?.name || "This project"} (no project.brief in trickster.config.json)`,
    "{{wt}}": wt,
    // a builder's PR body sits beside its hand-off (agents/builder.md names the same file)
    "{{prbody}}": who === "either" ? "<worktree root>/handoff/<id>-pr-body.md" : `${root_}/handoff/<id>-pr-body.md`,
    "{{handoff}}": `${who === "either" ? "<worktree root>" : root_}/handoff/<id>-${who === "codex" ? "codex" : "builder"}.md`,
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

module.exports = { SECTIONS, FORS, FAILURE_MODES, LIGHT_EXCLUDED, sectionsOf, check, needsTests, testsWrittenOf, mainStoryRefusal, gateRefusal, kindFixed, readCard, saveCard, brief, targetComparison, covers, changedFiles, review, formatReview, commitsOf, testsFirst, pathsIn, rules, isTest };
