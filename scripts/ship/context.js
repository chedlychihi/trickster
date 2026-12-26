// Ship context: the repo, config, base and git helper the ship commands share.
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadConfig, parseConfig, CONFIG_FILE } = require("../lib/config");
const { stateDir, trustDir, mainCheckout } = require("../lib/main-checkout");

/** git with an optional bound in ms, or a function giving it per call (#715: a hook's reads are cut); none: unbounded
 * #1230: a diff or search is read whole, never cut; past Node's longest string it still throws and the caller refuses */
const gitWith = (timeout) => (root, ...args) => {
  const ms = typeof timeout === "function" ? timeout() : timeout;
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", shell: false, windowsHide: true,
      maxBuffer: Infinity, stdio: ["ignore", "pipe", "pipe"], ...(ms ? { timeout: ms } : {}) }).trimEnd();
  } catch (error) { throw String(error.message).includes("@") ? require("../lib/address").clean(error) : error; } // #1233: git's own message can quote a password; loaded only then (module budget)
};
const git = gitWith();
const source = (root) => ({ sha: git(root, "rev-parse", "HEAD"), dirty: git(root, "status", "--porcelain", "--untracked-files=all") });

// GitHub's owner/repo of a remote URL: https://host/o/r(.git), git@host:o/r(.git), ssh://git@host(:port)/o/r(.git)
const REPO_URL = [/^https?:\/\/[^/]+\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/, /^(?:ssh:\/\/)?[^@/\s]+@[^:/\s]+(?::\d+\/|[:/])([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/];
function repoOf(url) {
  for (const pattern of REPO_URL) {
    const found = pattern.exec(String(url).trim());
    if (found) return `${found[1]}/${found[2]}`;
  }
  return null;
}
/** origin's owner/repo from its configured URL (an insteadOf rewrite is git's business, not GitHub's); null without */
function originRepo(root) {
  try { return repoOf(git(root, "config", "--get", "remote.origin.url")); } catch { return null; }
}
/** The repository every gh call names (--repo, repos/<owner>/<repo>/...), so another remote or gh's default never wins */
function requireRepo(ctx) {
  if (!ctx.repo) throw new Error("origin is not a GitHub owner/repo URL (git remote get-url origin); trickster talks to origin's repository only");
  return ctx.repo;
}

function context(cwd) {
  const root = git(cwd, "rev-parse", "--show-toplevel");
  const config = loadConfig(root);
  if (!config) throw new Error(`no trickster.config.json in ${root}`);
  // Approvals and the cache never come from the branch's state.dir: a branch could commit them there.
  return { root, config, state: stateDir(root, { config }), trust: trustDir(root), branch: git(root, "branch", "--show-current"), repo: originRepo(root) };
}
function template(root, config) {
  try { return require("node:fs").readFileSync(path.join(root, config.prGate.prTemplate), "utf8"); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * The merge gate's authority: the config and PR template of origin/<base>, fetched now. The checkout merge runs in
 * may be the PR's own branch, which could weaken its gate (status, testsFirst, lookStep, template).
 * { fetch: false } reads the ref already fetched (a stale base is fine for a route flag; a hook never fetches), { timeout } bounds each read.
 */
function baseGate(root, base, { fetch = true, timeout } = {}) {
  const git = gitWith(timeout);
  try { git(root, "check-ref-format", "--branch", base); } catch { throw new Error(`invalid base branch: ${base}`); }
  if (fetch) try { git(root, "fetch", "--quiet", "origin", `refs/heads/${base}:refs/remotes/origin/${base}`); } catch { throw new Error(`could not fetch origin/${base}; the merge gate reads the base's config`); }
  const show = (file) => {
    try { return git(root, "show", `refs/remotes/origin/${base}:${file}`); } catch { return null; }
  };
  const text = show(CONFIG_FILE);
  if (text === null) throw new Error(`origin/${base} has no ${CONFIG_FILE} yet: this is the install PR, which adds it. Merge it on GitHub's page; the merge gate applies from the next PR`);
  const config = parseConfig(text, `origin/${base}:${CONFIG_FILE}`);
  return { config, template: show(config.prGate.prTemplate.replace(/\\/g, "/").replace(/^\.\//, "")) };
}

/**
 * The base and live names merge, the train and ship's secret scan trust (#671): origin's config of the base the main
 * checkout names, never this checkout's and never a PR's base. Throws saying why when unreadable.
 */
function trustedBranches(root, options) {
  const main = mainCheckout(root), local = main && loadConfig(main);
  if (!local) throw new Error(`no ${CONFIG_FILE} in the main checkout: the base and live branch cannot be read`);
  return baseGate(root, local.branches.base, options).config.branches;
}

module.exports = { git, gitWith, source, context, template, baseGate, trustedBranches, repoOf, originRepo, requireRepo };
