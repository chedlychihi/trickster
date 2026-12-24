// Offline base-config reader for profile choices. Gate-time fetching stays in the merge command.
const { execFileSync } = require("node:child_process");
const { loadConfig, parseConfig, CONFIG_FILE } = require("./config");
const { mainCheckout } = require("./main-checkout");
const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true,
  timeout: 5000, stdio: ["ignore", "pipe", "pipe"] }).trim();

function loadBaseConfig(root) {
  const main = mainCheckout(root);
  const local = loadConfig(main);
  if (!local) throw new Error(`no ${CONFIG_FILE} in the main checkout`);
  const branches = [...new Set([local.branches.base, local.branches.live])];
  const hasOrigin = git(root, "remote").split(/\r?\n/).includes("origin");
  // origin/HEAD counts only with an origin remote and only when it names the main checkout config's base or live branch.
  // Known limit: a local `git update-ref refs/remotes/origin/main <sha>` still moves the base; gates read the PR's fetched base.
  // Likewise the main checkout's working-tree config is not protected: this loader serves printing only, and b2's gates must read the PR's fetched base.
  let remote = null;
  if (hasOrigin) {
    try { remote = git(root, "symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"); } catch { remote = null; }
    if (!branches.some((branch) => remote === `refs/remotes/origin/${branch}`)) remote = null;
  }
  // #1193: origin/HEAD first, then base, then live; a ref without the file is passed over, a broken one stops
  const refs = [...new Set([...(remote ? [remote] : []), ...branches.map((branch) => hasOrigin ? `refs/remotes/origin/${branch}` : `refs/heads/${branch}`)])];
  let without;
  for (const ref of refs) {
    let exists;
    try { exists = git(root, "rev-parse", "--verify", ref); } catch { exists = null; }
    if (!exists) continue;
    if (!git(root, "ls-tree", ref, "--", CONFIG_FILE)) { without ??= ref; continue; }
    return parseConfig(git(root, "show", `${ref}:${CONFIG_FILE}`), `${ref}:${CONFIG_FILE}`);
  }
  if (without) throw Object.assign(new Error(`${without} has no ${CONFIG_FILE}; profiles need the base config`), { noConfig: true });
  // An unborn install has no base commit yet; only its base/live checkout can supply the initial config.
  if (!hasOrigin && branches.includes(git(main, "symbolic-ref", "--short", "HEAD"))) return local;
  throw new Error(`cannot read the base config (${remote || local.branches.base}); fetch the base before choosing a profile`);
}

module.exports = { loadBaseConfig };
