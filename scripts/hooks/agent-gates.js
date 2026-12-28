// What records a reviewer's verdict (#84 Part 0; #884):
// the verdict is valid only on the branch's full head sha and with the lens its brief named; `trickster verdict` (scripts/story/verdict.js)
// calls `judge` with `command: true` and a refused verdict writes nothing; the agent-stop hook calls it for a stop, which records no
// verdict from text: a `verdict:` line leaves a finding telling the agent to run the command; a stop with no verdict line at all (#876) is no report: no fact, no round,
// a "no verdict yet" note, a "No verdict" note and line at a role's second one; the CHANGES rounds since the story's reset (scripts/story/route.js `rounds`) past `review.fixRounds` make the
// round-cap question (scripts/story/round-cap.js), written in the same store change as the verdict fact, so two stops at
// once make one question; an open question holds back every approval from the hook. Only the listed reviewer roles give
// verdicts. Tests: test/story/guardrails-rounds.test.js, guardrails-counting.test.js, guardrails-threats.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Facts = require("../story/facts");
const { rounds, due } = require("../story/route");
const RC = require("../story/round-cap");
const { isRoundCap } = require("../story/steps");
const { withItem } = require("../story/stories");
const { logEntry } = require("../story/management");
const { findingsOf, classesOf } = require("../story/fact-lines");
const { refOf } = require("../story/clone");
const Own = require("../lib/own-agents"), OwnGates = require("../lib/own-gates");

/** One spelling of a folder (8.3 short names, case, links): the root and git's state dir may differ (#452) */
const real = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };

const CORE = ["card-reviewer", "security-reviewer", "ux-reviewer"];
const { reviewersOf, gatedRoles } = require("../lib/own-agents");
const WHY = "no valid verdict line";
const NOT_RECORDED = "verdict not recorded: run trickster verdict <APPROVED|CHANGES> --sha <head> (the full 40-character sha; a verdict: text line records nothing)";
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The listed reviewer roles: the core ones and the project's own `stop` agents (#1198: callers pass the base's entries, own-agents.js) */

/** The brief's story ids: the distinct ids of its `card on story #<id>` lines, else the one its first line names, else every
 * distinct `#<id>` in it. A number after PR, pull request or issue never names a story (#1273 value 6) */
function idsIn(text) {
  const distinct = (found) => [...new Set([...found].map((one) => Number(one[1])))];
  const own = text.replace(/\b(?:PRs?|pull requests?|issues?)\s*#\d+/gi, "");
  const cards = distinct(own.matchAll(/\bcard on story #(\d+)(?!\d)/gi));
  if (cards.length) return cards;
  const first = distinct((own.trim().split("\n")[0] || "").matchAll(/#(\d+)(?!\d)/g));
  return first.length === 1 ? first : distinct(own.matchAll(/#(\d+)(?!\d)/g));
}

/** { story } the open story the brief names (a reviewer's also a Done one: its verdict still counts, #84 Part 0), else { why }; never a guess among several ids */
function storyIn(prompt, items, { done = false } = {}) {
  const ids = idsIn(String(prompt || ""));
  if (!ids.length) return { why: "names no story" };
  if (ids.length > 1) return { why: `names ${ids.length} stories (${ids.slice(0, 5).map((id) => `#${id}`).join(", ")}${ids.length > 5 ? ", …" : ""})` };
  const story = items.find((item) => item.id === ids[0]);
  if (!story) return { why: `names #${ids[0]}, which is not on the story list` };
  return story.stage === "done" && !done ? { why: `names #${ids[0]}, which is Done` } : { story };
}

const fixRoundsOf = (config) => (Number.isInteger(config.review?.fixRounds) && config.review.fixRounds >= 1 && config.review.fixRounds <= 5 ? config.review.fixRounds : 2);

/** The head commit of the branch the story's agent was started on (the card's brief names it), or null when none is known or it does not resolve */
const briefBranch = (ctx, id) => Facts.readFacts(ctx.store.factsFile).facts.findLast((one) => ["agent-started", "agent-resumed", "codex-started"].includes(one.kind) && Number(String(one.story).replace(/^[a-z]-/, "")) === id && one.data?.branch)?.data.branch;
/** #1142: why no branch head is known: the brief names no branch (the form it needs), or one that is not a local branch */
function noBranchWhy(ctx, id) {
  const branch = briefBranch(ctx, id);
  return branch ? `branch ${branch} is not a local branch here` : `the branch of its brief does not resolve: start the brief with "Job card on story #${id}, branch <branch>" (trickster story card brief ${id} prints it)`;
}
function branchHead(ctx, id) {
  const branch = briefBranch(ctx, id);
  if (!branch || !/^[\w./][\w./-]*$/.test(branch)) return null;
  const head = require("./review-gate").headOf(ctx, branch); // refs/heads/<branch> only: never a tag, HEAD or an alias of the base (#420)
  return head ? { branch, head } : null;
}

/** Does the story's branch (the brief's, else its linked one) change a screen file? */
function holdsScreen(ctx, story) {
  const branch = branchHead(ctx, story.id)?.head || (story.link?.branch && require("./review-gate").headOf(ctx, story.link.branch));
  return Boolean(branch) && Boolean(ctx.store.config.ui) && require("../ship/design-gate").screenAt(ctx.root, ctx.store.config, ctx.store.config.branches.base, branch);
}

/** The classes of the story's earlier verdict facts (#438 Fix 9b), each in its first spelling, compared lowercased and trimmed */
function earlierClasses(ctx, id, skip = () => false) {
  const refs = [String(id), refOf(id, ctx.store.clone())];
  const seen = new Map();
  for (const one of Facts.readFacts(ctx.store.factsFile).facts) {
    if (one.kind !== "verdict" || !refs.includes(String(one.story)) || skip(one)) continue;
    // #1265 value 6: the call for a security look is no bug class: never a repeat
    for (const name of classesOf([].concat(one.data?.classes || []))) if (!name.toLowerCase().includes(require("../ship/accept").CALL) && !seen.has(String(name).trim().toLowerCase())) seen.set(String(name).trim().toLowerCase(), String(name).trim());
  }
  return seen;
}

/** After Waiting merge (#410: derived stage merge, no builder or test-writer at work, a non-forced pr fact): the PR number as a string, else null */
function lateAt(ctx, id, item, branch) {
  if (item?.stage !== "merge") return null;
  const refs = [String(id), refOf(id, ctx.store.clone())];
  const facts = Facts.readFacts(ctx.store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
  // an open PR is always merge since #438 (derived): a fix round is a builder or test-writer started and not yet stopped
  const working = new Set();
  for (const one of facts) {
    const role = one.data?.role;
    if (["agent-started", "agent-resumed"].includes(one.kind) && ["builder", "test-writer"].includes(role)) working.add(role);
    if (one.kind === "agent-stopped") working.delete(role);
  }
  if (working.size) return null;
  // #1142: a pr fact of a merged or closed PR, or of another branch than the agent's brief, is never the verdict's PR
  // (a merge or close of the story after a pr fact ended that PR's round; a new PR writes a newer pr fact)
  const ended = (at) => facts.slice(at + 1).some((later) => ["merged", "closed"].includes(later.kind));
  const fact = facts.findLast((one, at) => one.kind === "pr" && one.via !== "forced" && !ended(at) && !require("../story/links").staleMerge(item, Number(one.data?.pr)) && (!branch || !one.data?.branch || one.data.branch === branch));
  const number = String(fact?.data?.pr ?? "");
  return /^[1-9]\d*$/.test(number) ? number : null;
}

/** The `Lens: <name>` line of the brief this agent was started with: on its entry, else the one agents-entry.js pick() found (ctx.lens) */
const briefLens = (ctx, mine) => (mine ? mine.lens : ctx.lens) || null;

/**
 * A reviewer's verdict: the report's own line when valid → { role, verdict, sha, … }, else the fail-closed CHANGES fact on
 * the head ("unknown" when the branch does not resolve); `bad` gets each reason as a finding
 */
function verdictOf(ctx, { id, item, role, mine, parsed, bad, findings, fixed, agentId, codex }) {
  const said = parsed.verdict;
  let head = codex || branchHead(ctx, id);
  // #410: after Waiting merge the judged head is the PR's, read live: it is open and on the story's branch (null: gh failed, no verdict fact at all)
  const number = !codex && said && head ? lateAt(ctx, id, item, head.branch) : null;
  let closed = null;
  let also = null; // gh down: the local head, the second place a CHANGES or BLOCKED lands
  if (number) {
    const live = require("./verdict-head").liveHead(ctx, number); // #858: git first (state and branch null: unknown), then GitHub
    // gh down: an APPROVED approves nothing (no fact); CHANGES and BLOCKED keep their fail-closed fact, at the full sha the reviewer judged
    // (the PR head, which the local branch may be ahead of), else the local head
    if (live.failed) {
      if (said.verdict === "APPROVED") { bad.push({ line: "", kind: "verdict", why: `GitHub could not be read for PR #${number} (${live.failed}): no approval recorded, report again when gh answers` }); return null; }
      if (/^[0-9a-f]{40}$/i.test(said.sha) && said.sha.toLowerCase() !== head.head.toLowerCase()) { also = head.head; head = { branch: head.branch, head: said.sha }; }
    }
    else if (live.state === null || (live.state === "OPEN" && live.branch === head.branch)) head = { branch: head.branch, head: live.head };
    else { closed = `PR #${number} is ${live.state === "OPEN" ? `on ${live.branch}, not ${head.branch}` : String(live.state).toLowerCase()}`; head = null; }
  }
  const line = said && `verdict: ${said.verdict} sha=${said.sha}${said.lens ? ` lens=${said.lens}` : ""}`;
  const late = said && head && !codex && head.head.toLowerCase() === said.sha.toLowerCase() && require("./review-gate").pushFirst(ctx, item, head.branch, head.head); // #1273 value 7
  const wrong = !said ? null : !head ? `no verdict fact: ${closed || noBranchWhy(ctx, id)}` : late ? late
    : !head.head.toLowerCase().startsWith(said.sha.toLowerCase()) ? `its sha is not the head of ${head.branch} (${head.head.slice(0, 9)})`
      : head.head.toLowerCase() !== said.sha.toLowerCase() ? `no verdict fact: the sha is not the full head of ${head.branch} (#392)`
        : (said.lens || null) !== (codex ? null : briefLens(ctx, mine)) ? `its lens (${said.lens || "none"}) is not the lens its brief named (${briefLens(ctx, mine) || "none"})` : null;
  const short = Boolean(wrong && head && head.head.toLowerCase().startsWith(said.sha.toLowerCase()) && head.head.toLowerCase() !== said.sha.toLowerCase());
  if (short) process.stderr.write(`trickster: verdict refused: sha=${said.sha} is not the full 40-character head sha of ${head.branch} (${head.head}): report the full sha\n`);
  if (wrong) bad.push({ line, kind: short ? "verdict-sha" : "verdict", why: wrong });
  const early = said && !wrong ? earlierClasses(ctx, id) : new Map();
  const repeats = (said?.classes || []).filter((name) => early.has(name.toLowerCase()));
  const refused = repeats.length > 0 && !fixed;
  if (refused) bad.push({ line, kind: "verdict", why: `the class "${repeats[0]}" came up in an earlier round: add --design-fix <file or function> (earlier classes: ${[...early.values()].join("; ")})` });
  if (said && !wrong && !refused) return { said, data: { role: said.lens ? `${role}/${said.lens}` : role, verdict: said.verdict, sha: head.head, ...(agentId ? { agentId } : {}), ...(said.classes ? { classes: said.classes } : {}), ...(said.proposals ? { proposals: said.proposals } : {}), ...(said.lenses ? { lenses: said.lenses } : {}), ...(said.untried ? { untried: said.untried } : {}), ...(said.verdict === "BLOCKED" ? { findings: findings.length } : {}) }, valid: true, also };
  if (refused) return { said: null, data: { role, verdict: "CHANGES", sha: head.head, why: "repeat class without --design-fix (naming a file or function)" }, valid: false };
  return { said: null, data: { role, verdict: "CHANGES", sha: head?.head ?? "unknown", why: WHY }, valid: false };
}

/** The item with one finding entry per refused line or verdict (`bad`: { line, why }) */
function findingsFor(item, bad, now) {
  let next = item;
  // a cause the hand-back passed already stands as a finding (fact-refusals.js logCause): never a second one
  const told = new Set(item.log?.filter((entry) => entry.type === "finding").map((entry) => entry.text));
  for (const one of bad) if (!told.has(`fact line not recorded, the hand-back passed it: ${one.why}`.slice(0, 300))) { const e = logEntry(next, "finding", clip(one.line ? `fact line not recorded: "${clip(one.line, 150)}": ${one.why}` : `verdict line not recorded: ${one.why}`, 300), { by: "hook", now, fields: { sha: /commit=([0-9a-f]{7,40})/i.exec(one.line)?.[1] || "none" } }); if (!e.error) next = e.item; }
  return next;
}

/**
 * The reviewer stop's whole outcome under the story store's lock: the report entry, the verdict fact, the round-cap
 * question; then the approved fact when the report allows it. io: { fact, note, failed } of the hook.
 */
function judge(ctx, io, { id, role, agentId, report, mine, input, parsed, bad, command = false, fixed = false, findings: supplied = [], codex = null }) {
  const reviewer = reviewersOf(OwnGates.configFor(ctx.root, ctx.store.config, role)).includes(role);
  // the whole report is read from where its verdict was parsed: the hand-back (kept on the entry), else the last message (#755)
  const handed = Boolean(mine?.handed || mine?.lines?.length); // #884: a hand-back keeps its findings even with no trailing fact lines
  let findings = command ? supplied : handed ? mine.findings : findingsOf(input.last_assistant_message);
  const item = ctx.store.read().items.find((one) => one.id === id);
  let result = command && !codex ? verdictOf(ctx, { id, item, role, mine, parsed, bad, findings, fixed, agentId }) : null;
  if (command && !codex && !result?.valid) { // no fact, no round: one finding says why (as #854), the reviewer retries
    if (!bad.length) bad.push({ line: "", kind: "verdict", why: WHY });
    ctx.store.change((list) => withItem(list, String(id), (current) => ({ item: findingsFor(current, bad, ctx.now) }), { now: ctx.now }), { lockMs: 40000 });
    return { refused: bad.map((one) => one.why).join("; ") };
  }
  // #884: a stop records no verdict from text; one after the agent's own command adds nothing, one with a text line says to run it
  const own = reviewer && !command && agentId ? Facts.readFacts(ctx.store.factsFile).facts.findLast((one) => one.kind === "verdict" && one.data?.agentId === agentId) : null;
  const judged = Boolean(own);
  if (judged) for (let at = bad.length - 1; at >= 0; at--) if (bad[at].kind === "stray" && /^verdict:/i.test(bad[at].line)) bad.splice(at, 1); // a text verdict line after the command is nothing
  // the report's findings reach an open round-cap question the command opened before the report existed (same sha: the question joins them)
  const late = own?.data.verdict === "CHANGES" && findings.length > 0 ? own : null;
  // the report's reading of a CHANGES the agent recorded by command (#884): a must-fix finding, as a finding, the fact stays (a repeat class is checked by the command, verdict.js)
  if (own?.data.verdict === "CHANGES" && findings.length === 0) bad.push({ line: "", kind: "verdict", why: "CHANGES needs at least one must-fix finding; use APPROVED with Later: ideas" });
  const wrote = reviewer && !command && !judged && Boolean(parsed.text || bad.some((one) => one.kind === "stray"));
  if (wrote) { bad.push({ line: "", kind: "verdict-text", why: NOT_RECORDED }); process.stderr.write(`trickster: ${NOT_RECORDED}\n`); }
  // #876: no verdict line at all (not malformed, not stray): a reviewer that stopped to wait; no fact, no round, a note
  const silent = reviewer && !command && !judged && !wrote;
  const at = new Date(ctx.now).toISOString();
  const refs = [String(id), refOf(id, ctx.store.clone())];
  let added = result && { story: String(id), kind: "verdict", by: "hook", ts: at, data: result.data };
  const second = result?.also && { ...added, data: { ...result.data, sha: result.also } }; // gh down (#410): the local head too, a wrong or stale sha leaves no approval standing there
  const done = ctx.store.change((list) => {
    if (codex) { // Re-read under the same lock as the append: moved head, revoked role and concurrent runs write nothing.
      const refused = codex.validate();
      if (refused) return { refused };
      const counted = require("../story/steps-ship").sinceBuilt(list.items.find((one) => one.id === id), Facts.readFacts(ctx.store.factsFile).facts.filter((one) => refs.includes(String(one.story))));
      if (counted.some((one) => one.kind === "verdict" && one.by === "codex" && one.data?.role === role && one.data.sha === codex.head)) return { duplicate: true };
      result = verdictOf(ctx, { id, item: list.items.find((one) => one.id === id), role, mine, parsed, bad, findings, fixed, agentId, codex });
      if (!result?.valid) return { refused: bad.map((one) => one.why).join("; ") || WHY };
      codex.lows();
      added = { story: String(id), kind: "verdict", by: "codex", via: "tool", ts: at, data: result.data };
    }
    const changed = withItem(list, String(id), (current) => {
      let next = current;
      next = findingsFor(next, bad, ctx.now);
      if (silent) {
        const earlier = next.log.filter((one) => String(one.text).startsWith(`no verdict yet: ${role} `));
        const since = earlier.length ? Date.parse(earlier[earlier.length - 1].at) : 0;
        const judged = Facts.readFacts(ctx.store.factsFile).facts.some((one) => one.kind === "verdict" && refs.includes(String(one.story)) && String(one.data?.role).split("/")[0] === role && Date.parse(one.ts) >= since);
        const e = logEntry(next, "note", clip(`no verdict yet: ${role} stopped without a verdict line${report ? ` (${report})` : ""}`, 300), { by: "hook", now: ctx.now, kind: "report" });
        if (!e.error) next = e.item;
        // #1181: a ux-reviewer that only drew owes no verdict; asked about only when the story holds a screen change
        if (earlier.length && !judged && next.stage !== "done" && (role !== "ux-reviewer" || holdsScreen(ctx, next))) next = RC.noteNoVerdict(next, { role, now: ctx.now, dir: ctx.store.dir, session: ctx.session?.session_id });
      } else if (result?.valid) {
        const e = logEntry(next, "report", clip(`${result.data.role}: ${result.data.verdict} sha=${result.data.sha}${report ? ` (${report})` : ""}`, 300), { by: "hook", now: ctx.now, fields: { role: result.data.role, verdict: result.data.verdict, sha: result.data.sha, plain: parsed.plain }, kind: "report" });
        if (e.error) return e;
        next = e.item;
        if (codex) for (const text of findings) { const finding = logEntry(next, "finding", clip(text, 200), { by: "codex", now: ctx.now, fields: { sha: result.data.sha } }); if (!finding.error) next = finding.item; }
      } else if (report) {
        const e = require("../story/management").logReport(next, clip(`${role}: ${report}`, 300), { by: "hook", now: ctx.now, plain: parsed.plain });
        if (!e.error) next = e.item;
      }
      if ((result || late) && !(late && !(next.steps || []).some((step) => isRoundCap(step) && step.by === "hook" && !step.done))) {
        const data = result?.data || late.data;
        const before = Facts.readFacts(ctx.store.factsFile).facts;
        const counted = rounds([...before, ...(added ? [added] : [])].filter((one) => refs.includes(String(one.story)) && !(one.kind === "verdict" && one.data?.role === "ux-reviewer" && one.data.verdict === "CHANGES")), next.steps, next.log);
        const sha = counted.rounds.findLast((one) => one.verdict === "CHANGES")?.sha;
        const counts = data.verdict === "CHANGES" || (data.verdict === "BLOCKED" && findings.length > 0);
        if (due(counted, fixRoundsOf(ctx.store.config)) && sha) {
          next = RC.ask(next, { sha, findings: counts && data.sha === sha ? findings : [], fixRounds: fixRoundsOf(ctx.store.config), more: path.relative(real(ctx.store.root), path.join(real(ctx.store.dir), "handoffs", `${id}.json`)).replace(/\\/g, "/"), now: ctx.now, session: ctx.session?.session_id });
        }
      }
      return { item: next };
    }, { now: ctx.now });
    return changed.error || !added ? changed : { ...changed, facts: second ? [added, second] : [added] };
  }, { lockMs: 40000 }); // #876: a busy store (many agents at once, a 3 MB list) made the 10 s wait fail silently: the verdict was lost
  if (done.refused || done.duplicate) return done;
  if (done.error) { io.failed(`verdict of ${role} for #${id}: ${done.error}`); return; }
  // #715: an APPROVED counts once the check at its sha is green: settle (review-settle.js) writes the approved fact, or logs it held
  // (a Done story's reviewer counts rounds and approves nothing; an open round-cap question holds every approval: both in settle)
  const approving = result?.valid ? result : null;
  const passed = reviewer && approving?.said.verdict === "APPROVED" && !approving.said.lens;
  const worked = !command && ["builder", "test-writer"].includes(role); // #1089: after a changelog commit no reviewer runs again
  if (!passed && !worked) return;
  const head = passed ? approving.data.sha : branchHead(ctx, id)?.head;
  if (!head) return;
  const settled = require("./review-gate").settle({ root: ctx.root, store: ctx.store, now: ctx.now }, id, head, "hook", { role: passed ? role : undefined, agentId });
  if (settled.written || settled.stands) {
    ctx.shipAsked = true; // the agent's stop does not ask a second time
    require("../ship/auto-next").autoShip(ctx.root, ctx.store, id, command && String(mine?.role).replace(/^[\w.-]+:/, "") === role ? agentId : null);
  }
}

module.exports = { earlierClasses, judge, reviewersOf, gatedRoles, storyIn, branchHead, briefLens, WHY };
