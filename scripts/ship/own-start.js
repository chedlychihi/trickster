// The proof that trickster itself started a `merge <pr> --auto` (#1289 part A, docs/specs/risky-by-itself.md): its process
// id and PR stand in a merge-state.json `starts` row, written under the lock the child waits for. Such a merge counts as the
// main conversation's for a risky PR, at the head of that row only. Anything unread is an agent. The row also follows the
// merge's own pushes and keeps the `held: risky` mark of a by-day refusal. Tests: test/merge/own-start.test.js.
const fs = require("node:fs");
const { change, read, logOf } = require("../story/steps-merge");
const { stateDir } = require("../lib/main-checkout");

const dirOf = (ctx) => stateDir(ctx.root, { config: ctx.config });
const rowsOf = (state) => Object.entries(state.starts || {});

/** The head of this process's own start, the row used up so a reused process id proves nothing; else null */
function proof(ctx, pr) {
  try {
    return change(dirOf(ctx), (state) => {
      const row = rowsOf(state).map(([, one]) => one).find((one) => one.pid === process.pid && one.pr === pr && !one.used);
      if (!row) return null;
      row.used = true;
      return row.head || null;
    });
  } catch { return null; }
}

/** After the arguments are read: `ownStart` is the head this run is trickster's own for. A queued run is own by its entry only */
function begin(ctx, pr, auto, cause) {
  const mine = auto && process.env.TRICKSTER_AGENT === "auto-merge";
  ctx.ownStart = cause.fromQueue ? cause.own || null : mine ? proof(ctx, Number(pr)) : null;
  Object.assign(ctx, { ownPr: Number(pr), ownCause: cause });
  cause.at = ctx.ownStart;
}

/** The first PR read, before any push of this merge: a head that moved since the start is an agent's ask */
function seen(ctx, pr) {
  if (ctx.ownStart && String(pr.headRefOid).toLowerCase() !== ctx.ownStart.toLowerCase()) ctx.ownStart = ctx.ownCause.at = null;
}

/** `fn(row)` on this run's own row, at the head it is at now */
function onRow(ctx, fn) {
  if (!ctx.ownStart) return;
  try {
    change(dirOf(ctx), (state) => {
      const found = rowsOf(state).find(([, one]) => one.pr === ctx.ownPr && one.head === ctx.ownCause.at);
      if (found) fn(found[1]);
    });
  } catch (error) { console.error(`merge start not noted: ${String(error.message).split("\n")[0]}`); }
}

/** The merge pushed `head` itself (the base merged in, the Version commit): the row follows it */
function moved(ctx, head) {
  onRow(ctx, (row) => { row.from ||= row.head; row.head = head; }); // `from`: where it started, for the board (#1412)
  if (ctx.ownStart) ctx.ownCause.at = head;
}

/** A by-day risky refusal: the start is made once more when the switches allow it; a row made that way is never marked */
const mark = (ctx) => onRow(ctx, (row) => { if (!row.again) row.held = "risky"; });

/** Whether the refusal of the start of `pr` at `head` waits for the owner: its row then offers no command */
function waits(root, pr, head, owner) {
  try {
    change(dirOf({ root }), (state) => {
      const found = rowsOf(state).find(([, one]) => one.pr === Number(pr) && one.head === head);
      if (found) found[1].owner = Boolean(owner);
    });
  } catch (error) { console.error(`merge refusal not noted: ${String(error.message).split("\n")[0]}`); }
}

/** A queued run's refusal, written into the log its start row reads */
function note(root, pr, head, line) {
  try {
    const dir = dirOf({ root });
    const found = rowsOf(read(dir)).find(([, one]) => one.pr === Number(pr) && one.head === head);
    if (found) fs.appendFileSync(logOf(dir, found[0]), `trickster: ${line}\n`);
  } catch (error) { console.error(`queued merge ${pr}: its refusal was not logged: ${error.message}`); }
}

module.exports = { begin, seen, moved, mark, waits, note };
