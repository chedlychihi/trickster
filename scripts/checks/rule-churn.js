// Rule growth belongs in the weekly retro; a rule replaced by checked code may ship with that code.
const path = require("node:path");
const { git } = require("../ship/context");
const { mergeBase, matches } = require("../lanes/plan");
const { DEFAULTS } = require("../lib/config-workflow");

function ruleChurn(ctx, { base = ctx.config.branches.base, story } = {}) {
  const churn = ctx.config.rules?.churn;
  if (churn === false) return null;
  const options = { ...DEFAULTS.rules.churn, ...churn };
  if (ctx.branch.startsWith(options.retroBranch) || story?.tag === "retro") return null;
  const fork = mergeBase(ctx.root, base);
  const rows = git(ctx.root, "-c", "core.quotepath=false", "diff", "--numstat", "--find-renames", `${fork}...HEAD`).split(/\r?\n/)
    .filter(Boolean).map((line) => { const [added, deleted, ...name] = line.split("\t"); return { added: Number(added) || 0, deleted: Number(deleted) || 0, file: name.join("\t") }; });
  const counted = rows.filter((one) => matches(one.file, options.paths));
  const added = counted.reduce((sum, one) => sum + one.added, 0), deleted = counted.reduce((sum, one) => sum + one.deleted, 0);
  if (added - deleted <= options.netMax) return null;
  const changed = rows.filter((one) => one.added > 0).map((one) => one.file);
  const checked = changed.some((file) => file.startsWith("scripts/") && file.endsWith(".js") && changed.some((test) =>
    test.startsWith("test/") && test.endsWith(`/${path.posix.basename(file, ".js")}.test.js`)));
  if (checked) return null;
  return `rule-churn: +${added} -${deleted} in ${counted.length} files: a rule change deletes at least as many lines (${options.retroBranch} branches are exempt)`;
}
module.exports = { ruleChurn };
