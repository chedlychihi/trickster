// What the agent-stop hook (agents-status.js) does with a reviewer's report (#84 Part 0, docs/specs/orchestrator-guardrails-
// parts.md): the verdict is valid only on the branch's full head sha and with the lens its brief named; a reviewer stop with
// no valid verdict writes a CHANGES verdict fact on the head instead (fail closed: it counts as a round and never
// approves); the CHANGES rounds since the story's reset (scripts/story/route.js `rounds`) past `review.fixRounds` make the
// round-cap question (scripts/story/round-cap.js), written in the same store change as the verdict fact, so two stops at
// once make one question; an open question holds back every approval from the hook. Only the listed reviewer roles give
// verdicts. Tests: test/journeys/guardrails-rounds.test.js, guardrails-counting.test.js, guardrails-threats.test.js.
const path = require("node:path");
const Facts = require("../story/facts");
const { rounds, due } = require("../story/route");
const RC = require("../story/round-cap");
const { withItem } = require("../story/stories");
const { logEntry } = require("../story/management");
const { findingsOf } = require("../story/fact-lines");
const { refOf } = require("../story/clone");

const CORE = ["card-reviewer", "security-reviewer", "ux-reviewer", "isolation-reviewer"];
const WHY = "no valid verdict line";
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The listed reviewer roles: the core four and the project's own (`review.reviewers`) */
const reviewersOf = (config) => [...CORE, ...(Array.isArray(config.review?.reviewers) ? config.review.reviewers.filter((one) => typeof one === "string") : [])];
const fixRoundsOf = (config) => (Number.isInteger(config.review?.fixRounds) && config.review.fixRounds >= 1 && config.review.fixRounds <= 5 ? config.review.fixRounds : 2);

/** The head commit of the branch the story's agent was started on (the card's brief names it), or null when none is known or it does not resolve */
function branchHead(ctx, id) {
  const { facts } = Facts.readFacts(ctx.store.factsFile);
  const branch = facts.findLast((one) => one.kind === "agent-started" && Number(String(one.story).replace(/^[a-z]-/, "")) === id && one.data?.branch)?.data.branch;
  if (!branch || !/^[\w./][\w./-]*$/.test(branch)) return null;
  const head = require("./review-gate").headOf(ctx, branch); // refs/heads/<branch> only: never a tag, HEAD or an alias of the base (#420)
  return head ? { branch, head } : null;
}

/** The classes of the story's earlier verdict facts (#438 Fix 9b), each in its first spelling, compared lowercased and trimmed */
function earlierClasses(ctx, id) {
  const refs = [String(id), refOf(id, ctx.store.clone())];
  const seen = new Map();
  for (const one of Facts.readFacts(ctx.store.factsFile).facts) {
    if (one.kind !== "verdict" || !refs.includes(String(one.story))) continue;
    for (const name of [].concat(one.data?.classes || [])) if (!seen.has(String(name).trim().toLowerCase())) seen.set(String(name).trim().toLowerCase(), String(name).trim());
  }
  return seen;
}

/** A `Design fix:` line naming a file (name.ext) or a function (name() or name(args)) */
const designFix = (text) => [...String(text ?? "").matchAll(/^\s*(?:[-*]\s+)?Design fix:\s*(.+)$/gim)].some((one) => /[\w-]+\.[A-Za-z]{1,5}\b|\b[A-Za-z_$][\w$]*\(/.test(one[1]));

/** The `Lens: <name>` line of the brief this agent was started with: on its entry, else its role's last start fact on the story */
function briefLens(ctx, id, role, mine) {
  if (mine) return mine.lens || null;
  const { facts } = Facts.readFacts(ctx.store.factsFile);
  return facts.findLast((one) => one.kind === "agent-started" && one.data?.role === role && Number(String(one.story).replace(/^[a-z]-/, "")) === id)?.data.lens || null;
}

/**
 * A reviewer's verdict: the report's own line when valid → { role, verdict, sha, … }, else the fail-closed CHANGES fact on
 * the head ("unknown" when the branch does not resolve); `bad` gets each reason as a finding
 */
function verdictOf(ctx, { id, role, mine, parsed, bad, findings, text }) {
  const head = branchHead(ctx, id);
  const said = parsed.verdict;
  const line = said && `verdict: ${said.verdict} sha=${said.sha}${said.lens ? ` lens=${said.lens}` : ""}`;
  const wrong = !said ? null : !head ? "no verdict fact: the branch of its brief does not resolve"
    : !head.head.toLowerCase().startsWith(said.sha.toLowerCase()) ? `its sha is not the head of ${head.branch} (${head.head.slice(0, 9)})`
      : head.head.toLowerCase() !== said.sha.toLowerCase() ? `no verdict fact: the sha is not the full head of ${head.branch} (#392)`
        : (said.lens || null) !== briefLens(ctx, id, role, mine) ? `its lens (${said.lens || "none"}) is not the lens its brief named (${briefLens(ctx, id, role, mine) || "none"})` : null;
  if (wrong) bad.push({ line, kind: head && head.head.toLowerCase().startsWith(said.sha.toLowerCase()) && head.head.toLowerCase() !== said.sha.toLowerCase() ? "verdict-sha" : "verdict", why: wrong });
  const early = said && !wrong ? earlierClasses(ctx, id) : new Map();
  const repeats = (said?.classes || []).filter((name) => early.has(name.toLowerCase()));
  const refused = repeats.length > 0 && !designFix(text);
  if (refused) bad.push({ line, kind: "verdict", why: `the class "${repeats[0]}" came up in an earlier round: add a "Design fix:" line naming a file or function (earlier classes: ${[...early.values()].join("; ")})` });
  if (said && !wrong && !refused) return { said, data: { role: said.lens ? `${role}/${said.lens}` : role, verdict: said.verdict, sha: head.head, ...(said.classes ? { classes: said.classes } : {}), ...(said.verdict === "BLOCKED" ? { findings: findings.length } : {}) }, valid: true };
  if (refused) return { said: null, data: { role, verdict: "CHANGES", sha: head.head, why: "repeat class without a Design fix line (naming a file or function)" }, valid: false };
  return { said: null, data: { role, verdict: "CHANGES", sha: head?.head ?? "unknown", why: WHY }, valid: false };
}

/**
 * The reviewer stop's whole outcome under the story store's lock: the report entry, the verdict fact, the round-cap
 * question; then the approved fact when the report allows it. io: { fact, note, failed } of the hook.
 */
function judge(ctx, io, { id, role, agentId, report, mine, input, parsed, bad }) {
  const reviewer = reviewersOf(ctx.store.config).includes(role);
  if (parsed.verdict && !reviewer) { bad.push({ line: `verdict: ${parsed.verdict.verdict} sha=${parsed.verdict.sha}`, kind: "verdict", why: `a ${role} is not a reviewer: its verdict line is a finding, no verdict` }); parsed.verdict = null; }
  let findings = mine?.findings?.length ? mine.findings : findingsOf(input.last_assistant_message);
  let result = reviewer ? verdictOf(ctx, { id, role, mine, parsed, bad, findings, text: input.last_assistant_message }) : null;
  const emptyChanges = result?.valid && parsed.verdict?.verdict === "CHANGES" && findings.length === 0;
  if (emptyChanges) bad.push({ line: `verdict: CHANGES sha=${parsed.verdict.sha}`, kind: "verdict", why: "CHANGES needs at least one must-fix finding; use APPROVED with Later: ideas" });
  if (emptyChanges) result = null;
  const item = ctx.store.read().items.find((one) => one.id === id);
  const risky = item?.route?.path === "risky";
  const at = new Date(ctx.now).toISOString();
  const refs = [String(id), refOf(id, ctx.store.clone())];
  const added = result && { story: String(id), kind: "verdict", by: "hook", ts: at, data: result.data };
  const out = { risen: false, held: false };
  const both = (facts) => ["card-reviewer", "security-reviewer"].every((who) => Facts.verdictAt(facts, refs, who, result.data.sha) === "APPROVED");
  if (result && !result.valid && !findings.length) findings = [`${role}: ${WHY}`];
  // #420 Part 1: an APPROVED on a built story needs a green light check at its sha (review-gate.js); else a finding, no approved fact
  const held = Boolean(result?.valid && result.said.verdict === "APPROVED" && require("./review-gate").holdsApproval(ctx, id, role, result.data.sha));
  if (held) bad.push({ line: `verdict: APPROVED sha=${result.data.sha}`, kind: "verdict", why: `no green light check at ${result.data.sha.slice(0, 9)}: run \`trickster check --light\` in the worktree, then the reviewers` });
  const done = ctx.store.change((list) => {
    const changed = withItem(list, String(id), (current) => {
      let next = current;
      for (const one of bad) { const e = logEntry(next, "finding", clip(`fact line not recorded: "${clip(one.line, 150)}": ${one.why}`, 300), { by: "hook", now: ctx.now, fields: { sha: /commit=([0-9a-f]{7,40})/i.exec(one.line)?.[1] || "none" } }); if (!e.error) next = e.item; }
      if (result?.valid) {
        const e = logEntry(next, "report", clip(`${result.data.role}: ${result.data.verdict} sha=${result.data.sha}${report ? ` (${report})` : ""}`, 300), { by: "hook", now: ctx.now, fields: { role: result.data.role, verdict: result.data.verdict, sha: result.data.sha }, kind: "report" });
        if (e.error) return e;
        next = e.item;
      } else if (report) {
        const e = require("../story/management").logReport(next, clip(`${role}: ${report}`, 300), { by: "hook", now: ctx.now });
        if (!e.error) next = e.item;
      }
      if (result) {
        const before = Facts.readFacts(ctx.store.factsFile).facts;
        out.risen = result.valid && risky && !both(before) && both([...before, added]);
        const counted = rounds([...before, added].filter((one) => refs.includes(String(one.story))), next.steps, next.log);
        const sha = counted.rounds.findLast((one) => one.verdict === "CHANGES")?.sha;
        const counts = result.data.verdict === "CHANGES" || (result.data.verdict === "BLOCKED" && findings.length > 0);
        if (due(counted, fixRoundsOf(ctx.store.config)) && sha) {
          next = RC.ask(next, { sha, findings: counts && result.data.sha === sha ? findings : [], fixRounds: fixRoundsOf(ctx.store.config), more: path.relative(ctx.store.root, path.join(ctx.store.dir, "handoffs", `${id}.json`)).replace(/\\/g, "/"), now: ctx.now });
        }
        out.held = Boolean(RC.openOf(next));
      }
      return { item: next };
    }, { now: ctx.now });
    return changed.error || !added ? changed : { ...changed, facts: [added] };
  });
  if (done.error) { io.failed(`verdict of ${role} for #${id}: ${done.error}`); return; }
  const approved = result?.valid && !out.held && !held && item?.stage !== "done" && ((!risky && role === "card-reviewer" && !result.said.lens && result.said.verdict === "APPROVED") || out.risen);
  // (a Done story's reviewer counts rounds and approves nothing: the `done` check above)
  if (approved) io.fact(id, "approved", { agentId, ...(risky ? { sha: result.data.sha } : {}) });
  if (approved) io.note(require("../ship/auto-ship").autoShip(ctx.root, ctx.store, id)); // #228
}

module.exports = { earlierClasses, judge, reviewersOf, branchHead, WHY };
