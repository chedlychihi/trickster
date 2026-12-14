// The builder's end check, `trickster check --no-post --story <id>` (also with --all; #904, docs/specs/builder-end-check.md): before a
// lane it runs what ship and CI refuse (lint, audit, files another story declares), it leaves an unapproved lane to GitHub CI,
// and its runs.jsonl row carries what scripts/hooks/built-gate.js reads. Tests: test/unit/builder-end-check.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { changedFiles } = require("./plan");
const { source, baseGate } = require("../ship/context");
const { linkedStory } = require("../ship/story");
const { specCasesOf } = require("../lib/config-work");
const Status = require("../ship/status");

/** The one form that proves a build: never --light, one lane, or CI's own `check --no-post` (no story) */
const isEndCheck = (opts) => Boolean(opts.noPost && opts.story !== undefined && !opts.light && !opts.lane);

const auditOf = (ctx, gate, base, files) => require("../ship/merge-gate").auditChanged(ctx, gate, { dir: ctx.root, base, files });

/** Lint, audit and undeclared changes of the branch's files, every problem printed → true when none stops the check */
async function staticGreen(ctx, opts) {
  const base = opts.base || ctx.config.branches.base;
  const files = changedFiles(ctx.root, base);
  let gate; // as ship: the base's config; none there (the install PR): its own
  try { gate = baseGate(ctx.root, base, { fetch: false }); } catch { gate = { config: ctx.config }; }
  const lint = { ...gate.config.lint, specCases: specCasesOf(gate.config.work) };
  const { lintFile } = require("../checks/cheap-gates");
  const problems = files.filter((file) => fs.existsSync(path.join(ctx.root, file)))
    .flatMap((file) => lintFile(file, fs.readFileSync(path.join(ctx.root, file), "utf8"), lint));
  problems.push(...(await auditOf(ctx, gate, base, files)).blocked.map((one) => one.text));
  const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story });
  const undeclared = require("../story/overlap").undeclaredChanges(store, story.id, files);
  undeclared.notes.forEach((line) => console.log(line));
  if (ctx.config.planner?.overlap === "warn") undeclared.lines.forEach((line) => console.error(`Warning: ${line}`));
  else problems.push(...undeclared.lines);
  if (problems.length) console.error(["End check red before any lane (ship or CI would refuse these):", ...problems.map((line) => `- ${line}`)].join("\n"));
  return !problems.length;
}

/** The names of the unapproved lanes left to GitHub CI, taken off the plan and printed; [] when they stop the check as ever */
function leaveOut(ctx, opts, plan, unapproved) {
  if (!unapproved.length || !isEndCheck(opts) || ctx.config.prGate.ci !== "github") return [];
  const names = unapproved.map((lane) => lane.name);
  plan.lanes = plan.lanes.filter((lane) => !names.includes(lane.name));
  console.log(`not run (unapproved in this clone): ${names.join(", ")}; CI runs them`);
  return names;
}

/** The end check's own fields of its runs.jsonl row; none for any other form */
const rowOf = (opts, dirty, unapproved) => (isEndCheck(opts) ? { story: opts.story, ...(dirty ? { dirty: true } : {}), ...(unapproved.length ? { unapproved } : {}) } : {});

/** GitHub dispatch happens before a heavy slot. null leaves the ordinary PC path in charge. */
async function githubCheck(ctx, opts) {
  if (!isEndCheck(opts)) return null;
  const where = require("../lib/workflow-mode").checksOf(ctx.root, ctx.config);
  if (where.note) console.log(where.note);
  if (require("../story/builder-check").builderCheckOf(ctx.root, ctx.config).value === "related") {
    console.log("Profile related: only the affected test files on the PC; no larger check"); return 0;
  }
  if (where.value !== "github" || opts.here) return null;
  return require("./check-github").run(ctx, opts, { staticGreen });
}

/** #438 Fix 9d: `check --light` audits the files the branch changed, as ship does; a new finding is red (1), else 0 */
async function audited(ctx, opts) {
  if (!opts.light) return 0;
  const base = opts.base || ctx.config.branches.base;
  const { blocked } = await auditOf(ctx, { config: ctx.config }, base, changedFiles(ctx.root, base));
  if (!blocked.length) return 0;
  console.error(["Audit red: doctor --audit finds new problems in files this branch changes:", ...blocked.map((one) => `- ${one.text}`)].join("\n"));
  if (!opts.noPost) Status.invalidate(ctx, source(ctx.root).sha);
  return 1;
}

module.exports = { isEndCheck, staticGreen, leaveOut, rowOf, audited, githubCheck };
