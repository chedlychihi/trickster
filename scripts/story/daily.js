// The daily upkeep (docs/specs/keep-light.md, value 8): once a day by the watcher, also at Batch done and in
// `trickster cleanup`. The archive step moves old texts (archive.js); update backups that lost their backup.json, saved
// versions and expired runs and logs go (cleanup-kinds.js), and finished stories' working pictures (pictures.js), never before the clone's first cleanup nor with `cleanup` off.
// The archive step and each removal run under the update's lock, so no update is making what goes.
// Tests: test/story/light-upkeep.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { context } = require("../ship/context");
const { withLock, writeJson, readJson } = require("../lib/artifacts");
const { broken } = require("../install/backup");
const { openStore } = require("./store");

const knobs = (ctx) => { try { return require("../lib/workflow-mode").profileOf(ctx.root, ctx.config); } catch { return {}; } };

/** `run` under the update's lock → its answer, or null when an update holds it */
function underUpdateLock(ctx, run) {
  const file = path.join(ctx.trust, "update");
  try { return withLock(file, run, { timeoutMs: 0 }); } catch (error) {
    if (error.message.startsWith(file) && / is locked/.test(error.message)) return null;
    throw error;
  }
}

/** The archive step → how many stories went (`dry`: would go); null: an update runs */
function archive(ctx, { dry = false } = {}) {
  const step = () => require("./archive").run(openStore(ctx.root, { config: ctx.config }), { days: knobs(ctx).archiveDays ?? 14, dry });
  return dry ? step() : underUpdateLock(ctx, step);
}

/** Broken update backups removed, each under the update's lock → { removed, kept: [[what, why]] } */
function oldBackups(ctx, { dry }) {
  const out = { removed: 0, kept: [] };
  const found = broken(ctx.state);
  for (const [name, why] of found.kept) out.kept.push([`backup ${name}`, why]);
  for (const name of found.broken) {
    try {
      // read again under the lock: only then does a missing backup.json mean broken
      const went = dry ? true : underUpdateLock(ctx, () => {
        if (!broken(ctx.state).broken.includes(name)) return false;
        fs.rmSync(path.join(ctx.state, "backups", name), { recursive: true, force: true });
        return true;
      });
      if (went) out.removed += 1; else out.kept.push([`backup ${name}`, "an update runs"]);
    } catch (error) { out.kept.push([`backup ${name}`, `not removed: ${error.message}`]); }
  }
  return out;
}

const localDay = (time) => new Date(time).toLocaleDateString("sv-SE");

/** The watcher's run, once a local day; an update in the way leaves the day open → lines to print */
function daily(root, { now = Date.now() } = {}) {
  const ctx = context(root);
  const marker = path.join(ctx.state, "upkeep-day.json");
  if (readJson(marker, {}).day === localDay(now)) return [];
  const moved = archive(ctx);
  if (moved === null) return [];
  const out = moved ? [`Upkeep: ${moved} stories archived`] : [];
  const knob = knobs(ctx).cleanup || "on";
  if (knob !== "off" && fs.existsSync(path.join(ctx.state, "cleanup-ran.json"))) {
    const kinds = require("./cleanup-kinds");
    const removed = [oldBackups(ctx, { dry: false }).removed,
      underUpdateLock(ctx, () => kinds.versions(ctx, require("./worktree-rule").listTrees(ctx.root), { dry: false }).removed + kinds.runs(ctx, { dry: false }).removed)];
    const total = removed.reduce((sum, one) => sum + (one || 0), 0);
    if (total) out.push(`Upkeep: ${total} old backups, versions, runs and logs removed`);
    const pictures = underUpdateLock(ctx, () => require("./pictures").endWorking(openStore(ctx.root, { config: ctx.config }), { now }));
    if (pictures) out.push(`Upkeep: ${pictures} working pictures of finished stories removed`);
    // #1252: the drawing of a merged screen; before the send below, which carries the removal
    try { out.push(...require("./drawings-current").tidyMerged(ctx.root, openStore(ctx.root, { config: ctx.config }), ctx.config.branches.base)); } catch (error) { out.push(`Upkeep: drawings not tidied: ${error.message.split("\n")[0]}`); }
  }
  // slow tests' causes never fail the daily run: a failure is said, not thrown
  const unmeasured = (error) => process.stderr.write(`trickster: slow tests' causes not measured: ${error.message}\n`);
  try { Promise.resolve(require("../lanes/why").startBatch(ctx.root)).catch(unmeasured); } catch (error) { unmeasured(error); }
  // #1252: shelves a ship could not send; never follows `cleanup`
  try { out.push(...require("../ship/drawings").sendWaiting(ctx.root)); } catch (error) { out.push(`Upkeep: drawings not sent: ${error.message.split("\n")[0]}`); }
  writeJson(marker, { day: localDay(now) });
  return out;
}

module.exports = { daily, archive, oldBackups };
