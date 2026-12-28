// What a report is by its file's name, and how a review ended by the story's facts (docs/specs/board-follow-ups-cards.md, "Report names").
// The page words it (dashboard-src/board/reports-names.js). Never read from the text of the file.
const { localIdOf } = require("../story/sync");

const HAND = ["test-writer", "builder", "pr-shipper", "ci-fixer"];

/** "1093-part-a-test-writer.md" -> { id: 1093, role: "test-writer", part: "part A" }; no story number: null */
function roleOf(name) {
  const found = /^(?:a-)?(\d+)-(.+)\.md$/.exec(name);
  if (!found) return null;
  let rest = found[2], part = "";
  const piece = /(^|-)part-?([a-z0-9]{1,3})(?=-|$)/i.exec(rest);
  if (piece) { part = `part ${piece[2].toUpperCase()}`; rest = (rest.slice(0, piece.index) + rest.slice(piece.index + piece[0].length)).replace(/^-/, ""); }
  if (rest === "spec-reviewer-builder") return { id: Number(found[1]), role: "spec-reviewer", part: "as its builder" };
  // a known role at the end; what stands before it names the part
  const known = [...HAND, /[a-z]+-reviewer$/.exec(rest)?.[0]].find((one) => one && (rest === one || rest.endsWith(`-${one}`)));
  if (known && rest !== known) part ||= rest.slice(0, -known.length - 1).replace(/-/g, " ");
  return { id: Number(found[1]), role: known || rest, part };
}

/** (story item, role, part) -> { result?: "approved" | "changes" | number, settled?: true } of the reviewers' reports */
function resultsOf(state) {
  const clone = state.store.clone(), mine = new Map();
  for (const fact of state.facts) {
    const id = localIdOf(fact, clone);
    if (id !== null) mine.set(id, [...(mine.get(id) || []), fact]);
  }
  return (item, role, part) => {
    if (!item || !role.endsWith("reviewer")) return {};
    const facts = mine.get(item.id) || [], critic = role === "spec-reviewer";
    const mineToo = critic
      ? (fact) => fact.kind === "critiqued" && (fact.data?.pass === "builder") === (part === "as its builder")
      : (fact) => fact.kind === "verdict" && String(fact.data?.role).split("/")[0] === role;
    const newest = facts.filter(mineToo).sort((a, b) => String(a.ts).localeCompare(String(b.ts))).at(-1);
    if (!newest) return {};
    const said = critic ? String(newest.data.findings ?? "") : String(newest.data.verdict);
    const result = critic ? (/^\d+$/.test(said) ? Number(said) : undefined) : { APPROVED: "approved", CHANGES: "changes" }[said];
    if (result === undefined) return {};
    const later = critic ? ["built", "merged", "spec-agreed", "tests-written"] : ["built", "merged"];
    const settled = item.stage === "done" || facts.some((fact) => later.includes(fact.kind) && String(fact.ts) > String(newest.ts));
    return { result, ...(settled ? { settled: true } : {}) };
  };
}

module.exports = { roleOf, resultsOf };
