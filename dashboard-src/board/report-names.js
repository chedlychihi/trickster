// A report's name, second line and sign (docs/specs/board-follow-ups.md, value 7): the one table. The role, part and result come from the
// listing (scripts/dashboard/report-results.js).
const REVIEWS = { "card-reviewer": "Code review", "security-reviewer": "Security review", "ux-reviewer": "Screen review", "spec-reviewer": "Spec review", "isolation-reviewer": "Isolation review" };
const HANDS = { "test-writer": "Tests written", builder: "Built", "pr-shipper": "Shipped", "ci-fixer": "Check fixed", "pr-body": "Pull request text" };
const spaced = (role) => role.replace(/-/g, " ");

/** The tone of a result, and its words */
function ended(result) {
  if (result === "approved") return ["green", "Approved"];
  if (result === "changes") return ["amber", "Points to fix"];
  if (typeof result === "number") return result ? ["amber", `${result} ${result === 1 ? "point" : "points"}`] : ["green", "No points"];
  return ["grey", "Review"];
}

/** { name, second, sign: "green" | "amber" | "grey" | "blue" | "violet", icon } of a row of /api/reports */
export function namedOf(doc) {
  if (doc.kind === "night") return { name: "Night report", second: doc.title === doc.name.replace(/\.md$/, "") ? "" : doc.title, sign: "violet", icon: "moon" };
  if (!doc.role) return { name: doc.title, second: "Report", sign: "grey", icon: "file" };
  const role=doc.role.replace(/[- ]\d+$/, "");
  const part = doc.part ? `, ${doc.part}` : "";
  if (role.endsWith("reviewer")) {
    const [tone, words] = ended(doc.result);
    const sign = tone === "amber" && doc.settled ? "grey" : tone;
    return { name: REVIEWS[role] || spaced(role).replace(/reviewer$/, "review"), second: words + part, sign, icon: { green: "done", amber: "alert" }[sign] || "file" };
  }
  return { name: HANDS[role] || spaced(doc.role), second: `Hand-off${part}`, sign: "blue", icon: "file" };
}
