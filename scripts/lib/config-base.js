// Offline base-config reader for profile choices. Gate-time fetching stays in the merge command.
const { execFileSync } = require("node:child_process");
const { loadConfig, parseConfig, CONFIG_FILE } = require("./config");
const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true,
  timeout: 5000, stdio: ["ignore", "pipe", "pipe"] }).trim();

function loadBaseConfig(root) {
  const local = loadConfig(root);
  if (!local) throw new Error(`no ${CONFIG_FILE} in ${root}`);
  const { base, live } = local.branches;
  for (const ref of [...new Set([base, live])].flatMap((branch) => [`refs/remotes/origin/${branch}`, `refs/heads/${branch}`])) {
    let exists;
    try { exists = git(root, "rev-parse", "--verify", ref); } catch { exists = null; }
    if (!exists) continue;
    let text;
    try { text = git(root, "show", `${ref}:${CONFIG_FILE}`); } catch { throw new Error(`${ref} has no ${CONFIG_FILE}; profiles need the base config`); }
    return parseConfig(text, `${ref}:${CONFIG_FILE}`);
  }
  // An unborn install has no base commit yet; only its base/live checkout can supply the initial config.
  if ([base, live].includes(git(root, "symbolic-ref", "--short", "HEAD"))) return local;
  throw new Error(`cannot read the base config (${base}); fetch the base before choosing a profile`);
}

module.exports = { loadBaseConfig };
