// The local merge gate of `trickster merge <pr>` (spec ship-merge, "Spec values"): before `gh pr merge`, the PR's head commit
// (fetched into the private ref refs/trickster-merge/<pid>, never trusted from FETCH_HEAD) runs in a temp worktree: the
// lanes its changed files select (docs-only PRs included; none selected: every lane) with the BASE's config, then
// `doctor --audit` with the base's baselines. A changed file whose finding count rises over the base's blocks the merge;
// every other finding is a note. Full lanes reuse matching retained green evidence; extra readers always run. The
// worktree and the ref are removed on green, red and error. Tests: test/merge/ship-merge.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const { git } = require("./context");
const { remoteBase } = require("../lib/branches");
const Status = require("./status");
const { withBase } = require("../lanes/base-worktree");
const { allLanes, makePlan, fullOnly, mergeBase, matches } = require("../lanes/plan");
const { cacheFor, runCachedLane, subset } = require("../lanes/cache");
const { isApproved, refusal, testParts } = require("../lanes/approval");
const { unapprovedText, configChanges, configAtBase, newCommands } = require("../lanes/unapproved");
const { audit } = require("../audit/run");
const { lintFile, linesOnBase } = require("../checks/cheap-gates");
const { specCasesOf } = require("../lib/config-work");
const { pidAlive } = require("../lib/parent-watch");
const REFS = "refs/trickster-merge";
const WORKTREES = { prefix: "trickster-merge-", label: "Merge gate" };
const BASELINES = ["doc-sizes.json", "near-copies.json", "test-quality.json"];
const { gateWithoutLanes } = require("../lanes/no-lanes");
const { sourceVersion, VERSION_FILES } = require("../lib/source");
const warn = (line) => console.log(`Merge gate: warning: ${line}`);
const { failing } = require("../lib/failing-tests");
// A red the gate found on the commit (a lane, or the audit): a train splits on it; any other error stops the train
const redError = (text, lane, tests) => Object.assign(new Error(text), { red: { lane, tests } });
/** Removes the private refs of merges whose process is gone */
function clearStaleRefs(root) {
  for (const ref of git(root, "for-each-ref", "--format=%(refname)", REFS).split(/\r?\n/).filter(Boolean)) {
    const pid = Number(ref.slice(REFS.length + 1));
    if (Number.isInteger(pid) && !pidAlive(pid)) try { git(root, "update-ref", "-d", ref); } catch (error) { warn(`could not remove ${ref} (${error.message.split("\n")[0]})`); }
  }
}
/** The base's baseline files, written to a new folder (a missing one is absent there): the head cannot raise a ratchet */
function baseBaselines(root, base) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-baselines-"));
  for (const name of BASELINES) {
    let text;
    try { text = git(root, "show", `${remoteBase(base)}:.trickster-baselines/${name}`); } catch { continue; }
    fs.writeFileSync(path.join(dir, name), `${text}\n`);
  }
  return dir;
}
/** Do `files` of `a` and `b` (commits) differ in no field but `version` (plain files, valid JSON)? Missing files or invalid JSON: false */
function versionOnly(root, a, b, files) {
  try {
    const withoutVersion = (ref, file) => {
      const json = JSON.parse(git(root, "show", `${ref}:${file}`));
      delete json.version;
      return json;
    };
    const plain = (ref, file) => git(root, "ls-tree", ref, "--", file).startsWith("100644 "); // a link with the same text is not a version file
    return files.every((file) => plain(a, file) && plain(b, file) && isDeepStrictEqual(withoutVersion(a, file), withoutVersion(b, file)));
  } catch { return false; } // missing files or invalid JSON never carry a parent's results
}
/** The single parent of `sha` when only version fields change in parsed version files, else null */
function versionParent(root, sha) {
  const [, parent, other] = git(root, "rev-list", "--parents", "-n", "1", sha).split(" ");
  if (!parent || other) return null;
  const files = git(root, "diff", "--name-only", "--no-renames", "-z", parent, sha).split("\0").filter(Boolean);
  if (!files.length || !files.every((file) => VERSION_FILES.includes(file))) return null;
  return versionOnly(root, parent, sha, files) ? parent : null;
}
const isBehind = (root, base, sha) => { try { git(root, "merge-base", "--is-ancestor", remoteBase(base), sha); return false; } catch { return true; } };
/** #375: the temp merge of origin/<base> into `sha` when `sha` is behind it (merge-tree, no checkout), else null; a conflict throws */
function tempMerge(root, base, sha) {
  if (!isBehind(root, base, sha)) return null;
  let tree;
  try { tree = git(root, "merge-tree", "--write-tree", "--name-only", "--no-messages", remoteBase(base), sha).split(/\r?\n/)[0]; } catch (error) {
    if (error.status !== 1) throw error;
    const files = String(error.stdout || "").split(/\r?\n/).slice(1).filter(Boolean);
    throw Object.assign(new Error(`Merge gate: ${sha.slice(0, 7)} is behind ${base} and conflicts with it in ${files.join(", ") || "its files"}; merge ${base} into the branch and ship again`), { conflict: { base, files: files.length ? files : ["its files"] } });
  }
  return git(root, "commit-tree", tree, "-p", sha, "-p", remoteBase(base), "-m", `trickster merge gate: ${base} into ${sha.slice(0, 7)}`);
}
/** #375: what runs on the merge `commit` of PR heads (`parts`: { from, lanes, files }, one per PR of a train group): per PR,
 *  the lanes of the files the rest of `commit` changed (the base, the group's other PRs), every lane of the PR when that
 *  rest changed a PR file, and the PR lanes not green on `from`; readers of moved texts cannot reuse older greens. */
function behindPlan(root, config, certified, commit, parts, readers) {
  const gated = [], why = new Map(), reused = new Map(), readerChanges = new Map(), readLines = new Set();
  for (const { from, lanes, files, tip } of parts) {
    const moved = git(root, "diff", "--name-only", "--no-renames", "-z", from, commit).split("\0").filter(Boolean);
    for (const file of moved) {
      if (VERSION_FILES.includes(file) && versionOnly(root, from, commit, [file])) continue;
      const read = readers?.([file]);
      if (read?.unread) require("../lanes/readers").readerRuns(root, read, []);
      for (const line of read?.readLines || []) readLines.add(line);
      for (const name of Object.keys(read?.readers || {})) readerChanges.set(name, file);
    }
    const overlap = moved.find((file) => files.includes(file));
    const touched = allLanes(config).map((lane) => ({ lane, file: readerChanges.get(lane.name) || moved.find((file) => matches(file, lane.files)) })).filter((one) => one.file);
    const green = new Set(Status.greenLanes(certified, from, lanes, tip ? { root: tip } : {}).map((lane) => lane.name));
    for (const lane of [...lanes, ...touched.map((one) => one.lane)]) {
      if (!gated.some((one) => one.name === lane.name)) gated.push(lane);
      const file = overlap && lanes.some((own) => own.name === lane.name) ? overlap : touched.find((one) => one.lane.name === lane.name)?.file;
      const reason = file ? `base changed ${file}` : green.has(lane.name) ? null : `no green check on ${from.slice(0, 7)}`;
      if (!reason) reused.set(lane.name, from); else if (!why.has(lane.name)) why.set(lane.name, reason);
    }
  }
  for (const name of reused.keys()) why.delete(name);
  for (const [name, file] of readerChanges) { why.set(name, `base changed ${file}`); reused.delete(name); }
  return { gated, run: gated.filter((lane) => why.has(lane.name)), why, reusedFrom: Object.fromEntries(reused), readerChanges, readLines: [...readLines] };
}
const countBy = (findings) => findings.reduce((counts, one) => counts.set(one.file, (counts.get(one.file) || 0) + 1), new Map());
/** The lanes of the head's own config whose exact command is approved in this clone (#311): only their timeout credits,
 *  and only for the files the approved command names literally (the head's globs and package.json scripts are its own) */
function approvedHeadLanes(dir, trust, pass) {
  let lanes;
  try { lanes = JSON.parse(fs.readFileSync(path.join(dir, "trickster.config.json"), "utf8").replace(/^﻿/, "")).lanes; } catch { return []; }
  return (Array.isArray(lanes) ? lanes : [])
    .filter((lane) => typeof lane?.command === "string" && !/\bnpm\b/.test(lane.command))
    .flatMap((lane) => { try { return [require("../lanes/globs").expandLane(dir, lane)]; } catch { return []; } })
    .filter((lane) => isApproved(trust, lane.command, pass, dir, lane.testGlob))
    .map((lane) => ({ command: lane.command, files: lane.command.split(/\s+/).map((word) => word.replace(/^["']|["']$/g, "")).filter((word) => word && !/[*?]/.test(word)) }));
}
/** The audit rule: [{ blocked: [finding], notes: [file] }] of the head's findings against the base's, per changed file */
async function judge(ctx, gate, { dir, base, files, baselines }) {
  const timeoutLanes = approvedHeadLanes(dir, ctx.trust, gate.config.env.pass);
  const specCases = gate.config.work ? require("../lib/workflow-mode").profileOf(ctx.root, gate.config).specCases : "block"; // the clone's active profile (#896)
  const head = audit(dir, gate.config, { baselines, timeoutLanes, specCases }).findings;
  const changed = new Set(files);
  const touched = [...new Set(head.map((one) => one.file))].filter((file) => changed.has(file));
  const before = touched.length
    ? countBy(await withBase(ctx, base, (baseDir) => audit(baseDir, gate.config, { baselines, specCases }).findings, { ...WORKTREES, commit: git(ctx.root, "rev-parse", remoteBase(base)), config: gate.config }))
    : new Map();
  const now = countBy(head);
  const blockedFiles = touched.filter((file) => now.get(file) > (before.get(file) || 0));
  return { blocked: head.filter((one) => blockedFiles.includes(one.file)),
    notes: [...new Set(head.filter((one) => !blockedFiles.includes(one.file)).map((one) => one.file || one.text))] };
}
/** judge() of `files` in `dir` against the base's baselines (the merge gate's audit, and ship's audit before its lanes, #228) */
async function auditChanged(ctx, gate, { dir, base, files }) {
  const baselines = baseBaselines(ctx.root, base);
  try { return await judge(ctx, gate, { dir, base, files, baselines }); }
  finally { fs.rmSync(baselines, { recursive: true, force: true }); }
}

/** Runs the gate for `pr` (number, headRefOid, baseRefName) against the base's `gate.config`; throws where it stops the merge.
 *  `local`: headRefOid is an unpushed commit of this clone (the dev channel's version commit), gated before its push */
async function runGate(ctx, gate, pr, { local = false, reuseFrom, proof = gate.proof } = {}) {
  const full = require("./proof").byProfile(gate, proof);
  const { root, trust } = ctx, sha = pr.headRefOid.toLowerCase(), base = pr.baseRefName || gate.config.branches.base;
  const ref = `${REFS}/${process.pid}`, short = sha.slice(0, 7);
  clearStaleRefs(root);
  try {
    if (local) git(root, "update-ref", ref, sha); // the private ref holds the unpushed commit while the gate runs
    else {
      try { git(root, "fetch", "--quiet", "origin", `+refs/pull/${pr.number}/head:${ref}`); } catch { throw new Error(`could not fetch PR #${pr.number}'s head from origin; the merge gate runs it locally`); }
      const got = git(root, "rev-parse", ref).toLowerCase();
      if (got !== sha) throw new Error(`PR #${pr.number} head moved to ${got} during the merge; run trickster merge ${pr.number} again`);
    }
    // #375: a PR behind the base runs on a temp merge with it (the train's tip already is one).
    const merged = !reuseFrom && !local && tempMerge(root, base, sha);
    // reuseFrom: the PR head (one PR) or every PR head of a train group, whose tip `sha` merges them onto the base
    const heads = [].concat(reuseFrom || []).map((one) => one.toLowerCase());
    const froms = merged ? [sha] : heads.length > 1 ? heads : heads, commit = merged || sha;
    const own = gateWithoutLanes(root, gate.config, commit); // #1193: a base without a lane
    const config = own?.config ?? gate.config, pass = config.env.pass, every = full || Boolean(own);
    return await withBase(ctx, base, async (dir) => {
      const filesOf = (head) => git(root, "diff", "--name-only", "--no-renames", "-z", mergeBase(root, base, head), head).split("\0").filter(Boolean);
      const expand = (lane) => require("../lanes/globs").expandLane(dir, lane);
      const reach = require("../lanes/helper-reach").helperReach(dir, allLanes(config)); // #710: the tree judged is the tree scanned
      const read = !every && require("../lanes/readers").readersOf(dir, allLanes(config), { base });
      const planOf = (changed, head) => {
        const baseConfig = configAtBase(root, base, head);
        const plan = makePlan(config, changed, { all: every, reach, baseConfig, configLanes: configChanges(root, base, undefined, head),
          readers: changed.length && read });
        const empty = plan.empty || !plan.lanes.length, out = empty ? fullOnly(config, baseConfig) : new Set(); // #1274
        const rest = allLanes(config).filter((lane) => !out.has(lane.name));
        return { ...plan, lanes: (empty ? rest : plan.lanes).map(expand), forced: empty ? rest.map((lane) => lane.name) : plan.forced,
          leftOut: [...new Set([...(plan.leftOut || []), ...out])] };
      };
      const parts = froms.map((from) => ({ from, files: filesOf(from) })).map((one) => ({ ...one, lanes: planOf(one.files, one.from).lanes, tip: isBehind(root, base, one.from) ? null : dir })); // a behind head is judged by its diff (#375)
      const files = parts.length ? [...new Set(parts.flatMap((one) => one.files))] : filesOf(sha);
      const certified = { trust, config: config };
      const behind = !every && parts.length && behindPlan(root, config, certified, commit, parts, read);
      const plan = planOf(files, sha), lanes = behind ? behind.gated.map(expand) : plan.lanes;
      if (behind) {
        plan.readLines = [...new Set([...(plan.readLines || []), ...behind.readLines])];
        plan.forced = [...new Set([...(plan.forced || []), ...behind.readerChanges.keys()])];
      }
      const readers = plan.readers ? require("../lanes/readers").readerRuns(dir, Object.assign(plan, { lanes }), allLanes(config)) : [];
      const shorts = froms.map((one) => one.slice(0, 7)).join(", ");
      console.log(`Merge gate: PR #${pr.number} at ${short}: lanes ${lanes.map((lane) => lane.name).join(", ")} on ${files.length} changed file${files.length === 1 ? "" : "s"}`);
      require("../lanes/plan").reachLines(plan).forEach((line) => console.log(`Merge gate: ${line}`));
      const refused = [...lanes, ...readers].map((lane) => ({ name: lane.name, command: lane.command, pass: [...new Set(pass)].sort(), why: refusal(trust, lane.command, pass, dir, lane.testGlob) }))
        .filter((row) => row.why !== null);
      if (refused.length) throw require("./away-merge").owners(unapprovedText(refused, root, `${own?.fromHead ? "The PR's own lanes run here (the base has none): approve from this PR's checkout" : `The base's lanes run here: approve from a checkout of ${base}`}, then run trickster merge ${pr.number} again. Agents never approve: report this list.`));
      const content = sourceVersion(dir), keys = Status.keysOf(certified, lanes, dir);
      const found = full || content.dirty ? new Map() : Status.findGreens(certified, commit, lanes.filter((lane) => !plan.readers?.[lane.name]?.length && (!behind || !behind.readerChanges.has(lane.name))), { root: dir, forced: plan.forced });
      const reusedFrom = {};
      if (behind) for (const name of plan.forced || []) {
        if (behind.readerChanges.has(name)) continue;
        if (found.has(name)) { behind.why.delete(name); behind.reusedFrom[name] = found.get(name).sha; }
        else behind.why.set(name, "forced lane");
      }
      if (behind) for (const lane of lanes.filter((one) => !one.files?.length && !found.has(one.name)))
        behind.why.set(lane.name, "no green check on the same tree");
      if (behind) {
        if (froms.some((one) => isBehind(root, base, one))) console.log(`Merge gate: ${shorts} ${froms.length > 1 ? "are" : "is"} behind ${base}: lanes run on the merge with ${base}`);
        for (const lane of lanes.filter((one) => behind.why.has(one.name))) console.log(`${lane.name}: ${behind.why.get(lane.name)}`);
        const kept = lanes.filter((one) => !behind.why.has(one.name)).map((one) => one.name); // #399: ship's green lanes, same content in the tip
        if (kept.length) console.log(`Merge gate: reused green ${kept.join(", ")} of ${shorts}`);
      }
      const reused = content.dirty ? [] : behind ? lanes.filter((lane) => !behind.why.has(lane.name)) : lanes.filter((lane) => found.has(lane.name));
      for (const lane of reused) reusedFrom[lane.name] = behind ? behind.reusedFrom[lane.name] : found.get(lane.name).sha;
      if (!readers.length && !content.dirty && found.size === lanes.length && Status.reusable(certified, commit, lanes, { root: dir })) console.log(`Merge gate: reused green check of ${commit.slice(0, 7)}`);
      else {
        const cache = cacheFor(trust, config.state.retentionDays);
        if (reused.length && !behind) for (const from of new Set(reused.map((lane) => found.get(lane.name).sha)))
          console.log(`Merge gate: reused green ${reused.filter((lane) => found.get(lane.name).sha === from).map((lane) => lane.name).join(", ")} of ${from}; running ${lanes.filter((lane) => !reused.includes(lane)).map((lane) => lane.name).join(", ") || "none"}`);
        for (const lane of reused) Status.save(certified, commit, [lane], { root: dir, complete: false, keys, reusedFrom });
        for (const lane of [...lanes.filter((one) => !reused.includes(one)), ...readers]) {
          console.log(`${lane.name}: running ${lane.readerFiles ? `${lane.readerFiles.length} reader files: ${lane.readerFiles.join(" ")}` : lane.command}`);
          const result = lane.readerFiles ? await require("../lanes/runner").runLane(dir, lane, { trust, pass, reuse: () => subset(lane, testParts(lane.command), lane.readerFiles) })
            : await runCachedLane(dir, lane, { trust, pass, cache, noCache: full || plan.forced?.includes(lane.name) || !lane.files?.length });
          console.log(`${lane.name}: ${result.status}${result.reason ? ` ${result.reason}` : ""}`);
          if (result.status === "red") {
            Status.invalidate(certified, commit, [lane], { root: dir, keys });
            const tail = String(result.output || "").trimEnd().split(/\r?\n/).slice(-40).join("\n");
            const error = redError(`${tail ? `${tail}\n` : ""}Merge gate red: lane ${lane.name} failed on ${short}; fix it on the branch and ship again`, lane.name, failing(result.output));
            error.red.lanes = [{ ...result, command: lane.command }];
            throw Object.assign(error, { output: result.output });
          }
          if (!lane.readerFiles && ["green", "skipped"].includes(result.status) && !content.dirty && !sourceVersion(dir).dirty)
            Status.save(certified, commit, [lane], { root: dir, complete: false, keys });
        }
      }
      const after = sourceVersion(dir);
      const unchanged = after.commit === content.commit && after.dirty === content.dirty && after.fingerprint === content.fingerprint;
      if (!unchanged) Status.invalidate(certified, commit);
      else if (!content.dirty) Status.save(certified, commit, lanes, { root: dir, keys, reusedFrom });
      const { blocked, notes } = await auditChanged(ctx, gate, { dir, base, files });
      if (blocked.length) throw redError(["Merge gate: doctor --audit finds new problems in files this PR changes:", ...blocked.map((one) => `- ${one.text}`)].join("\n"), "audit", blocked.map((one) => one.text));
      const oversize = files.filter((file) => fs.existsSync(path.join(dir, file))).flatMap((file) => lintFile(file, fs.readFileSync(path.join(dir, file), "utf8"), { ...gate.config.lint, specCases: specCasesOf(gate.config.work) }, linesOnBase(root, base, file))); // a deleted file has nothing to lint
      if (oversize.length) throw redError(["Merge gate: lint finds problems in files this PR changes:", ...oversize.map((line) => `- ${line}`)].join("\n"), "lint", oversize);
      if (notes.length) console.log(`Audit note (not blocking): ${notes.join(", ")}`);
      if (full) gate.proofSha = commit; // the merged fact records the exact full run, including a temp merge
      console.log(`Merge gate green: ${lanes.map((lane) => lane.name).join(", ")}; no new audit findings in changed files`);
      for (const name of newCommands(root, config, commit)) warn(`lane ${name}: this PR adds it or changes its command; this local check used the base branch's lanes, so the new command did not run here`);
    }, { ...WORKTREES, commit, config: gate.config });
  } finally {
    try { git(root, "update-ref", "-d", ref); } catch (error) { warn(`could not remove ${ref} (${error.message.split("\n")[0]})`); }
  }
}

/** #438 Fix 9a: the gate's lanes take a heavy slot (none when a slot holder started this process, as a check does) */
async function localGate(ctx, gate, pr, options = {}) {
  const heavy = require("../lib/heavy-slot");
  if (await heavy.holdsSlot(Number(process.env.TRICKSTER_HEAVY_HELD))) return runGate(ctx, gate, pr, options);
  const slot = await heavy.acquireHeavy({ mode: require("../lib/workflow-mode").currentMode(ctx.root, gate.config), job: "merge-gate", story: pr.number, heavySlots: gate.config.heavySlots, root: ctx.root });
  try { return await runGate(ctx, gate, pr, options); } finally { await slot.release(); }
}

module.exports = { localGate, clearStaleRefs, auditChanged, VERSION_FILES, versionParent, versionOnly };
