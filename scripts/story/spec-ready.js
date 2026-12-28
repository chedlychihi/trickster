// Spec ready (story #857): a spec counts as ready only after a critic read it, every finding has an
// answer and the owner agreed; every spec of the story passes, except a side spec (#1189). `readRefusal` holds a risky
// start until the spec was read as its builder (`critiqued` with pass=builder). `specReady` answers for every door (card save, card brief, the start of a test-writer, a builder
// and a Codex job, called once from cards.js gateRefusal); `notReady` is the bare answer (the command `story spec-ready`, the
// Light check); `findSpecs` is the spec finder the Design probe's card refusal shares. Reads git, never writes.
// Tests: test/story/spec-ready-*.test.js.
const crypto = require("node:crypto");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const Cards = require("./cards");
const Facts = require("./facts");
const { specSources } = require("./specs");
const { refOf, branchName } = require("./clone");
const { extensionKinds } = require("./stages");
const Ideas = require("./owner-ideas");
const Ready = require("./ready-check");
const { remoteBase } = require("../lib/branches");

const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/;
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const runGit = (root, args) => spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd: fs.realpathSync.native(root), encoding: "utf8", windowsHide: true, timeout: 10000 });

/** The story and the specs found for it (the Design probe's finder): { chain, found, specs: Map(file → source) } */
function findSpecs(store, item, git) {
  const chain = [item];
  const ids = chain.map((one) => one.id);
  const found = specSources(store, chain.map((one) => ({ ...one, level: "story", stage: "todo" })), { punch: true, shared: true, ...(git ? { git } : {}) });
  const specs = new Map(); // the same file read on two branches is checked once
  for (const one of chain) for (const source of found.get(one.id)?.sources || []) if (!source.key.startsWith("card:") && source.ids.some((id) => ids.includes(id)) && !specs.has(source.key)) specs.set(source.key, source);
  return { chain, found, specs };
}

/** The body of the `## <name>` section (up to the next `## `), or null */
const sectionOf = (text, name) => new RegExp(`^## ${name}[^\\S\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m").exec(lf(text))?.[1] ?? null;

/** <hash8>: the first 8 characters of the SHA-256 of the `## Spec values` section, spaces and line breaks folded to one space (value 14) */
const valuesHash = (text) => crypto.createHash("sha256").update((sectionOf(text, "Spec values") ?? "").replace(/\s+/g, " ").trim()).digest("hex").slice(0, 8);

/** The `## Critique` section as { at, count, lines, owner: { hash } | null }, or null without one (value 5) */
function critiqueOf(text) {
  const body = sectionOf(text, "Critique");
  if (body === null) return null;
  const lines = body.split("\n").map((line) => line.trim());
  const heads = lines.map((line) => /^Critic:\s*spec-reviewer\s+\S+\s+at\s+([0-9a-f]{7,40}),\s*(\d+)\s+findings?\b/i.exec(line)).filter(Boolean);
  const own = lines.findIndex((line) => /^Owner:/.test(line));
  const owner = /^Owner:\s*(agreed|recommended answers, unattended)\s+(\S+),\s*values\s+([0-9a-f]{8})(?:,\s*main\s+([0-9a-f]{9,40}))?\s*$/i.exec(lines[own] || "");
  const checked = /^Checked: (\d\d-\d\d) at main ([0-9a-f]{9,40}), \S/i.exec(lines[own + 1] || "");
  return { at: heads.at(-1)?.[1] ?? null, count: heads.reduce((total, one) => total + Number(one[2]), 0), lines: lines.filter((line) => /^-\s+\S/.test(line) && !Ideas.IDEA_START.test(line)).length, ideas: Ideas.answers(lines), owner: owner ? { by: owner[1].toLowerCase() === "agreed" ? "agreed" : "unattended", hash: owner[3].toLowerCase(), day: owner[2], main: owner[4], checked: checked?.[2], checkedDay: checked?.[1] } : null };
}

const isAncestor = (root, commit, ref) => /^[0-9a-f]{7,40}$/i.test(String(commit)) && runGit(root, ["merge-base", "--is-ancestor", commit, ref]).status === 0;

/** The refusal of a `critiqued` line the hook would record: its commit is on its branch and holds its spec file, else null (value 3) */
function critiqueProblem(root, data) {
  if (!SPEC_FILE.test(String(data.spec))) return `critiqued: ${data.spec} is no docs/specs/<name>.md file`;
  const holds = [data.branch, `origin/${data.branch}`].some((ref) => isAncestor(root, data.commit, ref) && runGit(root, ["cat-file", "-e", `${data.commit}:${data.spec}`]).status === 0);
  return holds ? null : `critiqued needs commit ${data.commit} on branch ${data.branch} holding ${data.spec}`;
}

const slugOf = (item) => String(item.title || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || `story-${item.id}`;

/** The one spec file the branch adds to its base, or null (none, several, or unread) */
function onlyNewSpec(store, branch) {
  if (!branch) return null;
  const base = store.config?.branches?.base || "main";
  const from = [remoteBase(base), base].find((ref) => runGit(store.root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).status === 0);
  const added = from && runGit(store.root, ["diff", "--name-only", "--diff-filter=A", `${from}...${branch}`, "--", "docs/specs/"]);
  const files = added?.status === 0 ? added.stdout.split("\n").filter((file) => SPEC_FILE.test(file)) : [];
  return files.length === 1 ? files[0] : null;
}

/** A spec that says it is part of another one, or replaced by it, is not judged (#1189 value 6) */
const SIDE = /^(?:Belongs to|Replaced by) \S/m;

/** The story's specs as committed: [{ key, ref, text }], side specs left out */
function readSpecs(store, specs) {
  return [...specs].map(([key, source]) => {
    if (source.text !== undefined) return { key, ref: source.ref, text: lf(source.text) };
    const shown = runGit(store.root, ["show", `${source.ref}:${key}`]);
    if (shown.status !== 0) throw new Error(`cannot read ${key} on ${source.ref}`);
    return { key, ref: source.ref, text: lf(shown.stdout) };
  }).filter((one) => !SIDE.test(one.text));
}

const factsOf = (store, item) => {
  const refs = [String(item.id), refOf(item.id, store.clone())];
  const facts = Facts.readFacts(store.factsFile).facts;
  return { facts, worked: facts.some((one) => ["tests-written", "built"].includes(one.kind) && refs.includes(String(one.story))) };
};

/** The risky route, or no route stored yet (no card accepted) and the spec says it: a Threat model line or a risky path in Touches */
function riskySpec(store, route, text) {
  if (route) return route === "risky";
  return /^\s*(?:[-*]\s*)?Threat model:/m.test(text)
    || require("./route").riskyHit(require("./stale-specs").touchesFiles(text), store.config, store.root, { settings: true }) !== null;
}

/** Does this story need a spec? Not on the tiny route, not for a kind without tests, not the story ship made for a small fix (#1467) */
const needsSpec = (store, item, route = item.route?.path) => item.by !== "ship" && route !== "tiny" && Cards.needsTests(item, store.config);

/**
 * The first missing step as a line (null: ready) → { line } | { spec } where spec = { key, ref, text, fact, critique } is the spec that passed.
 * `owner: false`: the Owner line and its hash are not asked (the command that writes it); `exempt: false`: no route, kind or work exemption.
 * `sheet: false`: no ready check. `warnings`: its lines that do not stop (#987).
 */
function assess(store, item, { route = item.route?.path, git, owner = true, exempt = true, stale = true, sheet = true, sources, strict = false, grandfather = true, readOnly = false } = {}) {
  if (exempt && !needsSpec(store, item, route)) return { line: null };
  const { facts, worked: begun } = factsOf(store, item), worked = exempt && begun;
  const { found, specs } = sources || findSpecs(store, item, git);
  const not = (what) => ({ line: `#${item.id}: the spec is not ready: ${what}` });
  // a builder's read never stands in for the critic
  const read = readSpecs(store, specs).map((one) => ({ ...one, fact: facts.findLast((fact) => fact.kind === "critiqued" && fact.data?.spec === one.key && fact.data.pass !== "builder"), critique: critiqueOf(one.text) }));
  if (worked && grandfather && !read.some((one) => one.critique)) return { line: null }; // value 11: work that was running when the update landed goes on
  if (!read.length) {
    const mentions = found.get(item.id)?.mentions || [];
    if (mentions.length) return { ...not(mentions.join("\n")), reason: "no-spec" };
    const branch = found.get(item.id)?.branch || branchName(item, store.clone?.(), store.config?.branches?.prefixes, extensionKinds(store.config));
    const unnamed = !specs.size && !found.note && onlyNewSpec(store, found.get(item.id)?.branch);
    if (unnamed) return { ...not(`${unnamed} does not name #${item.id} in its first heading`), reason: "no-spec" };
    return { ...not(`no spec found (commit docs/specs/${slugOf(item)}.md on ${branch})${found.note ? `; ${String(found.note).split("\n")[0]}` : ""}`), reason: "no-spec" };
  }
  const warnings = [], agreedOf = (one) => one.critique?.owner?.hash === valuesHash(one.text);
  let line = null;
  const soft = modeOf(store) === "warn";
  for (const one of read) {
    const { critique, fact, key } = one;
    const critic = fact || (critique?.at && isAncestor(store.root, critique.at, one.ref)); // value 12: the section stands in for the fact in another clone
    let problem = null, reason; // `reason`: the code of the problem, so no reader matches its English
    const count = fact ? Number(fact.data.findings) : critique?.count;
    if (!critic) [problem, reason] = [`no critique (start trickster:spec-reviewer on ${key})`, "no-critic"];
    else if (count > (critique?.lines ?? 0)) problem = `${count - (critique?.lines ?? 0)} of ${count} findings have no line in "## Critique" (one per finding: "- 1: <finding> → Spec value <n>" or "- 1: <finding> → declined: <why>" or "- 1: <finding> → owner: <answer>")`;
    else if (owner && !critique?.owner) [problem, reason] = ['no "Owner: agreed" line (run the Q&A round)', "no-owner"];
    else if (owner && critique.owner.hash !== valuesHash(one.text)) [problem, reason] = [`"## Spec values" changed since the owner agreed (ask once, before and after, then write the new Owner line); ${riskySpec(store, route, one.text) ? "ask the critic to read the change first; " : ""}check the four head lines too`, "values-changed"];
    // an agreed spec is not asked again, so one agreed before the ready check passes (#987)
    const ready = sheet && !agreedOf(one) ? Ready.check(store, { text: one.text, parts: sectionOf(one.text, "Parts"), touches: sectionOf(one.text, "Touches") ?? "", branch: one.ref.replace(/^(refs\/(heads|remotes)\/)?(origin\/)?/, ""), ref: one.ref, file: one.key }) : { stops: [], warns: [] };
    warnings.push(...[...ready.warns, ...(soft ? ready.stops : [])].map((what) => `#${item.id}: ${what}`));
    const stops = soft ? [] : ready.stops;
    if (problem || stops.length) { // the first spec that does not pass is the refusal, named when there are several
      const what = [problem, ...stops].filter(Boolean);
      return { line: what.map((each) => not(read.length > 1 ? `${key}: ${each}` : each).line).join("\n"), warnings, reason, file: key, ...(!worked && what[0].startsWith('"## Spec values"') ? { valuesChanged: true } : {}) };
    }
    const idea = stale && owner && !worked ? (strict ? Ideas.hold(item, critique) : ideaHold(item, critique)) : null; // #946: legacy starts keep their error handling
    line ||= idea || (stale && owner && !worked ? require("./stale-specs").scan(store, item, one, { git, strict, readOnly }).line : null);
  }
  // the spec a command writes on: the first the owner has not agreed yet, so each gets its Owner line in turn
  // shortcut: with two agreed specs --changes and --still-right take the first; pick the stale one when that shows up
  return { spec: read.find((one) => !agreedOf(one)) || read[0], warnings, ...(line ? { line, stale: true } : {}) };
}

const ideaHold = (item, critique) => { try { return Ideas.hold(item, critique); } catch { return null; } };

/** The line of the first missing step (null: ready, or nothing needed); the story, its route and the clone's facts decide */
const notReady = (store, item, options) => assess(store, item, options).line ?? null;

const valuesOf = (text) => (sectionOf(text, "Spec values") ?? "").split(/^(?=\d+\. )/m).map((one) => one.replace(/\s+/g, " ").trim()).filter((one) => /^\d/.test(one));
const REREAD = 3; // values added or changed since the builder's read make it too old

/**
 * #1189 value 5: the line that holds a risky start until the spec was read as its builder, or null. `refinement: never`
 * only warns. Work with a tests-written or built fact goes on; an error never locks a story out.
 */
function readRefusal(store, item, { route = item.route?.path, git } = {}) {
  try {
    if ((route && route !== "risky") || !needsSpec(store, item, route)) return null;
    const { facts, worked } = factsOf(store, item);
    if (worked) return null;
    const unread = readSpecs(store, findSpecs(store, item, git).specs).find((one) => {
      if (!riskySpec(store, route, one.text)) return false;
      const fact = facts.findLast((each) => each.kind === "critiqued" && each.data?.spec === one.key && each.data.pass === "builder");
      const then = fact && runGit(store.root, ["show", `${fact.data.commit}:${one.key}`]);
      if (then?.status !== 0) return true;
      const before = new Set(valuesOf(then.stdout));
      return valuesOf(one.text).filter((value) => !before.has(value)).length >= REREAD;
    });
    if (!unread) return null;
    const line = `#${item.id}: the spec was not read as its builder: start trickster:spec-reviewer on ${unread.key} with the brief line "Pass: builder" (its report ends with pass=builder), then start again`;
    if (modeOf(store, "refinement") !== "never") return line;
    process.stderr.write(`warning: ${line}\n`);
    return null;
  } catch (error) {
    process.stderr.write(`warning: #${item.id}: the builder's read check failed (${String(error.message).split("\n")[0].slice(0, 160)}); work goes on: run trickster doctor\n`);
    return null;
  }
}

/**
 * #1289 part B: why unattended work does not start a risky story, or null. A night run or the ready list starts it when every spec has the
 * owner's own yes (`Owner: agreed`, never the list's mark); by day nothing is held unless `always` (the ready list). Work with a
 * tests-written or built fact goes on; anything unread is held.
 */
function riskyHeld(store, item, { route = item.route?.path, always = false } = {}) {
  if (route !== "risky" || (item.repair && require("../ship/main-red").activeRepair(item))) return null; // #1288: a repair has no spec to say yes to
  const away = require("../lib/workflow-mode").currentMode(store.root, store.config) === "Away";
  const night = require("../lib/switches").nightOn(store.root);
  if (!always && !away && !night) return null;
  try {
    if (factsOf(store, item).worked) return null;
    if (away) return "risky route";
    const specs = readSpecs(store, findSpecs(store, item).specs);
    if (specs.length && specs.every((one) => critiqueOf(one.text)?.owner?.by === "agreed")) return null;
  } catch (error) { process.stderr.write(`warning: #${item.id}: the spec's Owner line was not read (${String(error.message).split("\n")[0].slice(0, 160)})\n`); }
  return "risky: its spec needs your yes";
}

/**
 * #1406 (docs/specs/first-round.md): the line that holds a spec draft, at night (`night`: any unattended time) a build too, until
 * the owner's first round is on the story, or null. An error lets the start pass.
 */
function firstRound(store, item, { night }) {
  if ((item.log || []).some((entry) => entry.type === "decision" && entry.firstRound)) return null;
  if (item.repair && require("../ship/main-red").activeRepair(item)) return null; // #1288: main's red run says what to restore
  try {
    const { facts, worked } = factsOf(store, item);
    if (worked) return null;
    const specs = readSpecs(store, findSpecs(store, item).specs);
    const every = (holds) => specs.length > 0 && specs.every(holds);
    if (every((one) => critiqueOf(one.text)?.owner?.by === "agreed")) return null;
    const refs = [String(item.id), refOf(item.id, store.clone())];
    const read = () => facts.some((one) => ["critiqued", "spec-agreed"].includes(one.kind) && refs.includes(String(one.story)));
    // the day list alone: another clone has no facts, so the critic's section counts
    if (!night && (!needsSpec(store, item) || read() || every((one) => critiqueOf(one.text)))) return null;
  } catch (error) {
    process.stderr.write(`warning: #${item.id}: the first round check failed (${String(error.message).split("\n")[0].slice(0, 160)}); work goes on: run trickster doctor\n`);
    return null;
  }
  return `#${item.id}: no first round: ask 1-3 questions (goal, what you get, what stays out), then: trickster story log ${item.id} --kind decision --first-round --source "<their words; a repair: docs/specs/<x>.md value <n>: <text>>" "<what>"`;
}

/** The clone's active profile knob: `block` (default) or `warn` */
function modeOf(store, knob = "specReady") {
  try { return (store.config?.work ? require("../lib/workflow-mode").profileOf(store.root, store.config)[knob] : "block") || "block"; } catch { return "block"; }
}

/**
 * The refusal line for the five doors, or null: `warn` prints the line with `warning:` in front and goes on. An error inside the check
 * never locks a story out: the work goes on and the line says what to run (value 6).
 */
function specReady(store, item, { route, git } = {}) {
  let line, stale, warnings;
  try { ({ line, stale, warnings = [] } = assess(store, item, { route, git })); } catch (error) {
    process.stderr.write(`warning: #${item.id}: the spec check failed (${String(error.message).split("\n")[0].slice(0, 160)}); work goes on: run trickster doctor, then trickster story spec-ready ${item.id}\n`);
    return null;
  }
  for (const one of warnings) process.stderr.write(`warning: ${one}\n`);
  if (line && modeOf(store, stale ? "staleSpecs" : "specReady") === "warn") { process.stderr.write(`warning: ${line}\n`); return null; }
  return line ?? null;
}

module.exports = { needsSpec, findSpecs, sectionOf, valuesHash, critiqueOf, critiqueProblem, SIDE, assess, notReady, specReady, riskySpec, readRefusal, riskyHeld, firstRound, modeOf, SPEC_FILE };
