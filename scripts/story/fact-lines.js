// Fact lines (#313 part 3; docs/specs/self-maintaining-stories.md "Agent fact lines"): the last lines of an agent's
// final report, read by the agent-stop hook (scripts/hooks/agents-status.js), which writes one fact per good line:
//   fact: tests-written branch=<branch> commit=<sha> failing=<n>     (test-writer, or the builder on a tiny-route card)
//   fact: built branch=<branch> commit=<sha>                         (builder, Codex)
//   verdict: APPROVED|CHANGES|BLOCKED sha=<sha>                      (reviewers)
// A line that does not parse is returned in `bad` with its reason: the hook writes no fact and a finding for it.
// Tests: test/journeys/story-facts-by-tool.test.js, test/story-fact-lines.test.js.
const SHA = /^[0-9a-f]{7,40}$/i;
const BRANCH = /^[\w./-]+$/;
const FACTS = {
  "tests-written": { roles: ["test-writer", "builder"], keys: { branch: BRANCH, commit: SHA, failing: /^\d+$/ } },
  built: { roles: ["builder", "codex"], keys: { branch: BRANCH, commit: SHA } },
};
const VERDICT = /^verdict:\s*(APPROVED|CHANGES|BLOCKED)\s+sha=(\S+)\s*$/i;

/** One `fact:` line → { fact: { kind, data } } or { why } */
function factOf(line, role) {
  const [kind, ...pairs] = line.replace(/^fact:\s*/i, "").trim().split(/\s+/);
  const rule = FACTS[kind];
  if (!rule) return { why: `unknown fact kind "${kind}" (one of: ${Object.keys(FACTS).join(", ")})` };
  if (!rule.roles.includes(role)) return { why: `a ${role} does not write ${kind} (${rule.roles.join(" or ")} does)` };
  const given = Object.fromEntries(pairs.map((pair) => pair.split(/=(.*)/s).slice(0, 2)));
  const wrong = Object.entries(rule.keys).filter(([key, pattern]) => !pattern.test(given[key] ?? "")).map(([key]) => key);
  if (wrong.length) return { why: `${kind} needs ${Object.keys(rule.keys).map((key) => `${key}=<…>`).join(" ")}; missing or wrong: ${wrong.join(", ")}` };
  return { fact: { kind, data: Object.fromEntries(Object.keys(rule.keys).map((key) => [key, key === "failing" ? Number(given[key]) : given[key]])) } };
}

/** The lines of a report (its text, or lines already kept) that are fact or verdict lines, as written (what the hook keeps from a hand-back) */
const linesOf = (text) => (Array.isArray(text) ? text : String(text ?? "").split(/\r?\n/)).map((line) => line.trim()).filter((line) => /^(fact|verdict):/i.test(line));

/** A report's fact lines → { facts: [{ kind, data }] (the last line of a kind wins), verdict: { verdict, sha } | null, bad: [{ line, why }] } */
function parseReport(text, role) {
  const facts = new Map();
  const bad = [];
  let verdict = null;
  for (const line of linesOf(text)) {
    if (/^verdict:/i.test(line)) {
      const found = VERDICT.exec(line);
      if (found && SHA.test(found[2])) verdict = { verdict: found[1].toUpperCase(), sha: found[2] };
      else bad.push({ line, why: "a verdict line is verdict: APPROVED|CHANGES|BLOCKED sha=<sha>" });
      continue;
    }
    const one = factOf(line, role);
    if (one.why) bad.push({ line, why: one.why });
    else facts.set(one.fact.kind, one.fact);
  }
  return { facts: [...facts.values()], verdict, bad };
}

module.exports = { parseReport, linesOf };
