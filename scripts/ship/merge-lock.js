// The merge lock (docs/specs/merge-train.md, Flow 4): one `merge <pr>` or `merge --train` per repository at a time, in
// <git common dir>/trickster/merge; a dead holder's lock is taken over. And merge-state.json, what merges note (its
// fields: story/steps-merge.js), read and changed under its own lock.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock, tryMachineLock } = require("../lib/artifacts");

const FILE = "merge-state.json";
const read = (dir) => readJson(path.join(dir, FILE), {}, { warn: () => {} });
function change(dir, fn) {
  return withLock(path.join(dir, "merge-state.lock"), () => { const state = read(dir); const answer = fn(state); writeJson(path.join(dir, FILE), state); return answer; });
}

/** → { release, relabel(prs) }; a live holder: thrown, with `holder` */
async function mergeLock(root, prs) {
  const { git } = require("./context");
  const file = path.join(path.resolve(root, git(root, "rev-parse", "--git-common-dir")), "trickster", "merge");
  for (;;) {
    const got = await tryMachineLock(file, { prs });
    if (got.again) continue;
    if (got.holder) throw Object.assign(new Error(`a merge is running (PR ${got.holder.prs || "?"}; pid ${got.holder.pid}); wait for it, then run this again`), { holder: got.holder });
    let text = fs.readFileSync(file, "utf8");
    return {
      release: () => { try { if (fs.readFileSync(file, "utf8") === text) fs.unlinkSync(file); } catch (error) {
        if (error.code !== "ENOENT") console.error(`Merge lock not released: ${error.message}`);
      } },
      relabel: (label) => { const next = JSON.stringify({ ...JSON.parse(text), prs: label }); fs.writeFileSync(file, next); text = next; },
    };
  }
}

module.exports = { mergeLock, read, change };
