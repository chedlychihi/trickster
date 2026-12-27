// The builder's end check, `trickster check --no-post --story <id>` (also with --all; #904): before a
// lane it runs what ship and CI refuse (lint, audit, files another story declares), it leaves an unapproved lane to GitHub CI,
// and its runs.jsonl row carries what scripts/hooks/built-gate.js reads. Tests: test/unit/builder-end-check.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { changedFiles, areaGreen } = require("./plan");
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
  const { lintFile, linesOnBase } = require("../checks/cheap-gates");
  const problems = files.filter((file) => fs.existsSync(path.join(ctx.root, file)))
    .flatMap((file) => lintFile(file, fs.readFileSync(path.join(ctx.root, file), "utf8"), lint, linesOnBase(ctx.root, base, file)));
  problems.push(...(await auditOf(ctx, gate, base, files)).blocked.map((one) => one.text));
  const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story });
  const undeclared = require("../story/overlap").undeclaredChanges(store, story.id, files, { tree: ctx.root });
  undeclared.notes.forEach((line) => console.log(line));
  undeclared.warnings.forEach((line) => console.error(`Warning: ${line}`));
  if (ctx.config.planner?.overlap === "warn") undeclared.lines.forEach((line) => console.error(`Warning: ${line}`));
  else problems.push(...undeclared.lines);
  if (require("../story/builder-check").builderCheckOf(ctx.root, ctx.config).value !== "related") { // #1002: related leaves mechanical checks to CI
    const mech = require("../checks/mechanical").step(ctx.root, files);
    mech.shown.forEach((line) => console.log(`mechanical ${line}`));
    problems.unshift(...mech.reds);
  }
  if (isEndCheck(opts)) { // #1208: what still calls a gone thing, and the old tests with a row
    const old = require("../checks/old-tests");
    const found = old.settle({ root: ctx.root, store, item: story, base, parts: opts.part });
    if (found.note) console.log(found.note);
    problems.push(...found.refusals, ...(found.hint ? ["a part's check: add --part <letter>"] : []));
    if (!problems.length) { // #1260: on GitHub, and with none, only the early tests run on this PC
      if (require("../story/builder-check").placeOf(ctx.root, ctx.config, { here: opts.here, all: opts.all }).value === "pc") problems.push(...[await old.runRows(ctx, found.rows, files)].filter(Boolean));
      else if (found.rows.length) console.log(`old tests with a row, not run here: ${found.rows.join(" ")}`);
    }
  }
  if (isEndCheck(opts) && !problems.length) problems.push(...await require("../checks/early-tests").run(ctx, { base, files }));
  if (problems.length && ctx.cause) ctx.cause.reason = `End check red before any lane: ${problems[0]}`;
  if (problems.length) console.error(["End check red before any lane (ship or CI would refuse these):", ...problems.map((line) => `- ${line}`)].join("\n"));
  return !problems.length;
}

/** The names of the unapproved lanes left to GitHub CI, taken off the plan and printed; [] when they stop the check as ever */
function leaveOut(ctx, opts, plan, unapproved) {
  if (!unapproved.length || !isEndCheck(opts) || ctx.config.prGate.ci !== "github") return [];
  const names = unapproved.map((lane) => lane.name);
  plan.lanes = plan.lanes.filter((lane) => !names.includes(lane.name));
  for (const name of names) delete plan.readers?.[name]; // else its readers bring it back
  console.log(`not run (unapproved in this clone): ${names.join(", ")}; CI runs them`);
  return names;
}

/** The end check's own fields of its runs.jsonl row; none for any other form */
const rowOf = (opts, dirty, unapproved) => (isEndCheck(opts) ? { story: opts.story, ...(opts.part ? { part: opts.part } : {}), ...(dirty ? { dirty: true } : {}), ...(unapproved.length ? { unapproved } : {}) } : {});

/** GitHub dispatch happens before a heavy slot. null leaves the ordinary PC path in charge. */
async function githubCheck(ctx, opts, inSlot) {
  if (!isEndCheck(opts)) return null;
  const place = require("../story/builder-check").placeOf(ctx.root, ctx.config, { here: opts.here, all: opts.all });
  console.log(place.line);
  const { check, where } = place;
  if (check.note) console.log(check.note);
  if (where.note) console.log(where.note);
  if (place.value === "github") return require("./check-github").run(ctx, opts, { staticGreen, testsHere });
  let value = check.value;
  if (value === "new" && !opts.all) {
    const why = require("./test-files").unrunnable(ctx.root, require("./plan").allLanes(ctx.config), changedFiles(ctx.root, opts.base || ctx.config.branches.base));
    if (why) { console.log(`builderCheck new acts as touched: ${why}`); value = "touched"; }
  }
  if (!opts.all && value === "new") return inSlot(() => profileCheck(ctx, opts, value));
  if (!opts.all && value === "none") return profileCheck(ctx, opts, value);
  if (value === "related" && !opts.all && !opts.here) {
    const base = opts.base || ctx.config.branches.base;
    const area = areaGreen(ctx.root, { base, config: ctx.config, files: changedFiles(ctx.root, base) });
    const red = await require("../checks/early-tests").run(ctx, { base });
    if (red.length) { console.error(red.join("\n")); return 1; }
    if (!area) return 1;
    console.log("Profile related: early tests and area pages only; no lane"); return 0;
  }
  return null;
}

/** #1260 value 5: the branch's test files with their newest whole-file `tests run` on this PC; told, blocks nothing */
function testsHere(ctx, base) {
  const files = require("./test-files").testFiles(ctx.root, changedFiles(ctx.root, base));
  if (!files.length) return;
  const rows = require("../lib/runs").read(path.join(ctx.state, "runs.jsonl")).filter((row) => row.kind === "tests" && row.branch === ctx.branch && !row.names?.length);
  const green = [], rest = [];
  let system;
  for (const file of files) {
    const last = rows.findLast((row) => row.files?.includes(file));
    if (last?.status !== "green") { rest.push(file); continue; }
    system ??= last.system;
    green.push(`${file} at ${String(last.sha).slice(0, 9)}${last.dirty ? " + changes" : ""}`);
  }
  console.log([green.length ? `green on this PC (${system}): ${green.join(", ")}` : "", rest.length ? `not run here: ${rest.join(", ")}` : ""].filter(Boolean).join("; "));
}

/** #973: these profiles leave the lane proof to CI; the local row proves only this head's test files. */
async function profileCheck(ctx, opts, value) {
  const { sourceVersion } = require("../lib/source");
  const before = source(ctx.root), fingerprint = sourceVersion(ctx.root).fingerprint, started = Date.now();
  let code = 1, reason, lanes = [];
  try {
    const base = opts.base || ctx.config.branches.base;
    const files = changedFiles(ctx.root, base);
    if (!(await staticGreen(ctx, opts)) || !require("../checks/cheap-gates").cheapGates(ctx, files, { ...opts, base, endCheck: isEndCheck(opts) })) return 1;
    if (value === "none") console.log("builderCheck none: no tests run; built needs only the commit at the branch head");
    else {
      const { testFiles, testLane } = require("./test-files");
      const tests = testFiles(ctx.root, files);
      console.log(`builderCheck new: ${tests.length} added or changed test files${tests.length ? `: ${tests.join(" ")}` : "; no tests to run"}`);
      if (tests.length) {
        const lane = testLane(ctx.root, require("./plan").allLanes(ctx.config), tests, { trust: ctx.trust, pass: ctx.config.env.pass });
        lanes = [lane.name];
        const result = await require("./runner").runLane(ctx.root, lane, { trust: ctx.trust, pass: ctx.config.env.pass });
        if (result.output) console.log(result.output);
        if (result.status !== "green") { if (ctx.cause) ctx.cause.redFiles = result.failed?.length ? result.failed.map((file) => file.file) : [lane.name]; reason = result.reason || result.error || "new tests failed"; console.error(reason); return 1; }
      }
    }
    if (source(ctx.root).sha !== before.sha || sourceVersion(ctx.root).fingerprint !== fingerprint)
      throw new Error("check source changed while running (HEAD or working tree); run check again");
    code = 0;
    return code;
  } catch (error) { reason = error.message; console.error(reason); return 1; }
  finally {
    require("../lib/runs").appendRun(ctx, "check", { sha: before.sha, lanes, started, status: code === 0 ? "green" : "red", reason,
      story: opts.story, extra: { ...rowOf(opts, before.dirty, []), builderCheck: value } });
  }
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
