// Part 1: open the story's origin ref through GitHub, then record and link it. Never push a local branch.
const path = require("node:path");
const fs = require("node:fs");
const { git, repoOf } = require("./context");
const { ghJson } = require("../lib/gh");
const { branches, isStoryBranch, remoteBase } = require("../lib/branches");
const { withLock, writeJson } = require("../lib/artifacts");
const { find } = require("../story/stories");
const { ruleOf, nameOf } = require("../story/branch-setting");

function checkedBranch(store, branch) {
  if (!isStoryBranch(branch) || branches(store.config).protected.includes(branch)) throw new Error(`invalid story branch link: ${branch}`);
  try { git(store.root, "check-ref-format", "--branch", branch); } catch { throw new Error(`invalid story branch name: ${branch}`); }
  return branch;
}

/** A linked branch must still exist. An unlinked one is adopted only if the base contains its exact commit. */
function open(store, id, { env = process.env } = {}) {
  return withLock(path.join(store.dir, `story-branch-${id}`), () => {
    const found = find(store.read(), id);
    if (found.error) throw new Error(found.error);
    const item = found.item;
    if (!ruleOf(store, item).on) return null;
    const branch = checkedBranch(store, nameOf(store, item));
    const pending = path.join(store.dir, `story-branch-${id}.pending.json`);
    // no origin at all: a local-only project has no branch to open, its brief is as before
    if (!git(store.root, "remote").split(/\s+/).includes("origin") && !item.link?.storyBranch) return null;
    const repo = repoOf(git(store.root, "config", "--get", "remote.origin.url"));
    if (!repo) throw new Error("opening a story branch requires a GitHub origin");
    const options = { cwd: store.root, env };
    const endpoint = `repos/${repo}/git`;
    // matching-refs returns [] for an absent ref; transport errors are never confused with absence.
    const refs = ghJson(["api", `${endpoint}/matching-refs/heads/${branch}`], options);
    if (!Array.isArray(refs)) throw new Error(`GitHub did not return refs for story branch ${branch}`);
    const ref = refs.find((one) => one.ref === `refs/heads/${branch}`);
    const valid = (one) => one?.ref === `refs/heads/${branch}` && one.object?.type === "commit" && /^[a-f0-9]{40,64}$/i.test(one.object.sha);
    if (ref && !valid(ref)) throw new Error(`invalid GitHub ref for story branch ${branch}`);
    if (item.link?.storyBranch) {
      if (!ref) throw new Error(`story branch ${branch} is missing (deleted on GitHub); it will not be recreated`);
      fs.rmSync(pending, { force: true });
      return branch;
    }
    if (ref && fs.existsSync(pending)) throw new Error(`story branch ${branch} exists without a link after an interrupted opening; refusing to adopt it`);
    const base = store.config.branches.base;
    git(store.root, "check-ref-format", "--branch", base);
    git(store.root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`);
    const baseSha = git(store.root, "rev-parse", `${remoteBase(base)}^{commit}`).trim();
    let sha = baseSha;
    if (ref) {
      sha = ref.object.sha;
      git(store.root, "fetch", "--quiet", "origin", `refs/heads/${branch}:${remoteBase(branch)}`);
      if (git(store.root, "rev-parse", `${remoteBase(branch)}^{commit}`).trim() !== sha) throw new Error(`story branch ${branch} moved while opening; retry`);
      try { git(store.root, "merge-base", "--is-ancestor", sha, baseSha); } catch {
        throw new Error(`story branch ${branch} has other commits and no link.storyBranch; refusing to adopt it`);
      }
    } else {
      writeJson(pending, { branch, sha });
      const made = ghJson(["api", `${endpoint}/refs`, "--method", "POST", "-f", `ref=refs/heads/${branch}`, "-f", `sha=${sha}`], options);
      if (!valid(made) || made.object.sha !== sha) throw new Error(`GitHub did not confirm story branch ${branch} at ${sha}`);
    }
    // Ref first: a crash here leaves an unlinked ref and a pending marker; retry names it and refuses.
    const saved = store.change((list) => {
      const current = find(list, id);
      if (current.error) return current;
      if (!ruleOf(store, current.item).on || nameOf(store, current.item) !== branch) return { error: `story branch ${branch}: setting changed while opening; retry` };
      const linked = { ...current.item, link: { ...current.item.link, storyBranch: checkedBranch(store, branch) } };
      return { list: { ...list, items: list.items.map((one) => one.id === linked.id ? linked : one) }, item: linked,
        facts: [{ story: String(id), kind: "story-branch", by: "story card brief", data: { branch, sha } }] };
    });
    if (saved.error) throw new Error(saved.error);
    fs.rmSync(pending, { force: true });
    return branch;
  });
}

module.exports = { open, checkedBranch };
