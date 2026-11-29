// Fact lines (#313 part 3; docs/specs/self-maintaining-stories.md "Agent fact lines"): the last lines of an agent's
// final report, read by the agent-stop hook (scripts/hooks/agents-status.js), which writes one fact per good line:
//   fact: tests-written branch=<branch> commit=<sha> failing=<n>     (test-writer, or the builder on a tiny-route card)
//   fact: built branch=<branch> commit=<sha>                         (builder, Codex)
//   verdict: APPROVED|CHANGES|BLOCKED sha=<sha>                      (reviewers)
// Only the report's trailing block of such lines counts (a line quoted in the body writes nothing). A line that does
// not parse is returned in `bad` with its kind and reason: the hook writes no fact and a finding for it.
// Tests: test/journeys/story-facts-by-tool.test.js, test/story-fact-lines.test.js.
const SHA = /^[0-9a-f]{7,40}$/i;
const BRANCH = /^[\w./-]+$/;
const FACTS = {
  "tests-written": { roles: ["test-writer", "builder"], keys: { branch: BRANCH, commit: SHA, failing: /^\d+$/ } },
  built: { roles: ["builder", "codex"], keys: { branch: BRANCH, commit: SHA } },
};
const VERDICT = /^verdict:\s*(APPROVED|CHANGES|BLOCKED)\s+sha=(\S+)\s*$/i;

/** One `fact:` line → { fact: { kind, data } } or { kind, why } */
function factOf(line, role) {
  const [kind, ...pairs] = line.replace(/^fact:\s*/i, "").trim().split(/\s+/);
  const rule = Object.hasOwn(FACTS, kind) ? FACTS[kind] : null; // never an object's own key (constructor, __proto__)
  if (!rule) return { kind, why: `unknown fact kind "${kind}" (one of: ${Object.keys(FACTS).join(", ")})` };
  if (!rule.roles.includes(role)) return { kind, why: `a ${role} does not write ${kind} (${rule.roles.join(" or ")} does)` };
  const given = Object.fromEntries(pairs.map((pair) => pair.split(/=(.*)/s).slice(0, 2)));
  const wrong = Object.entries(rule.keys).filter(([key, pattern]) => !pattern.test(given[key] ?? "")).map(([key]) => key);
  if (wrong.length) return { kind, why: `${kind} needs ${Object.keys(rule.keys).map((key) => `${key}=<…>`).join(" ")}; missing or wrong: ${wrong.join(", ")}` };
  return { fact: { kind, data: Object.fromEntries(Object.keys(rule.keys).map((key) => [key, key === "failing" ? Number(given[key]) : given[key]])) } };
}

/** The fact and verdict lines ending a report (its text, or lines already kept), as written: the block after the last other line */
function linesOf(text) {
  if (Array.isArray(text)) return text;
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.slice(lines.findLastIndex((line) => !/^(fact|verdict):/i.test(line)) + 1);
}

/** The fact and verdict lines of a report text that sit before other text (they are not the last lines, so they count for nothing) */
function strayOf(text) {
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const kept = linesOf(text).length;
  return lines.slice(0, lines.length - kept).filter((line) => /^(fact|verdict):/i.test(line));
}

/** A report's fact lines → { facts: [{ kind, data }] (the last line of a kind wins), verdict: { verdict, sha } | null, bad: [{ line, kind, why }] } */
function parseReport(text, role) {
  const facts = new Map();
  const bad = [];
  let verdict = null;
  for (const line of linesOf(text)) {
    if (/^verdict:/i.test(line)) {
      const found = VERDICT.exec(line);
      if (found && SHA.test(found[2])) verdict = { verdict: found[1].toUpperCase(), sha: found[2] };
      else bad.push({ line, kind: "verdict", why: "a verdict line is verdict: APPROVED|CHANGES|BLOCKED sha=<sha>" });
      continue;
    }
    const one = factOf(line, role);
    if (one.why) bad.push({ line, kind: one.kind, why: one.why });
    else facts.set(one.fact.kind, one.fact);
  }
  return { facts: [...facts.values()], verdict, bad };
}

module.exports = { parseReport, linesOf, strayOf };
