// Offline base-config reader for profile choices. Gate-time fetching stays in the merge command.
const { execFileSync } = require("node:child_process");
const { loadConfig, parseConfig, CONFIG_FILE } = require("./config");
const { mainCheckout } = require("./main-checkout");
const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true,
  timeout: 5000, stdio: ["ignore", "pipe", "pipe"] }).trim();

function loadBaseConfig(root) {
  let remote;
  try { remote = git(root, "symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"); } catch { remote = null; } // main checkout's choice
  const main = mainCheckout(root);
  const local = remote ? null : loadConfig(main);
  if (!remote && !local) throw new Error(`no ${CONFIG_FILE} in the main checkout`);
  const branches = local ? [...new Set([local.branches.base, local.branches.live])] : [];
  const hasOrigin = git(root, "remote").split(/\r?\n/).includes("origin");
  const refs = remote ? [remote] : branches.flatMap((branch) => hasOrigin ? [`refs/remotes/origin/${branch}`] : [`refs/heads/${branch}`]);
  for (const ref of refs) {
    let exists;
    try { exists = git(root, "rev-parse", "--verify", ref); } catch { exists = null; }
    if (!exists) continue;
    let text;
    try { text = git(root, "show", `${ref}:${CONFIG_FILE}`); } catch { throw new Error(`${ref} has no ${CONFIG_FILE}; profiles need the base config`); }
    return parseConfig(text, `${ref}:${CONFIG_FILE}`);
  }
  // An unborn install has no base commit yet; only its base/live checkout can supply the initial config.
  if (!hasOrigin && local && branches.includes(git(main, "symbolic-ref", "--short", "HEAD"))) return local;
  throw new Error(`cannot read the base config (${remote || local.branches.base}); fetch the base before choosing a profile`);
}

module.exports = { loadBaseConfig };
