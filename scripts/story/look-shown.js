// `trickster story look-shown <id>`: the main conversation says it put the pictures before the owner (#962
// value 5). The one writer of data.shownAt: one `look-asked` fact with its own clock, the story's picture labels, no working ones, newest first
// (20 at most, 80 characters each; an empty list for a story with no pictures) and the head of the story's PR (never the folder it runs in: the
// main conversation runs it from the main checkout). No PR yet: the branch's head (#1328 value 10). No branch, or GitHub not answering:
// refused, nothing recorded. A subagent is refused.
// With the look step off (#1493) nothing is asked: before the merge it refuses, after it records `pictures-sent`.

const clip = (text) => [...String(text)].slice(0, 80).join("");

/** The story's open PR number: its link, else GitHub's PR of its branch; null when it has none, undefined when gh cannot be read */
function prOf(item, store, env, cwd) {
  if (item.link?.pr) return item.link.pr;
  try {
    const repo = require("../ship/context").originRepo(store.root);
    return require("../lib/gh").ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "open", "--head", item.link.branch, "--json", "number"], { env, cwd })?.[0]?.number ?? null;
  } catch { return undefined; }
}

/** The head of the story's local branch, null when there is none */
function branchHead(item, store) {
  try { return require("../checks/files").gitWith()(store.root, "rev-parse", "--verify", "--quiet", `refs/heads/${item.link.branch}`).trim(); } catch { return null; }
}

/** The head of the PR, as GitHub names it (what merge compares), null when it cannot be read */
function headOf(pr, store, env, cwd) {
  try {
    const repo = require("../ship/context").originRepo(store.root);
    const oid = require("../lib/gh").ghJson(["pr", "view", String(pr), ...(repo ? ["--repo", repo] : []), "--json", "headRefOid"], { env, cwd })?.headRefOid;
    return /^[a-f0-9]{40}$/i.test(oid) ? oid : null;
  } catch { return null; }
}

function run(rest, { store, env, out, err, local, caller, cwd }) {
  const fail = (text) => { err(`trickster story look-shown: ${text}`); return 1; };
  if (caller()) return fail("refused for a subagent: only the main conversation says the pictures were shown");
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const item = store.read().items.find((one) => one.id === Number(target.id));
  if (!item) return fail(`No story #${target.id}`);
  const pictures = (item.pictures || []).filter((one) => !require("./pictures").working(one)).reverse().map((one) => clip(one.label ?? "")).filter(Boolean).slice(0, 20);
  if (store.config.ui?.lookStep !== true) {
    const merged = require("./facts").readFacts(store.factsFile).facts.some((fact) => require("./facts").isWork(fact) && require("./sync").localIdOf(fact, store.clone()) === item.id);
    if (!merged) return fail("the look step is off (ui.lookStep): ask nothing; send the pictures after the merge");
    const sent = store.record({ story: String(item.id), kind: "pictures-sent", by: "claude", data: { pictures } });
    if (sent.error) return fail(sent.error);
    out(`Pictures of #${item.id} recorded as sent (${pictures.length})`);
    return 0;
  }
  if (!item.link?.pr && !item.link?.branch) return fail(`#${item.id} has no branch yet: the pictures belong to a branch's head`);
  const pr = prOf(item, store, env, cwd);
  if (pr === undefined) return fail(`GitHub could not be read for #${item.id}'s PR: nothing recorded, run it again`);
  const head = pr ? headOf(pr, store, env, cwd) : branchHead(item, store);
  if (!head) return fail(`the ${pr ? `PR head of #${pr}` : `head of branch ${item.link.branch}`} could not be read: nothing recorded, run it again`);
  const Gate = require("../ship/design-gate"), config = store.config, base = config.branches.base;
  if (Gate.on(store.root, config)) { // #1228: the check comes before the pictures
    let files;
    try {
      const git = require("../checks/files").gitWith();
      const fork = git(store.root, "merge-base", require("../checks/feature-tests").baseRef(store.root, base, git), head).trim();
      files = git(store.root, "diff", "--name-only", "--no-renames", "-z", fork, head, "--").split("\0").filter(Boolean);
    } catch { return fail(`the head ${head.slice(0, 9)} cannot be read in this clone: git fetch, then run again (nothing recorded)`); }
    const why = Gate.refusal(store.root, { store, config, story: item, base, head, files });
    if (why) return fail(`nothing recorded, show no pictures yet. ${why}`);
  }
  const done = store.record({ story: String(item.id), kind: "look-asked", by: "claude", data: { pr, shownAt: new Date(store.now()).toISOString(), pictures, head } });
  if (done.error) return fail(done.error);
  out(`Pictures shown for #${item.id} (${pictures.length}); the owner's Look OK in chat is read after now`);
  const untried = require("../ship/design-gate").notTried(store.root, { store, config, story: item, base, head });
  if (untried) out(untried);
  return 0;
}

module.exports = { run, COMMANDS: ["look-shown"] };
