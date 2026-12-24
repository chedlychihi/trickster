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
  if (pr.isDraft && (ctx.config.prGate.ci !== "github" || !shipped(ctx, pr))) throw new Error(`PR ${pr.number} is a draft: ship it first`);
  if (pr.state !== "OPEN") throw new Error(`PR #${pr.number} is ${pr.state}; merge needs an open PR`);
  if (!/^[a-f0-9]{40}$/i.test(pr.headRefOid)) throw new Error("PR has no valid head sha");
}

/** A builder's unshipped draft still gets the original merge refusal. A link alone is no shipped fact. */
function shipped(ctx, pr, store = storeOf(ctx)) {
  if (train(pr)) return false;
  if (read(path.join(store.dir, "runs.jsonl")).some((row) => row.kind === "ship" && row.status === "green" && row.pr === pr.number
    && (!pr.headRefName || row.branch === pr.headRefName))) return true;
  const { facts } = require("../story/facts").readFacts(store.factsFile);
  const ids = new Set(store.read().items.filter((one) => one.link?.pr === pr.number && (!pr.headRefName || one.link?.branch === pr.headRefName)).map((one) => one.id));
  return facts.some((fact) => fact.kind === "shipped" && fact.data?.pr === pr.number
    && (!pr.headRefName || fact.data?.branch === pr.headRefName) && ids.has(require("../story/sync").localIdOf(fact, store.clone())));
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

/** Returns the PR, still draft on red, stale or unread proof. Opening failures never change the ship's exit code. */
function open(ctx, repo, pr, { store = storeOf(ctx), shipping = false, required } = {}) {
  if (ctx.config.prGate.ci !== "github" || train(pr)) return pr;
  if (!shipping && !shipped(ctx, pr, store)) return pr;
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

/** `next` opens what still waits: a shipped draft of an open story, not opened and not read red at that head */
function readSaved(store, answers = {}) {
  if (store.config.prGate.ci !== "github") return;
  const rows = read(path.join(store.dir, "runs.jsonl")), opened = new Set(rows.filter((one) => one.kind === "opened").map((one) => one.pr));
  const active = new Set(store.read().items.filter((one) => one.stage !== "done").map((one) => one.link?.pr));
  const red = new Set(Object.values(answers).filter((one) => one.state === "red").map((one) => `${one.pr} ${one.head}`));
  const last = new Map(rows.filter((one) => one.kind === "ship" && one.status === "green" && one.pr).map((one) => [one.pr, one]));
  const waiting = [...last.values()].filter((one) => one.draft && active.has(one.pr) && !opened.has(one.pr) && !red.has(`${one.pr} ${one.sha}`));
  const repo = waiting.length && require("./context").originRepo(store.root);
  if (!repo) return;
  const ctx = { root: store.root, config: store.config, store };
  for (const one of waiting) open(ctx, repo, { number: one.pr, headRefOid: one.sha }, { store });
}

/** The watch's one call: a run read green opens its shipped draft; open() checks the head and the proof itself */
const onGreen = (store, repo, one) => { open({ root: store.root, config: store.config }, repo, { number: one.pr, headRefOid: one.head }, { store }); };

module.exports = { open, shipped, readSaved, fullRun, openHead, onGreen };
