// GitHub through `gh`, with gh's own login (spec "Who can do what": trickster never stores a token). TRICKSTER_GH names
// a node script run in gh's place (the tests' fake GitHub). Tests: test/journeys/two-clones.test.js.
const { spawnSync } = require("node:child_process");

/** gh's JSON answer to args; throws with gh's own first error line when it fails */
function gh(args, { cwd, env = process.env } = {}) {
  const [command, argv] = env.TRICKSTER_GH ? [process.execPath, [env.TRICKSTER_GH, ...args]] : ["gh", args];
  const run = spawnSync(command, argv, { cwd, env, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26, timeout: 120000 });
  if (run.error) throw new Error(`gh did not run (${run.error.code || run.error.message})`);
  if (run.status !== 0) throw new Error(String(run.stderr || `gh exited ${run.status}`).trim().split("\n")[0]);
  return run.stdout || "";
}

const ghJson = (args, options) => JSON.parse(gh(args, options) || "null");

module.exports = { gh, ghJson };
