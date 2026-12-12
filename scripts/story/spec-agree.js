// `trickster story spec-ready <id> [--agreed | --unattended]` (docs/specs/spec-ready.md, values 6 and 17): without a flag it prints
// whether the story's spec is ready; with one it writes the `Owner:` line into the spec, commits that one file on the story's branch,
// in the worktree that has the branch checked out, and records the fact `spec-agreed`. It refuses, and writes nothing, when another
// step is missing, the story has no branch or no worktree holds it, the spec file has other uncommitted changes, or a subagent asks.
// Tests: test/story/spec-ready-agreed.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { assess, valuesHash } = require("./spec-ready");

const git = (cwd, args) => spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 20000 });
const dayOf = (ms) => { const at = new Date(ms); return `${String(at.getDate()).padStart(2, "0")}-${String(at.getMonth() + 1).padStart(2, "0")}`; };

/** The folder of the worktree that has `branch` checked out, or null */
function worktreeOf(root, branch) {
  const listed = git(root, ["worktree", "list", "--porcelain"]).stdout || "";
  return [...listed.replace(/\r/g, "").matchAll(/^worktree (.+)\n(?:HEAD .+\n)?branch refs\/heads\/(.+)$/gm)].find((one) => one[2] === branch)?.[1] ?? null;
}

/** The spec text with its Owner line set: an existing line replaced, else added at the end of `## Critique` (a section made from the fact when the critic found nothing) */
function withOwner(text, owner, header) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => /^## Critique\s*$/.test(line));
  if (at < 0) {
    const status = lines.findIndex((line) => /^## Status\s*$/.test(line));
    const section = ["## Critique", "", header, owner, ""];
    return (status < 0 ? [...lines, "", ...section] : [...lines.slice(0, status), ...section, ...lines.slice(status)]).join(eol);
  }
  const end = lines.findIndex((line, index) => index > at && /^## /.test(line));
  const stop = end < 0 ? lines.length : end;
  const own = lines.findIndex((line, index) => index > at && index < stop && /^Owner:/.test(line));
  if (own >= 0) { lines[own] = owner; return lines.join(eol); }
  let last = stop;
  while (last - 1 > at && !lines[last - 1].trim()) last -= 1;
  lines.splice(last, 0, owner);
  return lines.join(eol);
}

function run(rest, { store, env, out, err, local }) {
  const fail = (line) => { err(line); return 1; };
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const item = store.read().items.find((one) => String(one.id) === target.id);
  if (!item) return fail(`No story #${target.id}`);
  const mode = rest.includes("--unattended") ? "unattended" : rest.includes("--agreed") ? "agreed" : null;
  if (rest.includes("--agreed") && rest.includes("--unattended")) return fail(`#${item.id}: --agreed or --unattended, not both`);
  if (!mode) {
    const line = assess(store, item).line;
    out(line || `#${item.id}: the spec is ready`);
    return line ? 1 : 0;
  }
  if (env.TRICKSTER_AGENT) return fail(`#${item.id}: refused for a subagent: the owner's answer is the main conversation's to write down; say in your hand-off that the round is done`);
  const branch = item.link?.branch;
  if (!branch) return fail(`#${item.id}: the story has no branch: start its work (trickster story card brief ${item.id}) or commit the spec on feature/<name> and set it with story set --branch`);
  const worktree = worktreeOf(store.root, branch);
  if (!worktree) return fail(`#${item.id}: no worktree has branch ${branch} checked out: run git worktree add <folder> ${branch}, then this command again`);
  const done = assess(store, item, { owner: false, exempt: false });
  if (done.line) return fail(done.line);
  const { key, text } = done.spec;
  const file = path.join(worktree, ...key.split("/"));
  if (git(worktree, ["status", "--porcelain", "--", key]).stdout.trim()) return fail(`#${item.id}: ${key} has other uncommitted changes in ${worktree}: commit or undo them first, then run this command again`);
  const hash = valuesHash(text);
  const day = dayOf(store.now());
  const owner = mode === "agreed" ? `Owner: agreed ${day}, values ${hash}` : `Owner: recommended answers, unattended ${day}, values ${hash}`;
  const header = `Critic: spec-reviewer ${day} at ${String(done.spec.fact?.data.commit || "").slice(0, 9)}, ${done.spec.fact?.data.findings ?? 0} findings`;
  fs.writeFileSync(file, withOwner(fs.readFileSync(file, "utf8"), owner, header));
  const committed = git(worktree, ["commit", "-q", "-m", `Spec: the owner's yes (${mode}) on ${key} (#${item.id})`, "--", key]);
  if (committed.status !== 0) { git(worktree, ["checkout", "--", key]); return fail(`#${item.id}: the commit failed, the spec file is as it was: ${String(committed.stderr || committed.stdout).trim().split("\n")[0]}`); }
  const commit = git(worktree, ["rev-parse", "HEAD"]).stdout.trim();
  const recorded = store.record({ story: String(item.id), kind: "spec-agreed", by: "claude", data: { branch, commit, spec: key, values: hash } });
  if (recorded.error) return fail(`#${item.id}: the Owner line is committed (${commit.slice(0, 9)}) but its fact was refused: ${recorded.error}`);
  out(`#${item.id}: ${owner} (${commit.slice(0, 9)} on ${branch})`);
  return 0;
}

module.exports = { run, withOwner, worktreeOf };
