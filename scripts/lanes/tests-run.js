// #1260 (docs/specs/pc-stays-usable.md, value 5): `trickster tests run <test file>… [--name "<words>"]…` runs named test
// files through an approved lane, under the memory limit. No heavy slot, no lane lock: the run only counts in the total.
// Exit 0 green, 1 failed, 2 no test ran, 4 stopped.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { context, source } = require("../ship/context");
const { testLane } = require("./test-files");
const { pathProblem, approveLine } = require("./approval");
const { allLanes } = require("./plan");
const { runLane } = require("./runner");
const { shortTempEnv } = require("./short-temp");
const { appendRun } = require("../lib/runs");

const MOST = 20;
const USE = `tests run <test file>… [--name "<words>"]…: 1 to ${MOST} files under test/, no other flag`;
const SYSTEM = { win32: "Windows", linux: "Linux", darwin: "macOS" };

function parse(args) {
  const files = [], names = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--name") {
      const words = args[i += 1];
      if (!words || words.startsWith("-")) throw new Error(`--name needs words: ${USE}`);
      names.push(words);
    } else if (args[i].startsWith("-")) throw new Error(`unknown flag ${args[i]}: ${USE}`);
    else files.push(args[i]);
  }
  if (!files.length || files.length > MOST) throw new Error(USE);
  return { files, names };
}

/** Plain words as a pattern; `/` too, so node never reads them as /a regular expression/ */
const literal = (words) => words.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");

/** The lane testLane picks, for these files (from the command's folder) */
function prepare(args, cwd) {
  const { files, names } = parse(args);
  const ctx = context(cwd);
  const root = fs.realpathSync.native(ctx.root), from = fs.realpathSync.native(cwd);
  // the folder is resolved, the file is not: a link on its path must still be seen
  const inside = files.map((file) => path.relative(root, path.resolve(from, file)).replace(/\\/g, "/"));
  for (const [i, file] of inside.entries()) {
    const problem = pathProblem(root, file, null, true);
    if (problem) throw new Error(`${files[i]}: ${problem}`);
  }
  const pass = ctx.config.env.pass;
  let lane;
  try { lane = testLane(root, allLanes(ctx.config), inside, { trust: ctx.trust, pass, untracked: true }); } catch (error) {
    const name = /^Lane (.+?): unapproved/.exec(error.message)?.[1];
    throw name ? new Error(`${error.message.trim()}; the owner approves it in this clone: ${approveLine(name, root)}`) : error;
  }
  return { ctx, root, pass, lane, files: inside, names };
}

async function main([, ...args], cwd = process.cwd()) {
  const started = Date.now();
  let folder;
  try {
    const { ctx, root, pass, lane, files, names } = prepare(args, cwd);
    const before = source(root);
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-ran-"));
    const counted = path.join(folder, "ran");
    const flags = [...names.map((words) => `--test-name-pattern=${literal(words)}`),
      "--test-reporter=spec", "--test-reporter-destination=stdout",
      `--test-reporter=${pathToFileURL(path.join(__dirname, "tests-reporter.js")).href}`, `--test-reporter-destination=${counted}`];
    const result = await runLane(root, { ...lane, lock: false, ownReporters: true, args: [...lane.args.slice(0, -files.length), ...flags, ...files] },
      { trust: ctx.trust, pass, untracked: files, env: shortTempEnv(process.env, { enabled: ctx.config.runtime.shortTemp }) });
    if (result.output) process.stdout.write(`${result.output.trimEnd()}\n`); // shortcut: the last 64 KB, printed at the end; stream it if a run's wait is missed
    const stopped = result.reason === "memory" || result.reason === "timeout";
    if (!stopped && (result.reason || result.error)) throw new Error(`the tests did not start: ${result.error || result.reason}`);
    const ran = fs.existsSync(counted) ? fs.readFileSync(counted, "utf8").length : 0;
    const green = result.status === "green";
    if (green && !ran) throw new Error(names.length ? `no test has these words: ${names.map((words) => `"${words}"`).join(" or ")}` : "no test ran");
    appendRun(ctx, "tests", { sha: before.sha, status: green ? "green" : "red", started,
      extra: { files, names, system: SYSTEM[process.platform] || process.platform, ...(before.dirty ? { dirty: true } : {}) } });
    return green ? 0 : stopped ? 4 : 1;
  } catch (error) {
    console.error(`trickster tests run: ${error.message}`);
    return 2;
  } finally {
    if (folder) try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (error) { console.error(`folder left: ${error.message}`); }
  }
}

module.exports = { main };
