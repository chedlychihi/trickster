// Branch names from the config (spec round 2: configurable, dev -> main by default, a single main allowed): `base` is
// where stories branch from and their PRs go, `live` where a hotfix starts. The guarded branches (the git safety hooks
// refuse commits, local merges and pushes there) are always live and base, plus `protected`.
// Tests: test/lib/phase2-config.test.js.

/** { base, live, protected: every guarded branch (live, base, then the config's list), prefixes } */
function branches(config) {
  const { base, live, protected: listed = [], prefixes } = config.branches;
  return { base, live, protected: [...new Set([live, base, ...listed])], prefixes };
}

const isProtected = (config, name) => branches(config).protected.includes(name);
const isStoryBranch = (name) => typeof name === "string" && /^story\//i.test(name);

/** The branch new work starts from: the config's base; TRICKSTER_BASE_BRANCH may pick the live one (a hotfix) */
function baseBranch(config, { env = process.env } = {}) {
  const { base, live } = config.branches;
  return [base, live].includes(env.TRICKSTER_BASE_BRANCH) ? env.TRICKSTER_BASE_BRANCH : base;
}

/** Origin's branch in full: a tag named origin/<base> must never stand in for it. */
const remoteBase = (base) => `refs/remotes/origin/${base}`;

module.exports = { branches, isProtected, isStoryBranch, baseBranch, remoteBase };
