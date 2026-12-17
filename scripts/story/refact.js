// `trickster story refact <id>` (#1001): the main conversation records the refused tests-written or built line again, from the
// evidence the hand-back and stop kept; fact-check.js judges it now, `via: refact` is set here, never from input.
const { parseReport } = require("./fact-lines");

function run(rest, { store, out, err, local, caller, cwd }) {
  const fail = (text) => { err(`trickster story refact: ${text}`); return 1; };
  if (caller()) return fail("a subagent never records a fact line again: only the main conversation does");
  if (rest.some((word) => /^--data\b/.test(word))) return fail("--data is refused: the line comes from the evidence file only");
  const { id, error } = local(rest[0]);
  if (error) return fail(`${error} (usage: story refact <id>)`);
  if (!store.read().items.some((item) => String(item.id) === id)) return fail(`no story #${id}`);
  const keep = require("../hooks/fact-refusals");
  const rows = keep.rowsOf(keep.evidenceFile({ root: cwd })).filter((row) => String(row?.story) === id && /^fact:/i.test(row.line));
  if (!rows.length) return fail(`no evidence for #${id}`);
  const ctx = { root: cwd, store, session: {} };
  const problems = [];
  const facts = require("./facts").readFacts(store.factsFile).facts;
  // the author's role is the hook's own record of that agent, never the file's
  const roleOf = (agentId) => facts.findLast((one) => ["agent-stopped", "agent-resumed"].includes(one.kind) && one.data?.agentId === agentId && String(one.story).replace(/^\w-/, "") === id)?.data.role;
  for (const kind of ["tests-written", "built"]) {
    const found = rows.map((row) => ({ row, role: roleOf(row.agentId), fact: parseReport([row.line], roleOf(row.agentId)).facts.find((one) => one.kind === kind) })).findLast((one) => one.fact);
    const lone = rows.find((row) => new RegExp(`^fact:\\s*${kind}\\b`, "i").test(row.line));
    if (!found) { if (lone) problems.push(`${kind} commit line: its author (${lone.agentId}) has no agent record that may write it`); continue; }
    const { row, fact, role } = found, number = Number(id);
    const barred = require("./facts").authorProblem({ kind, by: role }, store.dir, id);
    if (barred) { problems.push(barred); continue; }
    if (facts.some((one) => one.kind === kind && one.via === "refact" && one.data?.commit === fact.data.commit)) continue; // once
    const head = kind === "built" && require("../hooks/review-gate").headOf(ctx, fact.data.branch);
    const proof = head && !head.startsWith(fact.data.commit.toLowerCase()) ? { why: `built: ${fact.data.branch} moved since the report (head ${head.slice(0, 9)})` } : require("./fact-check").factProblem(ctx, number, role, fact, row.line);
    if (proof.why) { problems.push(proof.why); continue; }
    const more = kind === "built" ? { ...require("../hooks/agents-status-lib").handoffOf(number, ctx), ...proof.data } : {};
    const done = store.record({ story: id, kind, by: "hook", via: "refact", data: { agentId: row.agentId, ...fact.data, ...more } });
    if (done.error) problems.push(done.error); else out(`Fact ${kind} recorded for #${id} (via refact)`);
  }
  if (!rows.some((row) => /^fact:\s*(tests-written|built)\b/i.test(row.line))) problems.push("no tests-written or built line in the evidence");
  problems.forEach(fail);
  return problems.length ? 1 : 0;
}

module.exports = { run };
