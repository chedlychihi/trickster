// Rule growth belongs in the weekly retro; a rule replaced by checked code may ship with that code.
const path = require("node:path");
const { git } = require("../ship/context");
const { mergeBase, matches } = require("../lanes/plan");
const { DEFAULTS } = require("../lib/config-workflow");

// With -z a rename is `added\tdeleted\t\0old\0new\0`; count its destination without git's display quoting.
function numstat(text) {
  const words = text.split("\0"), rows = [];
  for (let at = 0; at < words.length && words[at]; at++) {
    const [added, deleted, ...name] = words[at].split("\t");
    let file = name.join("\t");
    if (!file) { at += 2; file = words[at]; }
    rows.push({ added: Number(added) || 0, deleted: Number(deleted) || 0, file });
  }
  return rows;
}

function ruleChurn(ctx, { base = ctx.config.branches.base, story } = {}) {
  const churn = ctx.config.rules?.churn;
  if (churn === false) return null;
  const options = { ...DEFAULTS.rules.churn, ...churn };
  if (ctx.branch.startsWith(options.retroBranch) || story?.tag === "retro") return null;
  const fork = mergeBase(ctx.root, base);
  // First install: the setup PR adds trickster's own rule block. The base commit decides, so a PR head cannot claim it.
  if (!git(ctx.root, "ls-tree", "--name-only", fork, "--", "trickster.config.json")) return null;
  const range = `${fork}...HEAD`;
  const rows = numstat(git(ctx.root, "diff", "--numstat", "--find-renames", "-z", range));
  const counted = rows.filter((one) => matches(one.file, options.paths));
  const added = counted.reduce((sum, one) => sum + one.added, 0), deleted = counted.reduce((sum, one) => sum + one.deleted, 0);
  if (added - deleted <= options.netMax) return null;
  const live = new Set(git(ctx.root, "diff", "--name-only", "--no-renames", "--diff-filter=AM", "-z", range).split("\0"));
  const changed = rows.filter((one) => (one.added || one.deleted) && live.has(one.file)).map((one) => one.file);
  const checked = changed.some((file) => file.startsWith("scripts/") && file.endsWith(".js") && changed.some((test) =>
    test.startsWith("test/") && test.endsWith(`/${path.posix.basename(file, ".js")}.test.js`)));
  if (checked) return null;
  return `rule-churn: +${added} -${deleted} in ${counted.length} files: a rule change deletes at least as many lines (${options.retroBranch} branches are exempt)`;
}
module.exports = { ruleChurn };
