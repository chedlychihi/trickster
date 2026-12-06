// `trickster story check [--new] [--json]` (docs/specs/self-maintaining-stories.md Flow 8, Invariants): the 8
// invariants of the story list, each break one line with its story and the command that fixes it, then the forced
// facts. Read-only on the list and the facts; each plain run saves its breaks to <state>/check-snapshot.json, and
// `--new` (the merge gate's mode) reports only breaks missing from it. Tests: test/story-invariants.test.js,
// test/journeys/story-check.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ghJson } = require("../lib/gh");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { localIdOf } = require("./sync");
const { noTick } = require("./steps");
const { inFlight, capOf, active } = require("./mains");

const MAX_OPEN = 10;
const CUT_AT = 120; // the old step limit: a text stored at it with its whole text in details was cut
const AGENT_FACTS = ["agent-started", "agent-resumed", "agent-stopped", "tests-written", "built", "approved"];
const VIA_OK = ["hook", "tool", "forced"];
const SNAPSHOT = "check-snapshot.json";
const keyOf = (one) => `${one.invariant}:${one.story}`;

/** Is the story's linked PR merged: gh's state (prs: [{ number, state }]) or a merged fact for that PR (the planner passes facts only) */
const merged = (item, facts, { prs = [], clone = null } = {}) => Boolean(item.link?.pr) && ((prs || []).some((one) => Number(one.number) === Number(item.link.pr) && one.state === "MERGED")
  || (facts || []).some((one) => one.kind === "merged" && Number(one.data?.pr) === Number(item.link.pr) && localIdOf(one, clone) === item.id));

/**
 * The breaks of the list: [{ invariant, story, cause, fix }], at most one per invariant and story, in invariant
 * order. prs: gh's [{ number, state, headRefName }], null when gh is absent (invariant 8 skipped); worktrees:
 * [{ path, branch }]; config: the caps (stories.caps.inFlightPerMain).
 */
function checkInvariants({ items = [], facts = [], prs = [], worktrees = [], clone = null, config = {} }) {
  const factsOf = new Map();
  for (const fact of facts) {
    const id = localIdOf(fact, clone);
    if (id !== null) factsOf.set(id, [...(factsOf.get(id) || []), fact]);
  }
  const has = (id, kind, pr) => (factsOf.get(id) || []).some((one) => one.kind === kind && (pr === undefined || Number(one.data?.pr) === Number(pr)));
  const prOf = (number) => (prs || []).find((one) => Number(one.number) === Number(number)) || null;
  const isMerged = (item) => merged(item, factsOf.get(item.id), { prs, clone });
  const cap = capOf(config, "inFlightPerMain");
  const found = [];
  const add = (invariant, item, cause, fix) => {
    if (!found.some((one) => one.invariant === invariant && one.story === item.id)) found.push({ invariant, story: item.id, title: item.title, cause, fix });
  };
  for (const item of items) {
    const done = item.stage === "done";
    if (!done && item.level !== "main" && isMerged(item)) add(1, item, `PR #${item.link.pr} merged, story still ${item.stage}`, "trickster story orchestrate --fix");
    const record = has(item.id, "pr") && has(item.id, "merged");
    if (done && item.level !== "main" && !record && !item.resolution && !has(item.id, "resolved")) add(2, item, "Done without a merge record (pr and merged facts) or a resolution", `trickster story fact ${item.id} merged --data '{"pr":<n>}', or trickster story resolve ${item.id} done --reason "<why no PR>"`);
    if (item.needs && (done || isMerged(item))) add(3, item, `needs-you line left after ${done ? "Done" : "the merge"}: ${String(item.needs).slice(0, 60)}`, `trickster story set ${item.id} --needs ""`);
    const open = (item.steps || []).filter((step) => !step.done && !noTick(step));
    if (open.length > MAX_OPEN) add(4, item, `${open.length} open steps (at most ${MAX_OPEN})`, `trickster story resolve ${item.id}.<step> parked --to <story>, or split the story`);
    const cut = (item.steps || []).find((step) => typeof step.details === "string" && step.text.length >= CUT_AT && step.details.length > step.text.length && step.details.startsWith(step.text));
    if (cut) add(5, item, `step ${cut.id} stored cut at ${cut.text.length} characters (its whole text in details)`, `trickster story step ${item.id} "<the whole text>", then trickster story resolve ${item.id}.${cut.id} duplicate`);
    const hand = (factsOf.get(item.id) || []).find((one) => AGENT_FACTS.includes(one.kind) && one.via !== undefined && !VIA_OK.includes(one.via));
    const agentForced = (factsOf.get(item.id) || []).find((one) => one.via === "forced" && one.agent);
    if (!hand && agentForced) add(6, item, `${agentForced.kind} fact forced by an agent (${agentForced.agent}): only the main conversation forces`, `trickster story log ${item.id} --kind note "<why it stands>"; ask the owner to review the forced fact`);
    if (hand) add(6, item, `${hand.kind} fact written by hand (via ${hand.via}, by ${hand.by})`, `trickster story log ${item.id} --kind note "<why it stands>"; the next one comes from its hook or tool`);
    const main = item.stage === "inbox" && item.parent ? items.find((one) => one.id === Number(item.parent) && one.level === "main") : null;
    if (main && inFlight({ items }, main.id).length >= cap) add(7, item, `queued in the Inbox by main #${main.id}'s cap (${cap} in flight), not in To do with a cap fact`, `trickster story triage ${item.id} accept --main ${main.id} once the main has room`);
  }
  if (prs) {
    for (const item of items) {
      const pr = item.link?.pr ? prOf(item.link.pr) : null;
      if (pr?.state === "CLOSED") add(8, item, `linked to PR #${pr.number}, closed without a merge`, `trickster story set ${item.id} --pr none --force "PR closed"`);
      const branch = pr?.state === "MERGED" ? pr.headRefName || item.link.branch : null;
      const left = branch ? worktrees.find((one) => one.branch === branch) : null;
      if (left) add(8, item, `worktree ${left.path} still on merged branch ${branch}`, `git worktree remove "${left.path}" (skill project-cleanup; then trickster story check)`);
    }
  }
  return found.sort((a, b) => a.invariant - b.invariant || a.story - b.story);
}

/** The forced facts: [{ story, fields, reason, by, ts }] */
const forcedFacts = (facts, clone) => facts.filter((one) => one.kind === "forced" || one.via === "forced")
  .map((one) => ({ story: localIdOf(one, clone) ?? one.story, fields: one.data?.fields || { kind: one.kind }, reason: one.data?.reason || "", by: one.by, ts: one.ts, ...(one.agent ? { agent: one.agent } : {}) }));

/** git and gh read for the check: { prs (null without gh), skipped (why), worktrees }; repo: the --repo gh names (the merge gate's) */
function gather(store, { env = process.env, repo = null, noGh = false } = {}) {
  let prs = null;
  let skipped = null;
  if (!noGh) try { prs = ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "all", "--limit", "500", "--json", "number,state,headRefName"], { env, cwd: store.root }) || []; } catch (error) { skipped = error.message; }
  let worktrees = [];
  try {
    const text = execFileSync("git", ["worktree", "list", "--porcelain"], { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 60000, stdio: ["ignore", "pipe", "ignore"] });
    worktrees = text.split(/\r?\n\r?\n/).map((block) => ({ path: /^worktree (.+)$/m.exec(block)?.[1], branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] })).filter((one) => one.path && one.branch);
  } catch { worktrees = []; }
  return { prs, skipped, worktrees };
}

/**
 * The whole check of a store → { breaks, fresh (new since the snapshot), skipped, forced, snapshot }. save: true,
 * false or "first" (only when there is no snapshot yet); pulled: { prs, skipped } gh already read (story orchestrate)
 */
function run(store, { env = process.env, save = true, repo = null, pulled = null } = {}) {
  const { prs, skipped, worktrees } = pulled ? { ...gather(store, { env, repo: null, noGh: true }), ...pulled } : gather(store, { env, repo });
  const { facts } = require("./facts").readFacts(store.factsFile);
  const breaks = checkInvariants({ items: store.read().items, facts, prs, worktrees, clone: store.clone(), config: store.config });
  const file = path.join(store.dir, SNAPSHOT);
  const snapshot = fs.existsSync(file) ? readJson(file, null) : null;
  const known = new Set(snapshot?.breaks || []);
  const fresh = breaks.filter((one) => !known.has(keyOf(one)));
  if (save === true || (save === "first" && !snapshot)) {
    // invariant 8 unread (no gh) keeps its known breaks, so the next run with gh does not call them new
    const kept = skipped ? [...known].filter((key) => key.startsWith("8:")) : [];
    withLock(file, () => writeJson(file, { at: new Date(store.now()).toISOString(), breaks: [...new Set([...breaks.map(keyOf), ...kept])] }));
  }
  return { breaks, fresh, skipped, forced: forcedFacts(facts, store.clone()), snapshot };
}

const lineOf = (one) => `- [${one.invariant}] #${one.story} ${one.title}: ${one.cause} → ${one.fix}`;

/** `trickster story check [--new] [--json]` → exit code; --new leaves the snapshot as it is (the gate's mode) */
function main(rest, { store, env, out }) {
  const onlyNew = rest.includes("--new");
  const result = run(store, { env, save: !onlyNew });
  const shown = onlyNew ? result.fresh : result.breaks;
  const outside = require("./copies").outsideLine(store);
  if (rest.includes("--json")) {
    out(JSON.stringify({ outside: outside ? outside.replace("Needs you: ", "") : null, breaks: shown.map(({ invariant, story, cause, fix }) => ({ invariant, story, cause, fix })), skipped: result.skipped ? [{ invariant: 8, reason: result.skipped }] : [],
      forced: result.forced, snapshot: onlyNew ? Boolean(result.snapshot) : true }, null, 2));
    return shown.length ? 1 : 0;
  }
  if (onlyNew && !result.snapshot) out("story check --new: no snapshot yet (run trickster story check): every break counts as new");
  out(shown.length ? `story check${onlyNew ? " --new" : ""}: ${shown.length} broken` : `story check${onlyNew ? " --new: nothing new" : ": clean"}`);
  for (const one of shown) out(lineOf(one));
  if (result.skipped) out(`invariant 8 skipped: gh did not answer (${result.skipped})`);
  // the #313 split promotes a story to main over the mains cap (owner 28-11): a Needs-you item, never a refusal
  const mains = store.read().items.filter(active).length;
  const most = store.config.stories?.caps?.mains ?? 7;
  if (mains > most) out(`Needs you: ${mains}/${most} active main stories (stories.caps.mains): merge or retire one (trickster story main merge|retire <id>)`);
  if (outside) out(outside);
  for (const one of result.forced) out(`forced: #${one.story} ${Object.entries(one.fields).map(([key, value]) => `${key}=${value}`).join(" ")} by ${one.by} (${one.ts || "?"}): ${one.reason}`);
  return shown.length ? 1 : 0;
}

const plural = (n) => `${n} break${n === 1 ? "" : "s"}`;
const openOrNull = (root) => { try { return require("./store").openStore(root); } catch (error) { console.log(`Story check skipped: ${error.message}`); return null; } };

/**
 * The merge gate (trickster merge, owner 28-11): a refusal naming each break new since the snapshot on the merging
 * PR's own stories (its linked story, the stories linked to its number or branch), else null; drift elsewhere and
 * invariant 5 (cut text, until part 2 stops the cut) never block. No snapshot yet: today's breaks become it and pass.
 */
function gate(root, { env = process.env, repo = null, pr = {}, story = null } = {}) {
  const store = openOrNull(root);
  if (!store) return null;
  const { breaks, fresh, snapshot } = run(store, { env, save: "first", repo });
  const own = new Set(store.read().items.filter((item) => item.id === story?.id || (pr.number && item.link?.pr === pr.number)
    || (pr.headRefName && item.link?.branch === pr.headRefName)).map((item) => item.id));
  const blocking = snapshot ? fresh.filter((one) => own.has(one.story) && one.invariant !== 5) : [];
  if (blocking.length) return [`Merge refused: ${plural(blocking.length)} new on this PR's stories since the last trickster story check:`,
    ...blocking.map(lineOf), "Fix them, or run trickster story check to record them as known, then merge again."].join("\n");
  console.log(breaks.length ? `story check: ${plural(breaks.length)} known, none new on this PR's stories (trickster story check)` : "story check: clean");
  return null;
}

/** After a merge: the snapshot refreshed, so what the merge leaves (its worktree, a story not yet Done) is known */
function refresh(root, { env = process.env, repo = null } = {}) {
  const store = openOrNull(root);
  try { if (store) run(store, { env, repo, save: true }); } catch (error) { console.log(`Story check snapshot not refreshed: ${error.message}`); }
}

/** Session start (story orchestrate): the check saved as the snapshot; its count in Needs you, never a block */
function sessionLines(store, pulled) {
  const { breaks } = run(store, { save: true, pulled });
  const outside = require("./copies").outsideLine(store);
  return [breaks.length ? `Needs you: story check: ${plural(breaks.length)} (trickster story check)` : "story check: clean", ...(outside ? [outside] : [])];
}

module.exports = { merged, checkInvariants, forcedFacts, run, main, gate, refresh, sessionLines };
