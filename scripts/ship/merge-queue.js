// #756 value 3: `trickster merge <pr>` on a held merge lock queues the PR and returns; the running merge takes the queue in
// order after its own PR (and after a refusal). One file per entry in <git common dir>/trickster/merge-queue/ (this clone only):
// `<time>-<pr>.json` = { args, by, head, own }, `head` the PR head asked for (#1512: the queued run merges no other), `own` the head of trickster's own start (#1289), `by` the agent that asked (null: the main conversation), so the queued run is judged as its
// caller, never as the main conversation; `session` the session that asked, told when the queued run is refused. A file is taken by renaming it (two runs never take the same). Tests: merge-pipeline.
const fs = require("node:fs");
const path = require("node:path");
const { git, context } = require("./context");

const dirOf = (root) => path.join(path.resolve(root, git(root, "rev-parse", "--git-common-dir")), "trickster", "merge-queue");
const entries = (dir) => { try { return fs.readdirSync(dir).filter((name) => /^\d+-\d+\.json$/.test(name)).sort(); } catch { return []; } };
const has = (root, pr) => entries(dirOf(root)).some((name) => name.endsWith(`-${pr}.json`));

/** One entry per PR, with the agent and the session that asked. Who may replace it (#1289): a later main-conversation ask
 * (`--auto` never a plain one); trickster's own start only an agent's `--auto` entry; an agent nothing. The same caller
 * asking again moves the entry to the new head (#1512); → the line for another caller whose ask changed nothing */
function add(root, args, by = null, session = null, own = null, head = null) {
  const dir = dirOf(root);
  fs.mkdirSync(dir, { recursive: true });
  const queued = entries(dir).find((name) => name.endsWith(`-${args[0]}.json`));
  if (queued) {
    let old;
    try { old = JSON.parse(fs.readFileSync(path.join(dir, queued), "utf8")); } catch { return; } // being taken
    const auto = (list) => list.includes("--auto");
    if (!(own ? old.by && auto(old.args) : !by && (!auto(args) || auto(old.args)))) { // only a plain ask moves a plain entry's head
      if ((old.by || null) !== (by || null) || (auto(args) && !auto(old.args))) return `PR #${args[0]} is already queued by ${old.by || "the main conversation"} at ${String(old.head || "no head").slice(0, 7)}: your ask changed nothing`;
      ({ args, session = null, own = null } = old); // the entry stays as it was, at the new head
    }
  }
  const tmp = path.join(dir, `new.${process.pid}.${Date.now()}.tmp`); // written whole, then renamed in: a take never sees half an entry
  fs.writeFileSync(tmp, JSON.stringify({ args, by, ...(head ? { head } : {}), ...(session ? { session } : {}), ...(own ? { own } : {}) }));
  fs.renameSync(tmp, path.join(dir, queued || `${String(Date.now()).padStart(15, "0")}-${args[0]}.json`));
}

/** The first queued { args, by, head, session, own }, taken out, or null */
function take(root) {
  const dir = dirOf(root);
  for (const name of entries(dir)) {
    const mine = path.join(dir, `${name}.${process.pid}.taken`);
    try { fs.renameSync(path.join(dir, name), mine); } catch { continue; } // another run took it
    try { return JSON.parse(fs.readFileSync(mine, "utf8")); } catch { return null; } finally { fs.rmSync(mine, { force: true }); }
  }
  return null;
}

/** The refusal into the log of the start at `head` (#1289), and one line in the asking session's queue, shown after its next tool
 * call (agents-status.js); never breaks the queue */
function tell(root, session, pr, reason, head) {
  require("./own-start").note(root, pr, head, String(reason).split(/\r?\n/)[0]);
  if (!session) return;
  try {
    const file = require("../hooks/agents-status-lib").queueOf(require("../lib/main-checkout").stateDir(root), session);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(`PR ${pr} is not merged: ${String(reason).split(/\r?\n/)[0]}`)}\n`);
  } catch (error) { console.error(`queued merge ${pr}: its session was not told: ${error.message}`); }
}

/**
 * Runs `main(args, cwd, cause)`; when it ran the merge itself (not queued, not refused by the lock) the queued merges follow, each its own
 * `again(args, session, own)` (own lock, gate and refusal), run as the agent that queued it. A merge that queues itself again ends the loop.
 * → main's exit code, else the first failing queued one; main's refusal is thrown after the queue
 */
async function around(args, cwd, cause, main, again) {
  let code = 0, failure = null;
  try { code = await main(args, cwd, cause); } catch (error) { failure = error; }
  // every refusal of a run whose log a `merge refused` row reads, also one before the lock
  const handOwner = args.includes("--auto") && failure?.owner && !failure.risky; // a `--auto` typed by hand: the same head is not started again
  if ((cause.at || cause.fromQueue || handOwner) && failure && !failure.holder) require("./own-start").waits(context(cwd).root, args[0], cause.at || cause.head, failure.owner);
  if (cause.fromQueue && failure && !failure.holder) tell(context(cwd).root, cause.session, args[0], failure.message, cause.at || cause.head);
  if (cause.queued === undefined && !failure?.holder) { // a run refused by a held lock takes nothing
    const root = context(cwd).root, mark = process.env.TRICKSTER_AGENT;
    for (let next = take(root); next; next = take(root)) {
      if (next.by) process.env.TRICKSTER_AGENT = next.by; else delete process.env.TRICKSTER_AGENT;
      try { const got = await again(next.args, next.session || null, next.own || null, next.head || null); if (got && !code) code = got; } catch (error) { console.error(`queued merge ${next.args[0]}: ${error.message}`); code = code || 1; } finally {
        if (mark === undefined) delete process.env.TRICKSTER_AGENT; else process.env.TRICKSTER_AGENT = mark;
      }
      if (has(root, next.args[0])) break; // it queued itself again: the lock is held by someone else
    }
  }
  if (failure) throw failure;
  return code;
}

module.exports = { add, take, around };
