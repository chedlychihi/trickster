// `trickster cleanup [--dry-run]`, run by hand and when the line is reached (values 4 and 5 of docs/specs/own-cleanup.md): value 2's cleanup for
// every story of this clone whose branch or folder still stands (the rule is worktree-rule.js, the removals worktree-do.js), loose
// worktrees, saved versions, broken update backups and the archive step (daily.js), listed agents, old runs. One line per kind `<kind>: <n> removed, <n> kept`, then at most 5 `  kept <what>: <reason>`
// and `  +<n> more`; a sweep that removes nothing also names each folder and branch: `  would remove <what>`. What cannot be read removes nothing of its kind. The first sweep in a clone only prints the list.
// Tests: test/ship/own-cleanup-sweep*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { context } = require("../ship/context");
const { withLock, writeJson } = require("../lib/artifacts");
const { judge, judgeTree, listTrees, local, first } = require("./worktree-rule");
const { carryOut, dropFolder, went, readKept, finishKept, drop } = require("./worktree-do");
const { openStore } = require("./store");
const kinds = require("./cleanup-kinds");
const daily = require("./daily");

const KINDS = ["worktrees", "branches", "GitHub branches", "saved versions", "update backups", "agents", "runs", "temp folders", "draft PRs"];
const OF = { worktree: "worktrees", branch: "branches", "GitHub branch": "GitHub branches" };
const ROUTINE = /^(newest 5|current|before the current|named by)/;
const USAGE = "usage: trickster cleanup [--dry-run]";
const FIRST = "First sweep in this clone: nothing removed. Run: trickster cleanup";
const EMPTY = () => ({ removed: 0, kept: [] });

/** A held or dropped story's draft stays open: name it, never close it. */
function drafts(ctx) {
  const items = openStore(ctx.root, { config: ctx.config }).read().items;
  const repo = require("../ship/context").requireRepo(ctx);
  const prs = require("../lib/gh").ghJson(["pr", "list", "--repo", repo, "--state", "open", "--limit", "500",
    "--json", "number,state,headRefName,isDraft,isCrossRepository"], { cwd: ctx.root });
  return { removed: 0, kept: require("./draft-prs").leftovers(items, prs, repo).map((line) => ["draft", line]) };
}

/** The stories of this clone with a branch that still stands (here, on GitHub or in a folder), and the stories of listed agents; the loose folders; the report of both */
function stories(ctx, report, { dry, remote, listed }) {
  let items, found, records;
  try {
    items = openStore(ctx.root, { config: ctx.config }).read().items;
    const refs = local(ctx.root, "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin").split(/\r?\n/).filter(Boolean);
    found = { trees: listTrees(ctx.root), heads: new Set(refs.filter((one) => one.startsWith("refs/heads/")).map((one) => one.slice(11))),
      remotes: new Set(refs.filter((one) => one.startsWith("refs/remotes/origin/")).map((one) => one.slice(20))) };
    records = readKept(ctx);
    // a record goes when its story no longer links its PR, or nothing of the story is left (cleanup local: GitHub does not count)
    const stale = records.filter((record) => {
      const link = items.find((one) => one.id === record.story)?.link, branch = link?.branch;
      return !branch || link.pr !== record.pr || !(found.heads.has(branch) || found.trees.some((one) => one.branch === branch) || (remote && found.remotes.has(branch)));
    });
    records = records.filter((record) => !stale.includes(record));
    if (stale.length && !dry) drop(ctx, stale);
  } catch (error) {
    report.worktrees.kept.push(["worktrees, branches", `${found ? "the cleanup record" : items ? "git" : "the story list"} cannot be read (${first(error)})`]);
    return { trees: null, merged: new Set() };
  }
  const merged = new Set(), own = new Set();
  for (const story of items) {
    const branch = story.link?.branch;
    if (!branch) continue;
    const held = found.trees.find((one) => one.branch === branch);
    const record = records.find((one) => one.story === story.id);
    if (held === found.trees[0]) continue; // the main folder's own branch is no story's to clean
    if (!(held || found.heads.has(branch) || found.remotes.has(branch) || listed.has(story.id))) continue;
    own.add(branch);
    try {
      const verdict = judge(ctx, String(story.id), { merged: record ? { number: record.pr, head: record.head, from: record.from } : null, wait: true });
      const present = { worktree: !!held, branch: found.heads.has(branch), "GitHub branch": found.remotes.has(branch) };
      const names = { worktree: path.basename(held?.path || ""), branch: `branch ${branch}`, "GitHub branch": `GitHub branch ${branch}` };
      if (verdict.unread) {
        for (const [what, there] of Object.entries(present)) if (there) report[OF[what]].kept.push([names[what], verdict.tree.why]);
        if (verdict.merged && !present.worktree) merged.add(story.id);
        continue;
      }
      const done = carryOut(ctx, verdict, { remote, dry });
      if (done.moved.length) (report.worktrees.notes ||= []).push(...done.moved);
      for (const what of done.went) report[OF[what]].removed += 1;
      if (dry) (report.worktrees.would ||= []).push(...done.went.map((what) => (what === "worktree" ? held.path : names[what])));
      if (verdict.merged && !(present.worktree && !done.went.includes("worktree"))) merged.add(story.id); // a listed agent's entry goes at once only when no folder of its story stands
      for (const [what, why] of done.kept) report[OF[what]].kept.push([names[what], why]);
      finishKept(ctx, record, verdict, done, { remote, dry });
    } catch (error) { report.worktrees.kept.push([`#${story.id}`, `stopped: ${first(error)}`]); }
  }
  for (const tree of found.trees.slice(1).filter((one) => !own.has(one.branch))) loose(ctx, tree, found.trees, report.worktrees, { dry });
  return { trees: found.trees, merged };
}

/** A folder no story of this clone owns: named only when it has a branch; with none it goes when every commit in it is on a branch (value 3) */
function loose(ctx, tree, all, out, { dry }) {
  const name = path.basename(tree.path);
  if (tree.branch) { out.kept.push([name, `no story of this clone has the branch ${tree.branch}`]); return; }
  try {
    const verdict = judgeTree(ctx, tree, all[0].path, { story: {}, facts: [], wait: true, trees: all });
    if (!verdict.go) { out.kept.push([name, verdict.why]); return; }
    if (local(tree.path, "rev-list", "HEAD", "--not", "--branches", "--remotes", "--max-count=1")) { out.kept.push([name, "it holds a commit no branch has"]); return; }
    if (!dry) {
      const gone = dropFolder(ctx, all[0].path, tree.path, undefined, { unlock: verdict.unlock });
      if (gone.moved.length || gone.ignored) (out.notes ||= []).push(`removed ${name}${went(gone.ignored)}${gone.moved.map((line) => `; ${line}`).join("")}`);
    }
    out.removed += 1;
    if (dry) (out.would ||= []).push(tree.path);
  } catch (error) {
    out.kept.push([name, `not removed: ${first(error)}`]);
    if (error.moved?.length) (out.notes ||= []).push(`kept ${name}; ${error.moved.join("; ")}`);
  }
}

/** The lines of a report: a line per kind, at most 5 kept ones (the routine reasons last), the rest counted */
function lines(report) {
  const kinds = KINDS.filter((kind) => report[kind]);
  const out = kinds.map((kind) => `${kind}: ${report[kind].removed} removed, ${report[kind].kept.length} kept`);
  const kept = kinds.flatMap((kind) => report[kind].kept).map((one, at) => ({ one, at })).sort((a, b) => ROUTINE.test(a.one[1]) - ROUTINE.test(b.one[1]) || a.at - b.at);
  out.push(...kinds.flatMap((kind) => report[kind].would || []).map((name) => `  would remove ${name}`));
  out.push(...kept.slice(0, 5).map(({ one }) => `  kept ${one[0]}: ${one[1]}`));
  if (kept.length > 5) out.push(`  +${kept.length - 5} more`);
  out.push(...kinds.flatMap((kind) => report[kind].notes || []).map((note) => `  ${note}`));
  return out;
}

/** The archive's line of a sweep */
function archived(ctx, dry) {
  try {
    const moved = daily.archive(ctx, { dry });
    return moved === null ? "archive: skipped, an update runs" : `archive: ${moved} stories ${dry ? "to move" : "moved"}`;
  } catch (error) { return `archive: not run (${first(error)})`; }
}

/** One sweep; `dry`: nothing removed. → the lines to print; a sweep running already says so and removes nothing */
function sweep(ctx, { dry, first: firstTime = false, knob = "on" }) {
  const report = Object.fromEntries(KINDS.map((kind) => [kind, EMPTY()]));
  if (!require("../dashboard/prs").githubRepo(ctx.root, { fresh: true })) delete report["draft PRs"];
  const stop = dry || firstTime;
  const listed = new Set();
  let list = null; // the agents' list, read once and never moved aside; null: it cannot be read, its kind says so
  try { list = kinds.readPlain(path.join(ctx.state, "agents-active.json"), []); for (const one of list) listed.add(Number(/^#(\d+)/.exec(one.job || "")?.[1])); } catch (error) { list = null; }
  const locked = (run) => (stop ? run() : withLock(path.join(ctx.state, "cleanup"), run, { timeoutMs: 0 })); // a sweep that removes nothing needs no lock and writes nothing
  try {
    return locked(() => {
      const found = stories(ctx, report, { dry: stop, remote: knob !== "local", listed });
      const guard = (kind, run) => { try { report[kind] = run(); } catch (error) { report[kind].kept.push([kind, `cannot be read (${first(error)})`]); } };
      if (report["draft PRs"]) guard("draft PRs", () => drafts(ctx));
      guard("saved versions", () => (found.trees ? kinds.versions(ctx, found.trees, { dry: stop }) : EMPTY()));
      guard("update backups", () => daily.oldBackups(ctx, { dry: stop }));
      guard("agents", () => kinds.agents(ctx, found.merged, { dry: stop, list }));
      guard("runs", () => kinds.runs(ctx, { dry: stop }));
      guard("temp folders", () => require("../lib/own-temp").sweep({ dry: stop })); // #920: the run folders whose process is gone
      const moved = archived(ctx, dry); // moves texts, deletes none: the first sweep runs it too
      if (!dry && !firstTime) writeJson(path.join(ctx.state, "cleanup-ran.json"), { at: new Date().toISOString() });
      return [...(firstTime ? [FIRST] : dry ? ["Dry run: nothing removed"] : []), ...lines(report), moved];
    });
  } catch (error) {
    const holder = /locked by pid (\d+) .*?delete (.+)\)$/.exec(error.message); // [2]: the lock that is held, the sweep's or an inner one
    if (holder) return [`Another sweep is running (pid ${holder[1]}): nothing removed (if that process is not trickster, delete ${holder[2]})`];
    throw error;
  }
}

const knobOf = (ctx) => { try { return require("../lib/workflow-mode").profileOf(ctx.root, ctx.config).cleanup || "on"; } catch (error) { return "on"; } };
const ranBefore = (ctx) => fs.existsSync(path.join(ctx.state, "cleanup-ran.json"));

/** `trickster cleanup [--dry-run]`: by hand, the knob `cleanup` only limits GitHub branches (local) */
function main(args, cwd = process.cwd()) {
  if (args.some((one) => one !== "--dry-run")) throw new Error(USAGE);
  const ctx = context(cwd);
  const out = sweep(ctx, { dry: args.includes("--dry-run"), knob: knobOf(ctx) });
  out.forEach((line) => console.log(line));
  return out[0].startsWith("Another sweep") ? 1 : 0;
}

/** When the line is reached (`out` prints a line): off says nothing; the first sweep in the clone only prints; a failed sweep is one line, never a failed caller */
function atLineReached(root, out) {
  try {
    const ctx = context(root), knob = knobOf(ctx);
    if (knob === "off") { const moved = archived(ctx, false); if (!/ 0 stories/.test(moved)) out(moved); return; } // the archive has its own switch: archiveDays 0
    sweep(ctx, { dry: false, first: !ranBefore(ctx), knob }).forEach((line) => out(line));
  } catch (error) { out(`Sweep stopped: ${first(error)}`); }
}

module.exports = { main, sweep, atLineReached };
