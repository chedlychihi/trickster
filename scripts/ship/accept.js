// What a round-cap answer approves and which CHANGES are still open (moved from approval-carry.js, which re-exports them).
// Tests: test/merge/gaps-run-22-12-unattended.test.js, test/unit/approval-carry.test.js.
const { spawnSync } = require("node:child_process");
const { get } = require("../lib/switches");

const SHA = /^[0-9a-f]{40}$/;
const ancestorOf = (root, a, b) => spawnSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: root, windowsHide: true, timeout: 8000, killSignal: "SIGKILL" }).status === 0;

/** #1172 value 16: does the orchestrator's approval at `sha` stand at `head`: that sha, or only the base merged in since */
function holds(root, config, sha, head, pr) {
  const from = String(sha).toLowerCase(), to = String(head).toLowerCase();
  if (from === to) return SHA.test(from);
  if (get(root, "approvalCarry").value !== "on") return false;
  return require("./approval-carry").carryOf(null, { root, config, base: pr?.baseRefName || config?.branches?.base || "main", headSha: to, pr, role: "card", verdictShas: { card: from }, local: !pr?.number, onlyBase: true }).carried;
}

/** The latest forced accept (round cap or split); a later merge of the story ends it: it was given for that PR (#1180) */
const latestAccept = (list, refs) => {
  const last = list.findLast((one) => refs.includes(String(one.story)) && (one.kind === "merged" || (one.kind === "approved" && one.via === "forced")));
  return last?.kind === "approved" ? last : null;
};
const CALL = "needs-security-look";
const CALLED = `a card-reviewer called for a security look (${CALL})`;
/** #1265 value 6: a card-reviewer's CHANGES whose only class is the call: no fix round */
const callOnly = (fact) => {
  const classes = [].concat(fact.data?.classes || []);
  return fact.data?.verdict === "CHANGES" && String(fact.data.role).split("/")[0] === "card-reviewer" && classes.length > 0
    && classes.every((one) => String(one).trim().toLowerCase() === CALL);
};
/** #1265 value 6: is a card-reviewer's call unanswered: only a plain security APPROVED recorded after it, at its commit or a later one, answers */
function lookCalled(list, refs, root) {
  const mine = list.filter((one) => one.kind === "verdict" && refs.includes(String(one.story)));
  return mine.some((call, at) => String(call.data?.role).split("/")[0] === "card-reviewer" && [].concat(call.data.classes || []).join(";").toLowerCase().includes(CALL)
    && !mine.slice(at + 1).some((later) => {
      const from = String(call.data.sha).toLowerCase(), to = String(later.data?.sha).toLowerCase();
      return later.data?.role === "security-reviewer" && !Object.hasOwn(later.data, "lens") && later.data.verdict === "APPROVED" && SHA.test(to) && (from === to || (SHA.test(from) && ancestorOf(root, from, to)));
    }));
}

/** #1307: a forced approval, the owner's too, stands at `head` only where `holds` says; without a commit never */
const stands = (one, root, head, { config, pr } = {}) => holds(root, config, one.data?.sha, head, pr);
const forcedAccept = (list, refs, root, head, opts) => { const one = latestAccept(list, refs); return Boolean(one) && stands(one, root, head, opts); };

/**
 * Every unanswered CHANGES, optional reviewers and older heads included. Answered by a later verdict of that role: APPROVED or
 * CHANGES at its sha, or APPROVED at a descendant or the head; or by a forced accept (the orchestrator's: card-reviewer only).
 * Old lensed verdicts never approve; the plain reviewer may answer their CHANGES.
 * #1198: a project's own agent counts only while `opts.config` (the base's) has its `stop` entry.
 * #1092: the removed isolation-reviewer's CHANGES has one successor: a later security-reviewer APPROVED at the head (or the accept).
 */
function openChanges(list, refs, root, head, opts) {
  const mine = list.filter((one) => refs.includes(String(one.story)));
  const Own = require("../lib/own-agents"), own = opts?.config ? [...Own.REVIEWERS, ...Own.stopNames(opts.config)] : null;
  return mine.filter((one, at) => one.kind === "verdict" && one.data?.verdict === "CHANGES"
    && (!own || own.includes(String(one.data.role).split("/")[0])) && !mine.slice(at + 1).some((later) => {
    // a round-cap accept or split; the orchestrator's answers the card-reviewer, including old lensed CHANGES, and nobody else
    if (later.kind === "approved") return later.via === "forced" && (later.by !== "orchestrator" || String(one.data.role).split("/")[0] === "card-reviewer") && stands(later, root, head, opts);
    if (String(one.data.role).split("/")[0] === "isolation-reviewer") return later.kind === "verdict" && later.data?.role === "security-reviewer"
      && !Object.hasOwn(later.data, "lens") && later.data.verdict === "APPROVED" && String(later.data.sha).toLowerCase() === String(head).toLowerCase();
    if (later.kind !== "verdict" || ![one.data.role, String(one.data.role).split("/")[0]].includes(later.data?.role) || String(later.data.role).includes("/") || Object.hasOwn(later.data, "lens")) return false;
    const from = String(one.data.sha).toLowerCase(), to = String(later.data.sha).toLowerCase();
    if (from === to) return ["APPROVED", "CHANGES"].includes(later.data.verdict);
    return later.data.verdict === "APPROVED" && SHA.test(to) && (to === String(head).toLowerCase()
      || (SHA.test(from) && ancestorOf(root, from, to)));
  }));
}

module.exports = { holds, latestAccept, forcedAccept, openChanges, lookCalled, callOnly, CALLED, CALL };
