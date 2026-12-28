// Shared fixture of the stale-specs tests (docs/features/reviews-and-building.md, story #894): story #1 (a Fix on feature/x, checked out in
// the project's worktree) whose agreed spec names `src/cart.js` and `src/pay/**`, and merges landed on the base branch `dev` after it.
// Built on #857's readySpec (test/helpers/spec-ready.js), whose Owner line has no `main <sha9>` part: the legacy line, pinned to the merge base.
const fs = require("node:fs");
const path = require("node:path");
const { inbox, story } = require("./inbox-work");
const { readySpec, hash8, VALUES } = require("./spec-ready");

const FILES = "**Files and callers**: `src/cart.js`, `src/pay/**`.";
const SPEC = "docs/specs/ready-1.md";

/** The project: story 1 and `stories`; p.spec the committed spec; p.again(options) commits it again (same branch, same critic commit) */
function scene(t, { stories = [], config = {}, ...rest } = {}) {
  const p = inbox(t, [story(1, { kind: "fix", link: { branch: "feature/x" } }), ...stories], { config });
  p.again = (options = {}) => readySpec(p, 1, { branch: "feature/x", at: p.spec?.at, parts: { Touches: FILES }, ...rest, ...options });
  p.spec = p.again();
  return p;
}

/** A merge `Merge pull request #<pr> from owner/feature/<id>-…` on `dev` that writes `files` ({ path: text }); the branch of the story stays behind */
function land(p, { id, pr, files = { "lib/unrelated/a.js": "nothing" } }) {
  const tree = path.join(p.dir, "dev tree é");
  if (!fs.existsSync(tree)) p.git("worktree", "add", "-q", tree, "dev");
  const g = (...args) => p.git("-C", tree, ...args);
  const topic = `feature/${id}-other-${pr}`;
  g("switch", "-q", "-c", topic);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(tree, name)), { recursive: true });
    fs.writeFileSync(path.join(tree, name), `${text}\n`);
    g("add", "--", name);
  }
  g("commit", "-q", "-m", `Story ${id} work`);
  g("switch", "-q", "dev");
  g("merge", "-q", "--no-ff", "-m", `Merge pull request #${pr} from owner/${topic}`, topic);
}

/** `trickster story spec-ready 1 …` → { status, text } (stdout and stderr together); env: extra variables */
const ready = (p, args = [], env = {}) => { const done = p.cli(["spec-ready", "1", ...args], env); return { status: done.status, text: `${done.stdout}${done.stderr}`, stdout: done.stdout }; };

/** What a refusal must leave alone: the branch head, the spec file as it lies, the facts */
const snap = (p) => [p.git("-C", p.wt, "rev-parse", "HEAD").trim(), fs.readFileSync(path.join(p.wt, ...SPEC.split("/")), "utf8"), p.facts()];
const specFile = (p) => fs.readFileSync(path.join(p.wt, ...SPEC.split("/")), "utf8");

const STALE = /\(#1\): the spec is stale: (\d+) merges since \d\d-\d\d touch its area: /;

module.exports = { scene, land, ready, snap, specFile, hash8, VALUES, FILES, SPEC, STALE };
