// What a needs row says (docs/specs/new-dashboard.md, value 3). Pure.
import { cut, plural } from "../../shared/words.js";

/** The word of a needs row's button */
export const VERBS = { question: "Answer", blocker: "Answer", "round cap": "Pick one", look: "Look", merge: "Merge", codex: "Collect", proposal: "Review", check: "Open" };
const asked = (text) => String(text || "").replace(/^(Blocker|Answer step \d+):\s*/, "");
/** The whole of what a row asks, for hover */
export const askOf = (item) => (["question", "blocker", "round cap"].includes(item.need.kind) && item.row?.needs ? asked(item.row.needs) : sayOf(item));

/** The needs row's second line: what the story asks, or what is ready */
export function sayOf({ need, row }) {
  const asks = row?.needs ? cut(asked(row.needs), 140) : "";
  if (need.kind === "look") return row?.about || "It waits for your look.";
  if (need.kind === "merge") return `Checks passed${row?.link?.pr ? `, PR #${row.link.pr}` : ""}. It waits to merge.`;
  if (need.kind === "codex") return "Codex finished the change. It waits to be collected.";
  if (need.kind === "proposal") return `${plural(need.count || 1, "proposal")} ${(need.count || 1) === 1 ? "waits" : "wait"}`;
  if (need.kind === "check") return "The newest check is red and no agent works on it.";
  return asks || row?.about || "";
}
