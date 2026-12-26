// The fresh-repository steps of `trickster setup` (#697, docs/specs/fresh-repo-setup.md): git init, the first commit of
// setup's own files, the GitHub repository. Each step takes the owner's answer (`repo: { init, commit, create }` in the
// answers file; a missing key is a no), says one line, and a rerun finds the state and repeats nothing. The push of the
// base is never here: it is `trickster first-push`, the owner's own verb.
const fs = require("node:fs");
const path = require("node:path");
const { repoState, repoLine, defaultBase, redact, git } = require("./repo-state");
const { ghRun } = require("../lib/gh");
const { withDefaults } = require("../lib/config");
const { real } = require("../lib/commit-words");

const FILES = ["trickster.config.json", ".gitignore", ".claude/settings.json", "CLAUDE.md"];
const text = (run) => redact(`${run.stdout || ""}${run.stderr || ""}`.trim());

/** Before setup's own writes: no git means `git init -b <base>` on the owner's yes. false: setup stops here (nothing written) */
function before(cwd, repo, base, { out, env }) {
  if (repoState(cwd, { env }).status !== "no-git") return true;
  if (!repo.init) { out(`No git repository here: nothing written. Run: git init -b ${base}, then /trickster:setup again`); return false; }
  const run = git(cwd, ["init", "-q", "-b", base], env);
  if (run.status !== 0) throw new Error(`git init failed (${text(run)}); run git init -b ${base}`);
  out(`Ran git init -b ${base}`);
  return true;
}

function commitFiles(top, config) {
  const own = [config.playbook?.team, config.playbook?.owner].filter(Boolean);
  return [...FILES, ...own].filter((file) => fs.existsSync(path.join(top, file)));
}

/** After setup's writes: the first commit, then the GitHub repository; → 0, or 1 when a step failed (named on err) */
function after(cwd, repo, { out, err, env }) {
  let state = repoState(cwd, { env });
  if (state.status === "no-git") return 0;
  const { top, base } = state;
  if (!state.commit) {
    const files = commitFiles(top, withDefaults(JSON.parse(fs.readFileSync(path.join(top, "trickster.config.json"), "utf8").trimStart())));
    if (!repo.commit) { out(`First commit not made. Run: git add -- ${files.join(" ")} && git commit -m "Set up trickster" -- ${files.join(" ")}`); return 0; }
    const added = git(top, ["add", "--", ...files], env);
    const made = added.status === 0 ? real((message) => git(top, ["commit", "-q", "-m", message, "--", ...files], env), { subject: "Set up trickster" }) : added;
    if (made.status !== 0) { err(`First commit failed; nothing is committed:\n${text(made)}\nFix it, then run /trickster:setup again`); return 1; }
    out(`Committed ${files.length} files on ${base}: "${text(git(top, ["log", "-1", "--format=%s"], env))}"`);
    state = repoState(top, { env });
  }
  if (state.status === "no-origin") {
    const name = path.basename(top).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|-+$/g, "") || "project";
    const kind = repo.create === "public" ? "public" : "private";
    const create = ["repo", "create", name, `--${kind}`, "--source", ".", "--remote", "origin"];
    const by = `Run: gh repo create ${name} --${kind} --source . --remote origin   (or: git remote add origin https://github.com/<you>/${name}.git)`;
    if (repo.create !== "private" && repo.create !== "public") { out(`GitHub repository not created. ${by}`); return 0; }
    try {
      const login = ghRun(["auth", "status"], { cwd: top, env });
      if (login.status !== 0) throw new Error("gh is not logged in (gh auth login)");
      const made = ghRun(create, { cwd: top, env });
      if (made.status !== 0) throw new Error(text(made).split(/\r?\n/)[0] || "gh repo create failed");
      out(`Created the ${kind} GitHub repository ${name}; origin is set`);
    } catch (error) { out(`GitHub repository not created (${error.message}). ${by}`); return 0; }
    state = repoState(top, { env });
  }
  if (state.status !== "has-base") out(repoLine(state));
  return 0;
}

/** The answers' `repo` part around setup's own writes (`write`: setup's apply → 0 or 1) */
function run(cwd, answers, write, io) {
  const repo = answers && typeof answers.repo === "object" && answers.repo ? answers.repo : {};
  if (!before(cwd, repo, answers?.branches?.base || defaultBase(cwd, io.env), io)) return 0;
  return write() || after(cwd, repo, io);
}

/** What `setup --detect` prints as `repo` */
const summary = (top, env) => { const { status, base, branches } = repoState(top, { env }); return { status, base, branches }; };

module.exports = { before, after, run, summary };
