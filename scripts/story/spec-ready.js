// Spec ready (story #857): a spec counts as ready only after a critic read it, every finding has an
// answer and the owner agreed. `specReady` answers for every door (card save, card brief, the start of a test-writer, a builder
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

const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/;
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const runGit = (root, args) => spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd: fs.realpathSync.native(root), encoding: "utf8", windowsHide: true, timeout: 10000 });

/** The story, its parents, the specs found for them (the Design probe's finder): { chain, found, specs: Map(file → source) } */
function findSpecs(store, item, git) {
  const all = store.read().items;
  const chain = [];
  for (let one = item; one && !chain.includes(one); one = all.find((other) => other.id === one.parent)) chain.push(one);
  const ids = chain.map((one) => one.id);
  const found = specSources(store, chain.map((one) => ({ ...one, level: "story", stage: "todo" })), { punch: true, ...(git ? { git } : {}) });
  const specs = new Map(); // the same file read on two branches is checked once
  for (const one of chain) for (const source of found.get(one.id)?.sources || []) if (!source.key.startsWith("card:") && ids.includes(source.ids[0]) && !specs.has(source.key)) specs.set(source.key, source);
  // R2 (#1121): the story's own specs first; the parent's agreed spec only when the story has none of its own
  const own = [...specs].filter(([, source]) => source.ids[0] === item.id);
  return { chain, found, specs: own.length ? new Map(own) : specs };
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
  const owner = /^Owner:\s*(?:agreed\s+|recommended answers, unattended\s+)(\S+),\s*values\s+([0-9a-f]{8})(?:,\s*main\s+([0-9a-f]{9,40}))?\s*$/i.exec(lines[own] || "");
  const checked = /^Checked: (\d\d-\d\d) at main ([0-9a-f]{9,40}), \S/i.exec(lines[own + 1] || "");
  return { at: heads.at(-1)?.[1] ?? null, count: heads.reduce((total, one) => total + Number(one[2]), 0), lines: lines.filter((line) => /^-\s+\S/.test(line) && !Ideas.IDEA_START.test(line)).length, ideas: Ideas.answers(lines), owner: owner ? { hash: owner[2].toLowerCase(), day: owner[1], main: owner[3], checked: checked?.[2], checkedDay: checked?.[1] } : null };
}

const isAncestor = (root, commit, ref) => /^[0-9a-f]{7,40}$/i.test(String(commit)) && runGit(root, ["merge-base", "--is-ancestor", commit, ref]).status === 0;

/** The refusal of a `critiqued` line the hook would record: its commit is on its branch and holds its spec file, else null (value 3) */
function critiqueProblem(root, data) {
  if (!SPEC_FILE.test(String(data.spec))) return `critiqued: ${data.spec} is no docs/specs/<name>.md file`;
  const holds = [data.branch, `origin/${data.branch}`].some((ref) => isAncestor(root, data.commit, ref) && runGit(root, ["cat-file", "-e", `${data.commit}:${data.spec}`]).status === 0);
  return holds ? null : `critiqued needs commit ${data.commit} on branch ${data.branch} holding ${data.spec}`;
}

const slugOf = (item) => String(item.title || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || `story-${item.id}`;

/**
 * The first missing step as a line (null: ready) → { line } | { spec } where spec = { key, ref, text, fact, critique } is the spec that passed.
 * `owner: false`: the Owner line and its hash are not asked (the command that writes it); `exempt: false`: no route, kind or work exemption.
 * `sheet: false`: no ready check. `warnings`: its lines that do not stop (#987).
 */
function assess(store, item, { route = item.route?.path, git, owner = true, exempt = true, stale = true, sheet = true } = {}) {
  if (exempt && (route === "tiny" || !Cards.needsTests(item, store.config))) return { line: null };
  const refs = [String(item.id), refOf(item.id, store.clone())];
  const facts = Facts.readFacts(store.factsFile).facts;
  const worked = exempt && facts.some((one) => ["tests-written", "built"].includes(one.kind) && refs.includes(String(one.story)));
  const { found, specs } = findSpecs(store, item, git);
  const not = (what) => ({ line: `#${item.id}: the spec is not ready: ${what}` });
  const read = [...specs].map(([key, source]) => {
    const shown = runGit(store.root, ["show", `${source.ref}:${key}`]);
    if (shown.status !== 0) throw new Error(`cannot read ${key} on ${source.ref}`);
    return { key, ref: source.ref, text: lf(shown.stdout), fact: facts.findLast((one) => one.kind === "critiqued" && one.data?.spec === key) };
  }).map((one) => ({ ...one, critique: critiqueOf(one.text) }));
  if (worked && !read.some((one) => one.critique)) return { line: null }; // value 11: work that was running when the update landed goes on
  if (!read.length) {
    const branch = found.get(item.id)?.branch || branchName(item, store.clone?.(), store.config?.branches?.prefixes, extensionKinds(store.config));
    return not(`no spec found (commit docs/specs/${slugOf(item)}.md on ${branch})${found.note ? `; ${String(found.note).split("\n")[0]}` : ""}`);
  }
  let first = null, warnings = [];
  const soft = modeOf(store) === "warn";
  for (const one of read) {
    const { critique, fact, key } = one;
    const critic = fact || (critique?.at && isAncestor(store.root, critique.at, one.ref)); // value 12: the section stands in for the fact in another clone
    let problem = null;
    const count = fact ? Number(fact.data.findings) : critique?.count;
    if (!critic) problem = `no critique (start trickster:spec-reviewer on ${key})`;
    else if (count > (critique?.lines ?? 0)) problem = `${count - (critique?.lines ?? 0)} of ${count} findings have no line in "## Critique"`;
    else if (owner && !critique?.owner) problem = 'no "Owner: agreed" line (run the Q&A round)';
    else if (owner && critique.owner.hash !== valuesHash(one.text)) problem = '"## Spec values" changed since the owner agreed (ask once, before and after, then write the new Owner line); ask the critic to read the change first';
    // an agreed spec is not asked again, so one agreed before the ready check passes (#987)
    const agreed = critique?.owner?.hash === valuesHash(one.text);
    const ready = sheet && !agreed ? Ready.check(store, { text: one.text, parts: sectionOf(one.text, "Parts"), touches: sectionOf(one.text, "Touches") ?? "", branch: one.ref.replace(/^(refs\/(heads|remotes)\/)?(origin\/)?/, "") }) : { stops: [], warns: [] };
    warnings = [...ready.warns, ...(soft ? ready.stops : [])].map((line) => `#${item.id}: ${line}`);
    const stops = soft ? [] : ready.stops;
    if (!problem && !stops.length) {
      const idea = stale && owner && !worked ? ideaHold(item, critique) : null; // #946: an error here never holds a story
      const compared = stale && owner && !worked && !idea ? require("./stale-specs").scan(store, item, one, { git }) : null;
      const line = idea || compared?.line;
      return { spec: one, warnings, ...(line ? { line, stale: true } : {}) };
    }
    first ||= [problem, ...stops].filter(Boolean);
  }
  return { line: first.map((what) => not(what).line).join("\n"), warnings, ...(!worked && first[0]?.startsWith('"## Spec values"') ? { valuesChanged: true } : {}) };
}

const ideaHold = (item, critique) => { try { return Ideas.hold(item, critique); } catch { return null; } };

/** The line of the first missing step (null: ready, or nothing needed); the story, its route and the clone's facts decide */
const notReady = (store, item, options) => assess(store, item, options).line ?? null;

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

module.exports = { findSpecs, sectionOf, valuesHash, critiqueOf, critiqueProblem, assess, notReady, specReady, modeOf, SPEC_FILE };
