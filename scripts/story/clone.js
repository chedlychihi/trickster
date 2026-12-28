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
 * The story a PR names: its branch `<prefix>/<clone>-<n>-…`, else its title `<clone>-<n>: …` or `[<clone>-<n>] …`, a `type:` title `… (<clone>-<n>)`;
 * null without one (a bare "#12" in a title is as often an issue as a story)
 */
function refIn({ title, branch } = {}) {
  const text = String(title ?? "").trim();
  const found = /^[\w.-]+\/([a-z])-(\d+)(?:-|$)/.exec(String(branch ?? "")) || /^\[?([a-z])-(\d+)(?:\]|:)/.exec(text) || (isTyped(text) && TAIL.exec(text));
  return found ? { clone: found[1], id: Number(found[2]) } : null;
}

const slug = (title) => String(title).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 40).replace(/-$/, "");

/** The branch of a story: <kind, else the kind it behaves as (kinds: the project's own), else first prefix>/<ref>-<slug> */
function branchName(item, clone, prefixes = ["feature", "fix", "chore", "docs"], kinds = []) {
  const prefix = [item.kind, likeOf(item.kind, kinds)].find((one) => prefixes.includes(one)) || prefixes[0];
  return `${prefix}/${refOf(item.id, clone)}-${slug(item.title)}`;
}

/** A `type: x` or `type(scope): x` title, as a project's title check asks: its ref stands at the end */
const isTyped = (title) => /^[a-z]+(\([^()]*\))?: \S/.test(String(title));
const TAIL = / \(([a-z])-(\d+)\)$/;

/** The PR title of a story: "<ref>: <title>", a type: title "<title> (<ref>)"; one that has its ref already stays */
function prTitle(item, clone) {
  const ref = refOf(item.id, clone), title = String(item.title);
  if (isTyped(title)) return title.endsWith(` (${ref})`) ? title : `${title} (${ref})`;
  return title.startsWith(`${ref}:`) ? title : `${ref}: ${title}`;
}

/** The title of a strict project that has no type: "chore: <title> (<ref>)", at most 100 characters */
const choreTitle = (title, ref) => `${`chore: ${title.charAt(0).toLowerCase()}${title.slice(1)}`.slice(0, 97 - ref.length).trimEnd()} (${ref})`;

/** #1345: ship's title under the project's commit rule: one it refuses becomes choreTitle's; a type: title stays */
function ruledTitle(root, title, ref) {
  if (isTyped(title)) return title;
  const main = require("../lib/main-checkout").mainCheckout(root) || root;
  return require("../lib/commit-words").unseen(main, { subject: title }).strict ? choreTitle(titleWithoutRef(title), ref) : title;
}

/** A PR title without its ref ("a-7: Cart" → "Cart", "feat: cart (a-7)" → "feat: cart") */
const titleWithoutRef = (title) => {
  const text = String(title ?? "").replace(/^\[?[a-z]-\d+(?:\]|:)\s*/, "").trim();
  return isTyped(text) ? text.replace(TAIL, "") : text;
};

module.exports = { CLONE_FILE, isClone, cloneIdOf, setCloneId, refOf, parseRef, refIn, branchName, slug, isTyped, prTitle, choreTitle, ruledTitle, titleWithoutRef };
