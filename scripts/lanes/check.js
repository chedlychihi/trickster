const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { loadConfig } = require("../lib/config");
const { stateDir, trustDir } = require("../lib/main-checkout");
const { cleanState } = require("../lib/retention");
const { writeJson } = require("../lib/artifacts");
const { isApproved, approve } = require("./approval");
const { changedFiles, makePlan } = require("./plan");
const { fingerprint, cacheFor } = require("./cache");
const { runLane } = require("./runner");

function options(args) {
  const result = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--all") result.all = true;
    else if (args[i] === "--lane" && args[i + 1] && !args[i + 1].startsWith("--")) result.lane = args[++i];
    else throw new Error(`unknown or incomplete check option ${args[i]}`);
  }
  if (result.all && result.lane) throw new Error("choose --all or --lane <name>");
  return result;
}

async function main(args, cwd = process.cwd()) {
  const opts = options(args);
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
  const config = loadConfig(root);
  if (!config) throw new Error(`no trickster.config.json in ${root}`);
  const state = stateDir(root, { config });
  // Approvals and the cache never come from the branch's state.dir: a branch could commit them there.
  const trust = trustDir(root);
  const pass = config.env.pass;
  const plan = makePlan(config, opts.all || opts.lane ? [] : changedFiles(root, config.branches.base), opts);
  const cache = cacheFor(trust, config.state.retentionDays);
  cleanState(state, config.state);
  const results = [];
  for (const lane of plan.lanes) {
    // Approval precedes even a cache hit, so an unapproved changed command cannot borrow a green result.
    const approved = isApproved(trust, lane.command, pass) || await approve(trust, lane.command, { pass });
    let result;
    if (!approved) result = { name: lane.name, status: "red", reason: "unapproved", seconds: 0, attempts: [] };
    else {
      const hash = lane.cache ? fingerprint(root, lane) : null;
      if (!plan.noCache && lane.cache && cache.has(lane.name, hash)) result = { name: lane.name, status: "skipped", reason: "cached", seconds: 0 };
      else {
        result = await runLane(root, lane, { trust, pass });
        // A lane may rewrite its own inputs; only cache the source that was actually tested.
        cache.save(lane.name, hash, lane.cache && result.status === "green" && hash === fingerprint(root, lane));
      }
    }
    results.push(result);
    console.log(`${lane.name}: ${result.status}${result.reason ? ` ${result.reason}` : ""} (${result.seconds.toFixed(3)}s)`);
  }
  writeJson(path.join(state, "checks", `${Date.now()}-${randomUUID()}.json`), { at: new Date().toISOString(), lanes: results });
  return results.some((item) => item.status === "red") ? 1 : 0;
}

module.exports = { main };
