// `trickster profile --ci` and profile's lines about the systems (docs/specs/ci-systems.md, values 2, 3 and 8).
const { execFileSync } = require("node:child_process");
const CS = require("../lib/ci-systems");
const { gh } = require("../lib/gh");

const ARG = /^(build|pr|main|nightly|merge)=((?:linux|windows)(?:,(?:linux|windows))?)$/;

/** One line per check, and one with what a merge waits for. `variable`: its text; `unread`: why GitHub was not asked */
function table(config, variable, unread) {
  const lines = CS.CHECKS.map((check) => {
    const { systems, source } = CS.systemsFor({ config, variable, check });
    return `ci ${check}: ${systems.join(", ")} (${source})`;
  });
  const { systems, source, note } = CS.mergeSystems({ config, variable });
  lines.push(`ci merge: a merge waits for ${systems.join(", ")} (${source})`);
  if (note) lines.push(note);
  if (unread) lines.push(`GitHub's own setting not read (${unread}): the config's systems above`);
  return lines;
}

const repoOf = (root) => {
  const repo = require("../ship/context").originRepo(root);
  if (!repo) throw new Error("no GitHub repository at origin");
  return repo;
};

/** What a plain `trickster profile` adds on the GitHub route */
function show(root, config) {
  if (config.prGate.ci !== "github") return [];
  let variable, unread;
  try { variable = CS.readVariable(root, repoOf(root)); } catch (error) { unread = error.message; }
  return table(config, variable, unread);
}

/** `--ci default` or `--ci <check>=<systems> …`: the arguments are all checked before GitHub is asked anything */
function change(root, config, args, out) {
  const changes = {};
  for (const arg of args.length === 1 && args[0] === "default" ? [] : args) {
    const found = ARG.exec(arg);
    if (!found) throw new Error(`--ci ${JSON.stringify(arg)}: write <build|pr|main|nightly|merge>=<linux|windows|linux,windows>, or default`);
    changes[found[1]] = CS.SYSTEMS.filter((one) => found[2].split(",").includes(one));
  }
  if (!args.length) throw new Error("--ci: name <check>=<systems> or default");
  if (config.prGate.ci !== "github") throw new Error("--ci is for prGate.ci \"github\" only");
  const old = CS.older(root, config.branches.base, config.branches.live);
  if (old) throw new Error(`the workflow on ${old} is older: it runs what it did before; take the new file in with \`trickster setup\``);
  const repo = repoOf(root);
  let variable = CS.readVariable(root, repo);
  const reset = args[0] === "default";
  if (reset && variable === undefined) out(`nothing to change: GitHub holds no ${CS.VARIABLE}`);
  else {
    const next = { ...CS.parse(variable).value, ...changes };
    try {
      gh(["variable", reset ? "delete" : "set", CS.VARIABLE, "--repo", repo, ...(reset ? [] : ["--body", JSON.stringify(next)])], { cwd: root, timeout: 30000 });
    } catch (error) { throw new Error(`GitHub refused, nothing changed (writing repository variables needs that right): ${error.message}`); }
    variable = CS.readVariable(root, repo);
    out("changed; it counts from the next run");
  }
  table(config, variable).forEach((line) => out(line));
}

/** The base's config; printing and --ci also work before origin's branches were ever fetched, with the main checkout's */
function configOf(root, readsOnly) {
  try { return require("../lib/config-base").loadBaseConfig(root); }
  catch (error) {
    const fetched = execFileSync("git", ["for-each-ref", "refs/remotes/origin"], { cwd: root, encoding: "utf8", windowsHide: true }).trim();
    if (!readsOnly || fetched) throw error;
    return require("../lib/config").loadConfig(require("../lib/main-checkout").mainCheckout(root));
  }
}

module.exports = { show, change, configOf };
