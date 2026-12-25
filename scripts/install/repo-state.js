// #697 (docs/specs/fresh-repo-setup.md): the one repository check setup, first-push and doctor read; always the live
// state, never a saved answer. Tests: test/install/fresh-repo-setup.test.js.
const path = require("node:path");
const { readJson } = require("../lib/artifacts");
const { spawnSync } = require("node:child_process");

function git(root, args, env = process.env) {
  return spawnSync("git", args, { cwd: root, env: { ...env, GIT_TERMINAL_PROMPT: "0" }, encoding: "utf8", windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024 });
}
const lines = (run) => (run.status === 0 ? run.stdout : "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const GITHUB = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/;
// a local path is a GitHub origin only in the journeys (TRICKSTER_TEST_ORIGIN=1); it grants no gate
const isOrigin = (url, env) => GITHUB.test(url) || (env.TRICKSTER_TEST_ORIGIN === "1" && (path.isAbsolute(url) || /^\.\.?[/\\]/.test(url)));

/** A URL or text with its userinfo (a token, a password) removed: nothing printed or matched carries one. ssh:// keeps the user */
const redact = (text) => String(text).replace(/(\b[a-z][a-z0-9+.-]*:\/\/)([^/\s]*)@/gi, (all, scheme, user) => (scheme.toLowerCase() === "ssh://" ? `${scheme}${user.split(":")[0]}@` : scheme));

/** origin's default branch, else git's init.defaultBranch, else main */
function defaultBase(root, env = process.env) {
  const head = lines(git(root, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"], env))[0];
  if (head) return head.replace("refs/remotes/origin/", "");
  return lines(git(root, ["config", "--get", "init.defaultBranch"], env))[0] || "main";
}

/** { status, base, top, commit, branches }: status is one of no-git, no-commit, no-origin, unsupported-origin,
 * unreadable-origin, empty-origin, other-branches, has-base. `base`: the config's, else git's default. */
function repoState(root, { env = process.env } = {}) {
  const top = lines(git(root, ["rev-parse", "--show-toplevel"], env))[0];
  const base0 = readJson(path.join(top || root, "trickster.config.json"), {}, { warn: () => {} })?.branches?.base;
  const base = base0 || defaultBase(top || root, env);
  const state = { top: top ? path.resolve(top) : path.resolve(root), base, status: "no-git", commit: false, branches: [] };
  if (!top) return state;
  state.commit = git(top, ["rev-parse", "--verify", "-q", "HEAD^{commit}"], env).status === 0;
  const urls = lines(git(top, ["remote", "get-url", "--all", "origin"], env)).map(redact), push = lines(git(top, ["remote", "get-url", "--push", "--all", "origin"], env)).map(redact);
  if (!urls.length) return { ...state, status: state.commit ? "no-origin" : "no-commit" };
  if (urls.length !== 1 || push.length !== 1 || urls[0] !== push[0] || !isOrigin(urls[0], env)) return { ...state, status: "unsupported-origin", url: urls[0] };
  const remote = git(top, ["ls-remote", "--heads", "origin"], env);
  if (remote.status !== 0) return { ...state, status: "unreadable-origin" };
  const branches = lines(remote).map((line) => line.split(/\s+/)[1].replace(/^refs\/heads\//, ""));
  return { ...state, branches, status: branches.includes(base) ? "has-base" : branches.length ? "other-branches" : "empty-origin" };
}

/** One line: the state and its next step */
function repoLine(state) {
  const next = {
    "no-git": "setup offers git init, the first commit and the GitHub repository (/trickster:setup)",
    "no-commit": "setup makes the first commit of its files (/trickster:setup)",
    "no-origin": "setup offers the GitHub repository (/trickster:setup), or: gh repo create <name> --private --source . --remote origin",
    "empty-origin": "origin has no branch: run trickster first-push in your own terminal (Claude Code asks you to allow it)",
    "has-base": `origin has ${state.base}: work on branches and PRs`,
    "other-branches": `origin has ${state.branches.join(", ")} but no ${state.base}: set branches.base to one of them in setup's base question, or create ${state.base} on GitHub`,
    "unsupported-origin": `origin ${state.url || ""} is not on GitHub: trickster supports GitHub only`,
    "unreadable-origin": "origin could not be read: run git ls-remote --heads origin, then try again",
  };
  return `Repository ${state.status}: ${next[state.status]}`;
}

module.exports = { repoState, repoLine, defaultBase, redact, git };
