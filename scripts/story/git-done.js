// #1192 (story-three-things, value 1): what git alone says. Without GitHub a branch with commits of its own that stand on the
// base is merged; a later merged PR that reverts a story's merge takes its Done back. Tests: test/story/real-done.test.js.
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { readJson, writeJson } = require("../lib/artifacts");
const Facts = require("./facts");
const OneList = require("./one-list");
const { refOf, parseRef } = require("./clone");

const git = (cwd, args) => { try { return execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };

/** Story branches whose own commits stand on the base get a merged fact; a squashed one is asked for its commit, once.
 * shortcut: a branch is known to have had commits only if a tick saw it ahead (<state>/own-commits.json) */
function merged(store) {
  const file = path.join(store.dir, "own-commits.json");
  const seen = readJson(file, {}), before = JSON.stringify(seen);
  const run = (...args) => git(store.root, args);
  const name = store.config.branches?.base || "main";
  const bases = [name, `origin/${name}`].filter((ref) => run("rev-parse", "--verify", "--quiet", `${ref}^{commit}`) !== null);
  const onBase = (commit) => bases.some((base) => run("merge-base", "--is-ancestor", commit, base) !== null);
  for (const item of store.read().items) {
    const branch = item.link?.branch;
    if (item.inbox || item.resolution || item.link?.pr || !branch || !bases.length) continue;
    const head = run("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`) || run("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`);
    const known = seen[item.id]?.branch === branch ? seen[item.id] : null;
    if (head && !onBase(head)) {
      const from = run("merge-base", bases[0], head);
      const files = from ? (run("diff", "--name-only", "--no-renames", from, head) || "").split("\n").filter(Boolean) : [];
      const squashed = files.length > 0 && run("diff", "--quiet", bases[0], head, "--", ...files) !== null;
      seen[item.id] = { branch, head, from, ...(known?.asked ? { asked: true } : {}) };
      if (!squashed || known?.asked) continue;
      const line = `${branch} is on ${name} as another commit (squashed?): name the commit: trickster story fact ${item.id} merged --data '{"sha":"<commit>"}' --force "squashed"`;
      const done = store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === item.id ? { ...one, needs: [one.needs, line].filter(Boolean).join("\n") } : one)) } }));
      if (!done.error) seen[item.id].asked = true;
    } else if (known && onBase(known.head)) {
      const done = store.record({ story: String(item.id), kind: "merged", by: "watcher", via: "tool", data: { sha: known.head, from: known.from, branch } });
      if (!done.error) delete seen[item.id];
    }
  }
  if (JSON.stringify(seen) !== before) writeJson(file, seen);
}

/** The merged PRs that revert a story's merge commit, each recorded once → the ids of those stories */
function reverts(store, prs) {
  const candidates = prs.filter((pr) => pr.state === "MERGED" && pr.mergeCommit?.oid && (/^revert-\d+-/.test(pr.headRefName || "") || /^revert\b/i.test(pr.title || "")));
  if (!candidates.length) return [];
  const facts = Facts.readFacts(store.factsFile).facts;
  const found = [];
  for (const pr of candidates) {
    const oid = pr.mergeCommit.oid;
    const read = () => git(store.root, ["log", "--format=%B", `${oid}^1..${oid}`]);
    let text = read();
    // a revert made with GitHub's button is not in this clone yet: fetch once (the PR list is read once)
    if (text === null) { git(store.root, ["fetch", "-q", "origin"]); text = read(); }
    for (const [, sha] of (text || "").matchAll(/This reverts commit ([0-9a-f]{7,64})/g)) {
      for (const fact of facts.filter((one) => Facts.isWork(one) && String(one.data?.sha || "").startsWith(sha))) {
        const ref = parseRef(fact.story);
        if (!ref || (ref.clone && ref.clone !== store.clone()) || facts.some((one) => one.kind === "reverted" && one.story === fact.story && one.data?.by === pr.number)) continue;
        const done = store.record({ story: refOf(ref.id, store.clone()), kind: "reverted", by: "watcher", via: "tool", data: { pr: fact.data.pr, by: pr.number } }, { reconcile: false });
        if (!done.error) found.push(ref.id);
      }
    }
  }
  return found;
}

/** A reverted story is on the list again at the top of its track */
function toTop(store, ids) {
  for (const id of ids) {
    store.change((list) => {
      const item = list.items.find((one) => one.id === id);
      const first = item?.track && OneList.sorted(list).find((one) => one.track === item.track && one.stage !== "done");
      return first && first.id !== id ? OneList.move(list, id, { before: first.id }) : { status: 200, list };
    });
  }
}

module.exports = { merged, reverts, toTop };
