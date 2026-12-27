// #715: an APPROVED counts only when the check at its full sha is green. `greenAt` answers
// that question for the story's route (the base's prGate.ci: local checks.json, or the merge's own read of the PR's runs);
// `settle` is the one writer of a non-forced `approved` fact, run at the reviewer's stop, the end of a green check and the merge.
// Every unknown (unread file or gh, a moved head, no PR) is "not green": the approval is held, never written.
// Tests: test/story/review-release.test.js, review-release-github.test.js, test/merge/review-release-merge.test.js.
const Facts = require("../story/facts");
const RC = require("../story/round-cap");
const { refOf } = require("../story/clone");
const { withItem } = require("../story/stories");
const { logEntry } = require("../story/management");
const { baseGate, gitWith, repoOf } = require("../ship/context");
const gate = require("./review-reads");

const FULL = /^[0-9a-f]{40}$/;
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const green = () => ({ state: "green" });
const none = (reason) => ({ state: "none", reason });
const unread = (reason) => ({ state: "unread", reason });

/** The green of the GitHub route: the story's PR is open at `sha` before and after the merge's own read, its required runs green */
function githubGreen(root, store, id, sha, base, timeout) {
  const number = String(gate.facts({ store }, id).findLast((one) => one.kind === "pr" && one.via !== "forced")?.data?.pr ?? "");
  if (!/^[1-9]\d*$/.test(number)) return none("the story has no PR yet");
  let repo = null;
  try { repo = repoOf(gitWith(timeout)(root, "config", "--get", "remote.origin.url")); } catch { repo = null; } // unread below
  if (!repo) return unread("origin is not a GitHub owner/repo URL");
  try {
    const ms = () => (typeof timeout === "function" ? timeout() : timeout);
    // the PR is open at `sha` first; then the merge's own decision reads the head before and after its checks (one reader, no second)
    const view = require("../lib/gh").ghJson(["pr", "view", number, "--repo", repo, "--json", "headRefOid,state"], { cwd: root, timeout: ms() });
    if (view?.state !== "OPEN") return none(`PR #${number} is ${String(view?.state).toLowerCase()}`);
    if (String(view.headRefOid).toLowerCase() !== sha) return none(`PR #${number} head ${String(view.headRefOid).slice(0, 9)} is not ${sha.slice(0, 9)}`);
    const { result, why } = require("../ship/ci-merge").decideChecks({ root }, base, repo, { number, headRefOid: view.headRefOid }, { timeout });
    return result.error ? unread(why) : why ? none(why) : green();
  } catch (error) { const why = require("../lib/error-line")(error); return error.held ? none(why) : unread(why); }
}

/**
 * Whether the check at `sha` (the full 40 characters) is green → { state: "green" } | { state: "none", reason } | { state: "unread", reason };
 * only green counts. The route is `prGate.ci` of the already fetched origin/<base> (no fetch; unreadable: local). Runs before any lock.
 */
function greenAt(root, store, id, sha, { timeout = gate.budget() } = {}) {
  let base = null;
  try { base = baseGate(root, store.config.branches.base, { fetch: false, timeout }); } catch { base = null; } // an unreadable base: the local route
  if (base?.config.prGate.ci === "github") return githubGreen(root, store, id, sha, base, timeout);
  try { return Object.hasOwn(gate.greensOf({ root, store }), sha) ? green() : none(`no green check at ${sha.slice(0, 9)} in checks.json`); } catch (error) { return unread(require("../lib/error-line")(error)); }
}

/** Whether the verdicts at `sha` are all there (a role in `carry`, #611: carried by the merge gate), the story is open and no round-cap question is */
function open(item, list, refs, sha, carry, readers) {
  const asked = require("../checks/short-path").askedOf(readers);
  const roles = [...new Set([...asked, ...(carry?.code ? ["card"] : [])])].map((role) => `${role}-reviewer`); // #1265 value 1
  const yes = (role, at) => Boolean(at) && Facts.verdictAt(list, refs, role, at) === "APPROVED"; // a carried role: its source counts in `list` too
  return Boolean(item) && item.stage !== "done" && !RC.openOf(item) && roles.every((role) => yes(role, carry?.roles?.[role.split("-")[0]]) || yes(role, sha));
}

/** A non-forced `approved` fact already stands for `sha` (a forced one never counts) */
const stands = (list, sha) => list.some((one) => one.kind === "approved" && one.via !== "forced" && String(one.data?.sha).toLowerCase() === sha);

/**
 * The only writer of a non-forced `approved` fact (by: hook | check | merge) for the story at `sha`. Written when the verdicts at
 * that sha are there (card; card and security on the risky route), the check there is green (or the story is not built, or
 * opts.green: the merge's own gate passed), no round-cap question is open, the story is not Done and no approved stands for the
 * sha; the facts are read again under the store's lock. opts: { role, agentId, green, timeout }; with `role` a held approval logs
 * its line. → { written } | { stands } (one was there) | { held: reason } | { skipped } | { error }; never throws
 */
function settle(ctx, id, sha, by, opts = {}) {
  const { root, store } = ctx;
  sha = String(sha).toLowerCase();
  try {
    const AC = require("../ship/approval-carry"), story = store.read().items.find((one) => one.id === id);
    const found = by === "merge" ? opts.carry : AC.atHead(ctx, store, story, sha); // verify git; a hook/check supplied carry is ignored
    const carry = found?.lines.length ? found : null; // #1265: a result that keeps no role is none
    const refs = [String(id), refOf(id, store.clone())];
    const facts = () => gate.facts({ store }, id);
    let readers = null;
    if (FULL.test(sha) && story && story.stage !== "done") { // #973: the diff at this sha names who has to approve
      const Short = require("../checks/short-path");
      readers = Short.readersOf(Short.pathOf(root, store, sha), story);
    }
    // #1198: every `stop` agent the base asks for at this sha has to have approved too
    const Own = require("../lib/own-gates"), base = Own.baseConfig(root, store.config, { timeout: gate.budget() });
    // unread base in a project with a `stop` agent: nothing is approved (without one the local route decides, #715 row 21)
    if (!base && Own.stopNames(store.config).length) return { skipped: true };
    const own = FULL.test(sha) && story ? Own.asked(root, base, store.config.branches.base, sha).filter(Own.stops) : [];
    const { sinceBuilt } = require("../story/steps-ship"); // #1427: with a part open, a yes from before its build counts for nothing
    const ready = (item) => open(item, sinceBuilt(item, facts()), refs, sha, carry, readers) && !AC.lookCalled(facts(), refs, root) && !AC.openChanges(facts(), refs, root, sha, { config: base || undefined }).length
      && own.every((entry) => Own.standing(root, base, sinceBuilt(item, facts()), refs, entry, sha));
    if (!FULL.test(sha) || !ready(story)) return { skipped: true };
    if (stands(sinceBuilt(story, facts()), sha)) return { stands: true };
    const timeout = opts.timeout || gate.budget(); // codeAt and greenAt share it
    let held = null;
    if (!opts.green && (gate.triggered(facts()) || gate.codeAt({ root, store }, sha, timeout))) { // built (value 8); else no check is asked
      const answer = greenAt(root, store, id, sha, { timeout });
      if (answer.state !== "green") held = answer.reason;
    }
    if (held && !opts.role) return { held };
    const shown = held ? `${opts.role}: APPROVED at ${sha.slice(0, 9)} held: ${clip(held, 250)}; it counts when the check is green at that sha` : by === "hook" ? null : `approved at ${sha.slice(0, 9)}: released by the ${by}${carry ? `; ${carry.lines.join("; ")}` : ""}`;
    let wrote = false;
    const done = store.change((list) => {
      const item = list.items.find((one) => one.id === id);
      if (!ready(item) || stands(sinceBuilt(item, facts()), sha)) return { status: 200 };
      const fact = held ? [] : [{ story: String(id), kind: "approved", by, ts: new Date(ctx.now).toISOString(), data: { sha, ...(carry ? { carried: carry.fact } : {}), ...(opts.agentId ? { agentId: opts.agentId } : {}) } }];
      wrote = !held;
      if (!shown) return { status: 200, list, facts: fact };
      const lined = withItem(list, String(id), (current) => logEntry(current, "note", shown, { by: "hook", now: ctx.now }), { now: ctx.now });
      return lined.error ? lined : { ...lined, facts: fact };
    });
    if (done.error) throw new Error(done.error); // nothing was written then (a refused change appends no fact)
    return wrote ? { written: true } : held ? { held } : { skipped: true };
  } catch (error) {
    process.stderr.write(`trickster: approval of #${id} not settled at ${sha.slice(0, 9)}: ${require("../lib/error-line")(error)}\n`);
    return { error: require("../lib/error-line")(error) };
  }
}

module.exports = { greenAt, settle, stands };
