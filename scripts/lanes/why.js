// #916, fast-tests values 5 and 6: one cause, in spec order; Batch done measures three new slow findings.
const path = require("node:path");
const fs = require("node:fs");

const { chooseCause, limitMs } = require("./why-cause");

const historyFile = (ctx) => path.join(ctx.trust, "test-history.json");
const pending = (data) => Object.entries(data?.reported || {})
  .filter(([id, at]) => id.startsWith("slow ") && data.diagnosed?.[id] !== at && data.files?.[id.slice(5)]?.runs?.length)
  .map(([id, at]) => ({ id, at, file: id.slice(5), ms: data.files[id.slice(5)].runs.at(-1).ms || 0 }))
  .sort((a, b) => b.ms - a.ms).slice(0, 3);

async function batchDone(ctx, { limitMs: bound, slot } = {}) {
  if (ctx.config.tests.onFinding !== "story" || !fs.existsSync(historyFile(ctx))) return;
  const { load } = require("./history");
  const { withLock, writeJson } = require("../lib/artifacts");
  const found = withLock(historyFile(ctx), () => {
    const data = load(historyFile(ctx)), chosen = pending(data);
    for (const one of chosen) data.diagnosed[one.id] = one.at; // a second background worker must not measure these too
    if (chosen.length) writeJson(historyFile(ctx), data);
    return chosen;
  });
  const acquire = slot || (() => require("../lib/heavy-slot").acquireHeavy({
    mode: require("../lib/workflow-mode").currentMode(ctx.root, ctx.config), job: "tests why", story: "-", root: ctx.root, heavySlots: ctx.config.heavySlots,
  }));
  for (const one of found) {
    let held, result;
    try {
      held = await acquire();
      result = await require("./why-run").measure(ctx, one.file, { limitMs: bound, held: process.pid });
    } catch (error) { result = { text: `measuring run failed: ${error.message}` }; }
    finally { await held?.release(); }
    try { require("./history").explain(ctx, one, result.text); } catch (error) { process.stderr.write(`tests why: ${one.file}: ${error.message}\n`); }
  }
}

/** A detached worker owns its slots and trace cleanup; the story command has no pipe or promise to wait for. */
function startBatch(root) {
  const ctx = require("../ship/context").context(root);
  if (ctx.config.tests.onFinding !== "story") return;
  let data;
  try { data = JSON.parse(fs.readFileSync(historyFile(ctx), "utf8")); } catch { return; }
  if (!pending(data).length) return;
  const env = require("../lib/own-temp").putBack(require("./environment").scrubEnvironment(process.env, ctx.config.env.pass), process.env); // #920: it outlives us
  delete env.NODE_OPTIONS;
  const child = require("node:child_process").spawn(process.execPath, [__filename, "--batch", ctx.root], {
    cwd: ctx.root, env, detached: true, windowsHide: true, stdio: "ignore",
  });
  child.on("error", () => {});
  child.unref();
}

async function main(args, cwd = process.cwd()) {
  if (args.length !== 2 || args[0] !== "why") { console.error("Usage: trickster tests why <file>"); return 1; }
  const ctx = require("../ship/context").context(cwd);
  const result = await require("./why-run").measure(ctx, args[1]);
  console.log(result.text);
  return result.code;
}

if (require.main === module && process.argv[2] === "--batch") {
  Promise.resolve().then(() => batchDone(require("../ship/context").context(process.argv[3]))).catch(() => undefined);
}

module.exports = { chooseCause, limitMs, batchDone, startBatch, main };
