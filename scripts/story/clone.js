// The clone's letter and story refs (spec Flow 5, "Two clones"): story ids are local counters; outside the clone (PR
// titles, branch names, facts) a story is `<clone>-<n>` (a-7), so two clones adding a story offline never collide and
// each watcher reads the right story. The letter lives in <state>/clone.json, never in the committed config.
// Tests: test/story/phase3-stories.test.js, test/unit/two-clones.test.js.
const path = require("node:path");
const { readJson, writeJson } = require("../lib/artifacts");
const { likeOf } = require("./stages");

const CLONE_FILE = "clone.json";
const isClone = (value) => typeof value === "string" && /^[a-z]$/.test(value);

/** This clone's letter, null when none is set yet */
// a missing state folder (no git yet, #697) has no clone letter
const cloneIdOf = (stateDir) => { const value = stateDir && readJson(path.join(stateDir, CLONE_FILE), {})?.cloneId; return isClone(value) ? value : null; };

/** Sets the letter once; another letter than the one set is refused (the refs in the facts and PRs would break) */
function setCloneId(stateDir, letter) {
  if (!isClone(letter)) return { status: 400, error: "A clone's id is one lowercase letter (a, b, …)" };
  const known = cloneIdOf(stateDir);
  if (known && known !== letter) return { status: 409, error: `This clone is ${known}: its stories, facts and PRs carry ${known}-<n>` };
  if (!known) writeJson(path.join(stateDir, CLONE_FILE), { cloneId: letter });
  return { status: 200, cloneId: letter };
}

/** A local story's ref outside the clone: "a-7" (no letter set: "7") */
const refOf = (id, clone) => (clone ? `${clone}-${id}` : String(id));

/** { clone, id } of "a-7" or "7"; null for anything else */
function parseRef(text) {
  const found = /^(?:([a-z])-)?(\d+)$/.exec(String(text ?? "").trim());
  return found ? { clone: found[1] || null, id: Number(found[2]) } : null;
}

/**
 * The story a PR names: its branch `<prefix>/<clone>-<n>-…`, else its title `<clone>-<n>: …` or `[<clone>-<n>] …`;
 * null without one (a bare "#12" in a title is as often an issue as a story)
 */
function refIn({ title, branch } = {}) {
  const found = /^[\w.-]+\/([a-z])-(\d+)(?:-|$)/.exec(String(branch ?? "")) || /^\[?([a-z])-(\d+)(?:\]|:)/.exec(String(title ?? "").trim());
  return found ? { clone: found[1], id: Number(found[2]) } : null;
}

const slug = (title) => String(title).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 40).replace(/-$/, "");

/** The branch of a story: <kind, else the kind it behaves as (kinds: the project's own), else first prefix>/<ref>-<slug> */
function branchName(item, clone, prefixes = ["feature", "fix", "chore", "docs"], kinds = []) {
  const prefix = [item.kind, likeOf(item.kind, kinds)].find((one) => prefixes.includes(one)) || prefixes[0];
  return `${prefix}/${refOf(item.id, clone)}-${slug(item.title)}`;
}

/** The PR title of a story: "<ref>: <title>" */
const prTitle = (item, clone) => `${refOf(item.id, clone)}: ${item.title}`;

/** A PR title without its ref ("a-7: Cart" → "Cart") */
const titleWithoutRef = (title) => String(title ?? "").replace(/^\[?[a-z]-\d+(?:\]|:)\s*/, "").trim();

module.exports = { CLONE_FILE, isClone, cloneIdOf, setCloneId, refOf, parseRef, refIn, branchName, slug, prTitle, titleWithoutRef };
