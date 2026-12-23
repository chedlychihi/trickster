// `trickster story look-shown <id>`: the main conversation says it put the pictures before the owner (#962
// value 5). The one writer of data.shownAt: one `look-asked` fact with its own clock, the story's picture labels, no working ones, newest first
// (20 at most, 80 characters each; an empty list for a story with no pictures) and the head of the story's PR (never the folder it runs in: the
// main conversation runs it from the main checkout). No PR, or a head GitHub does not answer: refused, nothing recorded. A subagent is refused.

const clip = (text) => [...String(text)].slice(0, 80).join("");

/** The story's open PR number: its link, else GitHub's PR of its branch; null when none or gh cannot be read */
function prOf(item, store, env, cwd) {
  if (item.link?.pr) return item.link.pr;
  if (!item.link?.branch) return null;
  try {
    const repo = require("../ship/context").originRepo(store.root);
    return require("../lib/gh").ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "open", "--head", item.link.branch, "--json", "number"], { env, cwd })?.[0]?.number ?? null;
  } catch { return null; }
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
  const pr = prOf(item, store, env, cwd);
  if (!pr) return fail(`#${item.id} has no open PR: the pictures belong to a PR's head, so ship it first`);
  const head = headOf(pr, store, env, cwd);
  if (!head) return fail(`the PR head of #${pr} could not be read from GitHub: nothing recorded, run it again`);
  const pictures = (item.pictures || []).filter((one) => !require("./pictures").working(one)).reverse().map((one) => clip(one.label ?? "")).filter(Boolean).slice(0, 20);
  const done = store.record({ story: String(item.id), kind: "look-asked", by: "claude", data: { pr, shownAt: new Date(store.now()).toISOString(), pictures, head } });
  if (done.error) return fail(done.error);
  out(`Pictures shown for #${item.id} (${pictures.length}); the owner's Look OK in chat is read after now`);
  return 0;
}

module.exports = { run, COMMANDS: ["look-shown"] };
