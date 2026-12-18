// `trickster first-push` (#697): the owner's one push of the base to an origin with no branch. The owner's proof is
// Claude Code's Allow tap on this verb (plugin-settings ASK); an agent is refused here, as for `trickster switch`.
// The empty lease creates the ref and can never replace one; git-guard's pre-push exception (#791) lets it through.
const { repoState, repoLine, git } = require("./repo-state");

const AGENT = "first-push is the owner's step: an agent never runs it. Owner: run trickster first-push in your own terminal, or tap Allow when Claude Code asks";

function caller(root, env) {
  if (env.TRICKSTER_AGENT) return env.TRICKSTER_AGENT;
  try {
    const dir = require("../lib/main-checkout").stateDir(root, { config: require("../lib/config-base").loadBaseConfig(root) });
    return require("../story/call-log").callerAgent(dir, Date.now(), ["first-push"], Infinity, true);
  } catch { return null; } // no config yet: no call log to read
}

function firstPush(root, { out = console.log, env = process.env } = {}) {
  if (caller(root, env)) throw new Error(AGENT);
  const state = repoState(root, { env });
  if (state.status !== "empty-origin") throw new Error(`nothing pushed. ${repoLine(state)}`);
  const ref = `refs/heads/${state.base}`;
  if (git(state.top, ["rev-parse", "--verify", "-q", ref], env).status !== 0) throw new Error(`nothing pushed: no local branch ${state.base}. Commit on ${state.base} first`);
  const sent = git(state.top, ["push", `--force-with-lease=${ref}:`, "origin", `${ref}:${ref}`], env);
  if (sent.status !== 0) throw new Error(`first push failed: ${String(sent.stderr).trim()}\n${repoLine(repoState(root, { env }))}`);
  out(`Pushed ${state.base} to origin: the first story can start`);
}

function main(args, { out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  if (args.length) { err("trickster first-push (no arguments): pushes the base to an origin with no branch"); return 1; }
  try { firstPush(process.cwd(), { out }); return 0; } catch (error) { err(`trickster first-push: ${error.message}`); return 1; }
}

module.exports = { firstPush, main };
