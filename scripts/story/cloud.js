// Cloud builds (docs/specs/cloud-return.md): `card brief <id> --cloud` records the cloud session in
// <state>/agents-active.json ({ role: "builder", job, since, cloud: true, branch }; the agents-status hook never claims
// it, #386); each watcher tick fetches each cloud entry's branch and, when its newest commit is the Status update only
// (.md files under docs/specs/, README.md, CHANGELOG.md), records `cloud-done` once per sha and takes the entry off.
// Tests: test/journeys/cloud-return.test.js.
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const Facts = require("./facts");

const jobId = (job) => /^#(\d+)(?!\d)/.exec(String(job ?? ""))?.[1] || null;
const agentsFile = (store) => path.join(store.dir, "agents-active.json");

/** The agents' list changed under its lock (change(entries) → the new list) */
function edit(store, change) {
  const file = agentsFile(store);
  return withLock(file, () => {
    const read = readJson(file, [], { warn: () => {} });
    writeJson(file, change(Array.isArray(read) ? read : []));
  });
}

/** One cloud entry for the story: an earlier cloud entry of the same story is replaced, never added to */
function recordCloud(store, item, branch) {
  const entry = { role: "builder", job: `#${item.id} ${item.title}`, since: new Date(store.now()).toISOString(), cloud: true, branch };
  edit(store, (entries) => [...entries.filter((one) => !(one?.cloud && jobId(one.job) === String(item.id))), entry]);
}

const git = (cwd, args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 60000, stdio: ["ignore", "pipe", "pipe"] });
/** A file a Status-update push may change; `folder`: the changelog fragments folder (false: none), slashes either way (#668) */
const statusOnly = (file, folder) => file === "README.md" || file === "CHANGELOG.md" || (file.startsWith("docs/specs/") && file.endsWith(".md"))
  || (typeof folder === "string" && file.startsWith(`${folder.replace(/\\/g, "/").replace(/\/+$/, "")}/`) && !file.slice(folder.length + 1).includes("/"));

/** The changelog fragments folder of the project at `cwd`; the default when its config can't be read (#668) */
function fragmentsFolder(cwd) {
  try { return require("../lib/config").loadConfig(cwd)?.changelog.fragments ?? "docs/changes"; } catch { return "docs/changes"; }
}

/** The branch's newest commit on origin → { sha, files }, or null when it can't be fetched (not pushed yet, offline) */
function newest(cwd, branch) {
  try {
    git(cwd, ["fetch", "-q", "origin", `+refs/heads/${branch}:refs/remotes/origin/${branch}`]);
    const sha = git(cwd, ["rev-parse", `refs/remotes/origin/${branch}`]).trim();
    const files = git(cwd, ["diff-tree", "--no-commit-id", "--name-only", "-r", "-z", "--root", sha]).split("\0").filter(Boolean);
    return { sha, files };
  } catch { return null; }
}

/** One pass over the cloud entries → the lines to print; a fetch failure is silent, never the tick's error */
function cloudReturns(store, { cwd = store.root } = {}) {
  const entries = readJson(agentsFile(store), [], { warn: () => {} });
  if (!Array.isArray(entries)) return [];
  const seen = new Set(Facts.readFacts(store.factsFile).facts.filter((fact) => fact.kind === "cloud-done").map((fact) => fact.data?.sha));
  const lines = [];
  const done = [];
  const folder = fragmentsFolder(cwd);
  for (const entry of entries.filter((one) => one?.cloud && one.branch && jobId(one.job))) {
    const head = newest(cwd, entry.branch);
    if (!head || !head.files.length || !head.files.every((file) => statusOnly(file, folder))) continue;
    const id = jobId(entry.job);
    if (!seen.has(head.sha)) {
      const recorded = store.record({ story: id, kind: "cloud-done", by: "watcher", via: "watcher", data: { branch: entry.branch, sha: head.sha } }, { reconcile: false });
      if (recorded?.error) continue;
      seen.add(head.sha);
      lines.push(`cloud build #${id} done: branch ${entry.branch} at ${head.sha.slice(0, 7)}`);
    }
    done.push(entry);
  }
  if (done.length) edit(store, (now) => now.filter((one) => !done.some((gone) => one?.cloud && one.branch === gone.branch && one.job === gone.job)));
  return lines;
}

module.exports = { recordCloud, cloudReturns, statusOnly };
