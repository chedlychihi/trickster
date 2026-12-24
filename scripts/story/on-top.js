// #1273 value 4 (docs/specs/first-try.md, journey on-top): a story marked `--after` whose branch really shares a commit
// with the lower story's branch may start beside it; every ship of it waits until the lower work is merged.
// Both must be true: the mark (`item.after`) and the git proof. Tests: test/ship/on-top.test.js.
const fs = require("node:fs");
const { runGit } = require("./specs");
const { remoteBase } = require("../lib/branches");

const reader = (store, git) => {
  const cwd = fs.realpathSync.native(store.root);
  return (...args) => git(args, { cwd, timeout: 10000 });
};
const refOf = (run, branch) => branch && [branch, `origin/${branch}`].find((ref) => !ref.startsWith("-") && run("rev-parse", "--verify", "--quiet", `${ref}^{commit}`).status === 0);
const holds = (run, commit, ref) => run("merge-base", "--is-ancestor", commit, ref).status === 0;

/** The commit that proves `item` is built on `other`: the saved one or one both branches share and the base lacks; null without the mark or once the branch no longer holds it */
function proof(store, item, other, { git = runGit } = {}) {
  const entry = item?.after?.find((one) => one.id === other.id);
  if (!entry) return null;
  const run = reader(store, git), mine = refOf(run, item.link?.branch);
  if (!mine) return null;
  if (entry.commit) return holds(run, entry.commit, mine) ? entry.commit : null;
  const theirs = refOf(run, other.link?.branch);
  if (!theirs) return null;
  const shared = run("merge-base", mine, theirs);
  const commit = shared.status === 0 ? String(shared.stdout).trim() : "";
  const base = store.config?.branches?.base || "main", tip = refOf(run, remoteBase(base).replace(/^refs\/remotes\//, "")) || base;
  return commit && !holds(run, commit, tip) ? commit : null;
}

const pair = (store, a, b, options) => Boolean(proof(store, a, b, options) || proof(store, b, a, options));

/** The lower story is Done and a merge of its work (not of its specs) is recorded after the mark */
function landed(store, lower, entry) {
  if (lower.stage !== "done" || (lower.resolution && lower.resolution.kind !== "done")) return false;
  const { localIdOf } = require("./sync"), { readFacts, withFiles, isWork } = require("./facts");
  const own = readFacts(store.factsFile).facts.filter((fact) => localIdOf(fact, store.clone()) === lower.id);
  return own.some((fact) => fact.kind === "merged" && fact.data?.pr !== lower.specsPr && !(Date.parse(fact.ts) < Date.parse(entry.at))
    && isWork(fact.data?.files ? fact : withFiles(store.root, fact, { kind: lower.kind, own })));
}

/** The saved shared commits of the story on `branch`: what they reach is the lower story's work, not this branch's own */
const lowerCommits = (store, branch) => (store.read?.().items || []).filter((one) => one.link?.branch === branch)
  .flatMap((one) => (one.after || []).map((entry) => entry.commit)).filter(Boolean);

/** Saves the shared commit with each mark of story `id`, so the proof outlives the lower branch */
function prove(store, id) {
  const list = store.read(), item = list.items.find((one) => one.id === id);
  const found = new Map((item?.after || []).filter((entry) => !entry.commit).flatMap((entry) => {
    const lower = list.items.find((one) => one.id === entry.id);
    const commit = lower && proof(store, item, lower);
    return commit ? [[entry.id, commit]] : [];
  }));
  if (!found.size) return;
  store.change((now) => ({ status: 200, list: { ...now, items: now.items.map((one) => (one.id === id
    ? { ...one, after: one.after.map((entry) => (found.has(entry.id) ? { ...entry, commit: found.get(entry.id) } : entry)) } : one)) } }));
}

/** The lower story that `item` is built on and whose work is not merged, else null */
function lowerOf(store, items, item) {
  for (const entry of item?.after || []) {
    const lower = items.find((one) => one.id === entry.id);
    if (lower && proof(store, item, lower) && !landed(store, lower, entry)) return lower;
  }
  return null;
}

/** Why story `id` may not ship yet, else null */
function waits(store, id) {
  prove(store, id);
  const { items } = store.read();
  const lower = lowerOf(store, items, items.find((one) => one.id === id));
  return lower ? `#${id} waits for #${lower.id}: it is built on it` : null;
}

/** Why `set --after <next>` may not take a mark away, else null */
function kept(store, id, next) {
  const { items } = store.read(), item = items.find((one) => one.id === id);
  const stays = new Set([].concat(next).map((ref) => Number(String(ref).replace(/^#/, ""))));
  const lower = lowerOf(store, items, item && { ...item, after: (item.after || []).filter((entry) => !stays.has(entry.id)) });
  return lower ? `#${id} is built on #${lower.id} and #${lower.id} is not merged: the wait stays` : null;
}

module.exports = { proof, pair, prove, waits, kept, lowerCommits };
