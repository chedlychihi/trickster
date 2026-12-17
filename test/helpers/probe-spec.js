// The design probe's shared fixture (docs/specs/design-probe.md, Test plan and Test-writer notes, story #675): a spec text
// naming a story, committed on a branch of the temp project only (never in a checkout), and a complete job card for it.
// `card save` of a feature story reads the spec from that branch (value 12(b)); the default spec is v3 with a valid
// section, so old card-save tests call `withProbeSpec` to keep their feature card savable.
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, tryGit } = require("./project");

const LABELS = ["Uncovered", "General form", "Wins", "Cost", "Changeability"];
const ANSWERS = ["a docs-only spec: Spec value 3", "a section and a line per stage; reuses specSources", "no new file type needed", "no new CI minutes at all", "the one place is PROBE_LABELS"];
const CARD_SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];

/** The `## Design probe` section: the five labelled lines; `answers` replaces the default text of each label in order */
const sectionOf = (answers = ANSWERS) => ["## Design probe", ...LABELS.map((label, at) => `${label}: ${answers[at]}`)].join("\n");

/** A spec in the v3 heading order. mark: its template mark (null: none), at line `markAt`; section: the probe section's
 * text (null: none); `bom` and `crlf` change the bytes; `heading`: the first line's text after "# " (names the story) */
function specText(id, { mark = "spec", markAt = 1, section = null, bom = false, crlf = false, heading } = {}) {
  const first = heading || `Probe fixture é: a change (story #${id})`;
  const lines = [`# ${first}`, "", "## Spec values", "", "1. A value.", "", "## Touches", "", "- `src/cart.js`", "", "## Alternatives and non-goals", "", "- none", "",
    ...(section ? [section, ""] : []), "## Rollout", "", "None.", "", "## Contract", "", "None.", "", "## Test plan", "", "1. A test.", "", "## Status", "", "Draft.", ""];
  if (mark) lines.splice(markAt - 1, 0, `<!-- template: ${mark} -->`);
  const text = lines.join("\n");
  return (bom ? "﻿" : "") + (crlf ? text.replace(/\n/g, "\r\n") : text);
}

// Spec template v4 (docs/specs/spec-use-cases.md, #896): the sections in order as [heading, body]; `parts` replaces a body (null: drops the section)
const CASES = ["- A developer wants a spec when starting a feature → Spec value 1", "- A teammate wants the same spec when working from another clone → Spec value 1", "- An owner wants a dashboard view when reviewing → Not included"].join("\n");
const JOURNEYS = ["First and daily:", "- 1. Draft the spec 2. Answer round 1 → test: spec-flow", "Failure and recovery:", "- 1. The lint refuses 2. Fix the line → test: spec-flow",
  "Another person or machine: none: same as First and daily above", "Leaving and off: none: nothing is created at run time"].join("\n");
function v4Parts(parts = {}) {
  const body = { "Use cases": CASES, "User journeys": JOURNEYS, "Spec values": "1. A value.", Touches: "- `src/cart.js`", "Alternatives and non-goals": "- none", "Design probe": sectionOf().split("\n").slice(1).join("\n"),
    Rollout: "None.", Contract: "None.", "Test plan": "Journey spec-flow (`test/unit/x.test.js`):\n  1. A step.", Status: "Draft.", ...parts };
  return ["Use cases", "User journeys", "Spec values", "Touches", "Alternatives and non-goals", "Design probe", "Rollout", "Contract", "Test plan", "Status"].filter((name) => body[name] !== null).map((name) => [name, body[name]]);
}
/** A valid spec v4 text naming story `id`; `head`: the head lines after the title; `parts`: see v4Parts; `mark`: line 1 */
function v4Text(id, { mark = "spec v4", head = "Not included: a dashboard view", parts, sections = v4Parts(parts) } = {}) {
  return [...(mark ? [`<!-- template: ${mark} -->`] : []), `# Probe fixture é: a change (story #${id})`, "", head, "", ...sections.flatMap(([name, text]) => [`## ${name}`, "", text, ""])].join("\n");
}

/** `docs/specs/<file>` with `text` (a `## Critique` section added when it has none, unless `ready: false`) committed on `branch` of the project p (made from main when new), in a temporary
 * worktree that is removed again: the checkouts never hold it. → { branch, file } */
function commitSpec(p, id, { branch = `feature/${id}-probe`, file = "probe-fixture.md", text = v4Text(id), ready = true } = {}) { // default: a valid v4 spec (old marks pass only from the base)
  // specSources reads the base branch of the config (default dev, which a temp project lacks): it must exist
  const base = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8")).branches?.base || "dev";
  if (tryGit(p.main, "rev-parse", "--verify", "-q", `refs/heads/${base}`).status !== 0) gitIn(p.main, "branch", base, "main");
  const exists = tryGit(p.main, "rev-parse", "--verify", "-q", `refs/heads/${branch}`).status === 0;
  // a branch another worktree holds (an old test's feature/x) takes the commit there: only that checkout gets the file
  const held = [...gitIn(p.main, "-c", "core.quotepath=off", "worktree", "list", "--porcelain").matchAll(/^worktree (.+)\nHEAD .+\nbranch refs\/heads\/(.+)$/gm)].find((one) => one[2] === branch)?.[1];
  const dir = held || path.join(p.dir, `spec-wt ${id} é ${Date.now()}`);
  if (!held) gitIn(p.main, "worktree", "add", "-q", ...(exists ? [dir, branch] : ["-b", branch, dir, "main"]));
  try {
    const target = path.join(dir, "docs", "specs", file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, ready ? require("./spec-ready").withCritique(text, gitIn(p.main, "rev-parse", "main").trim().slice(0, 9)) : text); // #857: a ready spec (critique section at main's head, Owner line)
    gitIn(dir, "add", "--", `docs/specs/${file}`);
    if (tryGit(dir, "diff", "--cached", "--quiet").status !== 0) gitIn(dir, "commit", "-q", "-m", `Spec ${file}`); // the same spec twice: one commit
  } finally {
    if (!held) tryGit(p.main, "worktree", "remove", "--force", dir);
    if (!held) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in the temp project */ }
  }
  return { branch, file: `docs/specs/${file}` };
}

/** A complete card file (every section; Files as backticked bullets; `extra` appended); → its path */
function cardFile(p, name = "probe-card", { files = ["src/cart.js"], extra = "" } = {}) {
  const file = path.join(p.dir, `${name}.md`);
  fs.writeFileSync(file, [`## Files\n${files.map((one) => `- \`${one}\``).join("\n")}\n`, "## Build\n- The change\n", ...CARD_SECTIONS.map((section) => `## ${section}\n- text for ${section} é\n`), extra].join("\n"));
  return file;
}

/** The old card-save tests' one line: story `id`'s exempt spec is committed on its branch, then its card file is returned */
function withProbeSpec(p, id, { card = cardFile(p), ...options } = {}) {
  commitSpec(p, id, options);
  return card;
}

module.exports = { v4Text, v4Parts, LABELS, ANSWERS, sectionOf, specText, commitSpec, cardFile, withProbeSpec };
