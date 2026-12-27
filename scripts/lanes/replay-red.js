// Replay a red lane on the merge base (#837): the lane's failed files run once on the merge
// base in a temp worktree; the same failing files there pass the lane with a note, anything else keeps it red.
const { withBase } = require("./base-worktree");
const { mergeBase } = require("./plan");
const { subset } = require("./cache");
const { runLane } = require("./runner");
const { shortTempEnv } = require("./short-temp");
const { scrub } = require("../checks/secrets");

const FILES_MAX = 50;
/** { head, paths } of `<runner> --test [flags] <paths>`; null for any other command (a plain script) */
const nodeParts = (command) => { const found = /^(.*? --test(?: --\S+)*) (\S.*)$/.exec(command); return found ? { head: found[1], paths: found[2].split(" ") } : null; };
const plain = (text) => scrub(String(text)).replace(/[^\P{C}]/gu, "?").slice(0, 200); // text from code under test is data
const inconclusive = (why) => ({ verdict: "inconclusive", why });

/** The failing files of a red result when its list of them is complete, else null (also #1283: what a collect may excuse) */
function completeRed(lane, result) {
  const parts = nodeParts(lane.command), failed = result.failed;
  const files = (failed || []).map((one) => one.file);
  return parts && !result.reason && !result.error && typeof result.code === "number" && failed?.whole === true && files.length
    && files.every((file) => parts.paths.includes(file)) ? files : null;
}

/** { verdict: "redOnBase" | "red" | "inconclusive", sha, files, why } for one red lane result; `run` is the lane runner */
async function replayRed(ctx, lane, result, { base, run = runLane, env = process.env, signal } = {}) {
  const parts = nodeParts(lane.command), files = completeRed(lane, result);
  if (!files) return inconclusive("no complete list of failing files");
  let sha;
  try { sha = mergeBase(ctx.root, base).trim(); } catch { return inconclusive("replay failed to start"); }
  let replay;
  try {
    replay = await withBase(ctx, base, (dir) => run(dir, lane, { trust: ctx.trust, pass: ctx.config.env.pass, env, signal, reuse: () => subset(lane, parts, files) }),
      { commit: sha, prefix: "trickster-replay-", label: "replay" });
  } catch { return inconclusive("replay failed to start"); }
  if (replay.reason === "timeout") return inconclusive("timeout");
  if (replay.status === "green") return { verdict: "red", sha, files, why: "green on main" };
  if (replay.status !== "red" || replay.reason || replay.error || replay.failed?.whole !== true || !replay.failed.length) return inconclusive("no complete list of failing files");
  const there = new Set(replay.failed.map((one) => one.file));
  const only = files.filter((file) => !there.has(file));
  return only.length ? { verdict: "red", sha, files: only, why: "red on the PR only" } : { verdict: "redOnBase", sha, files };
}

/** After all lanes: each red lane is replayed one after another; a pass becomes `skipped` in the run record, ctx.redOnBase holds the evidence */
async function replayReds(ctx, run, plan, { base, signal, sha, dirty, full } = {}) {
  ctx.redOnBase = [];
  // an unrun lane (failFast, a custom local check) means the run is not whole: a replay pass must never make it green
  if (ctx.config.check?.replayRedOnBase === false || run.record.lanes.some((one) => one.status === "unrun")) return;
  if (!run.record.lanes.some((one) => one.status === "red")) return; // a green check starts no git for this
  // #952: a comparison needs two different things: the full check compares with nothing; a clean tree on the merge base is main itself
  let alone = "";
  if (full) alone = "red, the full check compares with nothing";
  else if (sha && !dirty) { try { if (mergeBase(ctx.root, base).trim() === sha) alone = "red on main itself"; } catch (error) { console.log(`merge base not found: ${plain(error.message)}`); } }
  if (alone) { ctx.redAlone = true; for (const [index, item] of run.record.lanes.entries()) if (item.status === "red") console.log(`${plan.lanes[index].name}: ${alone}`); return; }
  const env = shortTempEnv(process.env, { enabled: ctx.config.runtime.shortTemp });
  for (const [index, item] of run.record.lanes.entries()) {
    if (item.status !== "red" || signal?.aborted) continue;
    const lane = plan.lanes[index], out = await replayRed(ctx, lane, item, { base, env, signal });
    if (out.verdict === "inconclusive") console.log(`${lane.name}: replay on main inconclusive (${out.why})`);
    else if (out.verdict === "red") console.log(`${lane.name}: ${out.why}: ${out.files.slice(0, 5).map(plain).join(", ")}`);
    else {
      console.log(`${lane.name}: already red on main (base ${out.sha.slice(0, 9)})`);
      ctx.redOnBase.push({ lane: plain(lane.name), sha: out.sha, files: out.files.slice(0, FILES_MAX).map(plain) });
      run.end(index, { status: "skipped", reason: `already red on main (${out.sha.slice(0, 9)})` });
    }
  }
}

/** The PR status description of a run that passed lanes red on main (ship and check post it); undefined: the default text */
const postNote = (ctx) => (ctx.redOnBase?.length
  ? `Local checks passed; already red on main: ${ctx.redOnBase.map((one) => `${one.lane} (base ${one.sha.slice(0, 9)})`).join(", ")}` : undefined);

module.exports = { replayRed, replayReds, completeRed, nodeParts, postNote };
