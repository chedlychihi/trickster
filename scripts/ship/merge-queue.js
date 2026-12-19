// #756 value 3: `trickster merge <pr>` on a held merge lock queues the PR and returns; the running merge takes the queue in
// order after its own PR (and after a refusal). One JSON line of arguments per entry in <git common dir>/trickster/merge-queue
// (this clone only). Tests: test/journeys/merge-pipeline.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git, context } = require("./context");

const fileOf = (root) => path.join(path.resolve(root, git(root, "rev-parse", "--git-common-dir")), "trickster", "merge-queue");

/** The PR's merge arguments are queued once (a PR already queued is not added again) */
function add(root, args) {
  const file = fileOf(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const held = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  if (!held.some((one) => JSON.parse(one)[0] === args[0])) fs.appendFileSync(file, `${JSON.stringify(args)}\n`);
}

/** The first queued arguments, taken out, or null */
function take(root) {
  const file = fileOf(root);
  try {
    const [first, ...rest] = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    if (!first) return null;
    if (rest.length) fs.writeFileSync(file, `${rest.join("\n")}\n`); else fs.unlinkSync(file);
    return JSON.parse(first);
  } catch { return null; }
}

/**
 * Runs `main(args, cwd, cause)`; when it ran the merge itself (not queued, not a train) the queued merges follow, each its own
 * `again(args)` (own lock, gate and refusal). → main's exit code, else the first failing queued one; main's refusal is thrown after the queue
 */
async function around(args, cwd, cause, main, again) {
  let code = 0, failure = null;
  try { code = await main(args, cwd, cause); } catch (error) { failure = error; }
  if (cause.queued === undefined && args[0] !== "--train") {
    const root = context(cwd).root;
    for (let next = take(root); next; next = take(root)) {
      try { const got = await again(next); if (got && !code) code = got; } catch (error) { console.error(`queued merge ${next[0]}: ${error.message}`); code = code || 1; }
    }
  }
  if (failure) throw failure;
  return code;
}

module.exports = { add, take, around };
