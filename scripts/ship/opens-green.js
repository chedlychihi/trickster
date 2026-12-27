// One idempotent opener for a shipped draft (#1282). Its lock covers the fresh GitHub read and pr ready.
const path = require("node:path");
const { gh, ghJson } = require("../lib/gh");
const { read, appendRun } = require("../lib/runs");
const { withLock } = require("../lib/artifacts");
const { readChecks, runHead, refusal, clean } = require("./pr-checks");
const { latest } = require("../lanes/check-github-rules");

const fields = "number,state,isDraft,headRefOid,headRefName,baseRefName";
const train = (pr) => /^trickster-train\//i.test(String(pr.headRefName));
const storeOf = (ctx) => ctx.store || require("../story/store").openStore(ctx.root, { config: ctx.config });

/** #957: request systems missing from a draft's build while it is still a draft, before anyone opens it. */
function fullRun(ctx, repo, pr, gate, base) {
  const CS = require("../lib/ci-systems");
  if (CS.older(ctx.root, base)) return;
  try {
    const variable = CS.readVariable(ctx.root, repo);
    const of = (check) => CS.systemsFor({ config: gate.config, variable, check }).systems;
    if (of("pr").every((one) => of("build").includes(one))) return;
  } catch (error) { console.log(`${error.message}: asking for a full run`); }
  require("./full-check").label(ctx, repo, pr);
  console.log("full check: label trickster-full-check set, a full run starts");
}

function openHead(ctx, pr) {
  if (pr.isDraft && (ctx.config.prGate.ci !== "github" || !waits(ctx, pr))) throw new Error(`PR ${pr.number} is a draft: ship it first`);
  if (pr.state !== "OPEN") throw new Error(`PR #${pr.number} is ${pr.state}; merge needs an open PR`);
  if (!/^[a-f0-9]{40}$/i.test(pr.headRefOid)) throw new Error("PR has no valid head sha");
}

const runs = (store) => read(path.join(store.dir, "runs.jsonl"));

/** The one rule (spec value 3): a draft waits for its check only when its PR's last green ship row says `draft` and no
 *  later `opened` row follows. A builder's draft and one a person put back stay as they are. → those rows, by PR number */
function waitingDrafts(rows) {
  const waiting = new Map();
  for (const row of rows) {
    if (row.kind === "opened" || (row.kind === "ship" && row.status === "green" && !row.draft)) waiting.delete(row.pr);
    else if (row.kind === "ship" && row.status === "green") waiting.set(row.pr, row);
  }
  return waiting;
}

function waits(ctx, pr, store = storeOf(ctx)) {
  const row = !train(pr) && waitingDrafts(runs(store)).get(pr.number);
  return Boolean(row) && (!pr.headRefName || row.branch === pr.headRefName);
}

/** A local green never proves this. A GitHub row (a part counts) or every required run at this exact head does. */
function green(ctx, repo, pr, required, store) {
  if (read(path.join(store.dir, "runs.jsonl")).some((row) => row.kind === "check" && row.on === "github" && row.status === "green"
    && !row.dirty && row.sha === pr.headRefOid)) return true;
  required ??= require("../lib/ci-systems").atMerge(ctx.root, repo, { config: ctx.config }, pr.baseRefName || ctx.config.branches.base).config.prGate.requiredChecks;
  if (!required?.length) return false;
  const result = readChecks(ctx, repo, pr.number);
  if (result.error) return false;
  const checks = latest(result.checks, repo).filter((one) => required.includes(one.name));
  if (refusal({ checks }, required, { github: repo })) return false;
  const heads = new Map();
  return checks.every((one) => {
    const id = /\/runs\/(\d+)/.exec(one.link)?.[1];
    if (!heads.has(id)) heads.set(id, runHead(ctx, repo, one.link));
    return heads.get(id) === pr.headRefOid.toLowerCase();
  });
}

/** #1427: the letter of the part that still holds the draft of `branch`'s story, else undefined */
function heldBy(store, branch) {
  const item = branch && store.read().items.find((one) => one.stage !== "done" && one.link?.branch === branch);
  const step = item && require("../story/steps-ship").openPartStep(item);
  return step && require("../story/spec-parts").partLetter(step);
}
const stays = (pr, part) => `PR ${pr} stays a draft: Part ${part} is open`;

/** Returns the PR, still draft on red, stale or unread proof. Opening failures never change the ship's exit code. */
function open(ctx, repo, pr, { store = storeOf(ctx), shipping = false, required } = {}) {
  if (ctx.config.prGate.ci !== "github" || train(pr)) return pr;
  if (!shipping && !runs(store).some((row) => row.kind === "ship" && row.draft && row.pr === pr.number)) return pr; // never a shipped draft: GitHub is not asked
  const observed = (current) => {
    appendRun({ ...ctx, state: store.dir, branch: current.headRefName }, "opened", { sha: current.headRefOid, status: "green", started: Date.now(), extra: { pr: current.number } });
    return current;
  };
  try {
    const trust = ctx.trust || require("../lib/main-checkout").trustDir(ctx.root);
    return withLock(path.join(trust, `opens-green-${pr.number}`), () => {
      const view = () => ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", fields], { cwd: ctx.root });
      const current = { ...pr, ...view() };
      if (current.state !== "OPEN") return observed(current); // closed or merged: nothing waits to open
      if (train(current) || (current.baseRefName && current.baseRefName !== ctx.config.branches.base)) return current;
      if (!current.isDraft) return observed(current);
      if (!shipping && !waits(ctx, current, store)) return current;
      const part = heldBy(store, current.headRefName);
      if (part) {
        if (shipping) console.log(stays(current.number, part));
        return { ...current, part };
      }
      if (pr.headRefOid && current.headRefOid !== pr.headRefOid) return current;
      if (!/^[a-f0-9]{40}$/i.test(current.headRefOid)) return current;
      if (!green(ctx, repo, current, required, store)) return current;
      const after = view(); // the check and its run metadata must still describe the PR's head
      if (after.state !== "OPEN" || after.headRefOid !== current.headRefOid) return { ...current, ...after };
      if (!after.isDraft) return observed({ ...current, ...after });
      gh(["pr", "ready", String(current.number), "--repo", repo], { cwd: ctx.root });
      console.log(`PR ${current.number} opened: its check is green`);
      return observed({ ...current, isDraft: false });
    }, { timeoutMs: 60000 }); // the holder runs several GitHub calls
  } catch (error) {
    console.log(`PR ${pr.number} not opened: ${clean(error.message).replace(/\s+/g, " ").slice(0, 200)}`);
    return pr;
  }
}

/** The train: a waiting draft with a green check is opened first; still one: said; any other draft is left silently → PR or null */
function forTrain(ctx, repo, listed) {
  if (!listed.isDraft) return listed;
  if (!waits(ctx, listed)) return null;
  const pr = open(ctx, repo, listed);
  if (!pr.isDraft) return pr;
  console.log(`PR #${listed.number} left the train: draft until its check is green`);
  return null;
}

/** `next` and the watch: each waiting draft of an open story is opened when its shipped head is green, else named
 *  → [{ pr, line, waits? }]; `waits`: only its check is awaited, nothing to do. open() compares that head, so a later push that was no ship is never opened */
function readSaved(store) {
  if (store.config.prGate.ci !== "github") return [];
  const active = new Set(store.read().items.filter((one) => one.stage !== "done").map((one) => one.link?.pr));
  const waiting = [...waitingDrafts(runs(store)).values()].filter((row) => active.has(row.pr));
  const repo = waiting.length && require("./context").originRepo(store.root);
  if (!repo) return [];
  const ctx = { root: store.root, config: store.config, store };
  return waiting.flatMap((row) => {
    const got = open(ctx, repo, { number: row.pr, headRefName: row.branch, headRefOid: row.sha, isDraft: true }, { store });
    if (!got.isDraft || (got.state && got.state !== "OPEN")) return [];
    if (got.part) return [{ pr: row.pr, line: stays(row.pr, got.part), waits: true }];
    const why = got.headRefOid === row.sha ? "until its check is green" : "and its branch moved since the ship: ship again";
    return [{ pr: row.pr, line: `PR ${row.pr} is a draft ${why}`, ...(got.headRefOid === row.sha && { waits: true }) }];
  });
}

/** The watch's one call: a run read green opens its shipped draft; open() checks the head and the proof itself */
const onGreen = (store, repo, one) => { open({ root: store.root, config: store.config }, repo, { number: one.pr, headRefOid: one.head }, { store }); };

module.exports = { open, forTrain, readSaved, fullRun, openHead, onGreen };
