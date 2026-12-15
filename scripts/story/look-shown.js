// `trickster story look-shown <id>`: the main conversation says it put the pictures before the owner (#962, docs/specs/look-ok-in-chat.md
// value 5). The one writer of data.shownAt: one `look-asked` fact with its own clock, the story's picture labels (20 at most, 80
// characters each; an empty list for a story with no pictures) and the head of the checkout it runs in. A subagent is refused.
const { execFileSync } = require("node:child_process");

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

/** The HEAD of the checkout the command runs in, null outside one */
function headOf(cwd) {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
}

function run(rest, { store, env, out, err, local, caller, cwd }) {
  const fail = (text) => { err(`trickster story look-shown: ${text}`); return 1; };
  if (caller()) return fail("refused for a subagent: only the main conversation says the pictures were shown");
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const item = store.read().items.find((one) => one.id === Number(target.id));
  if (!item) return fail(`No story #${target.id}`);
  const head = headOf(cwd);
  const pr = prOf(item, store, env, cwd);
  const pictures = (item.pictures || []).map((one) => clip(one.label ?? "")).filter(Boolean).slice(0, 20);
  const done = store.record({ story: String(item.id), kind: "look-asked", by: "claude", data: { ...(pr ? { pr } : {}), shownAt: new Date(store.now()).toISOString(), pictures, head } });
  if (done.error) return fail(done.error);
  out(`Pictures shown for #${item.id} (${pictures.length}); the owner's Look OK in chat is read after now`);
  return 0;
}

module.exports = { run, COMMANDS: ["look-shown"] };
