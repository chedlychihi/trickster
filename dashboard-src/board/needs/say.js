// What a needs row says (docs/specs/new-dashboard.md, value 3). Pure.
import { cut, plural, waitsFor } from "../../shared/words.js";

/** The word of a needs row's button */
export const VERBS = { question: "Answer", blocker: "Answer", "round cap": "Choose", look: "Look", merge: "Merge", codex: "Collect", proposal: "Review", check: "Open" };
const asked = (text) => String(text || "").replace(/^(Blocker|Answer step \d+):\s*/, "");
/** The question alone, for the story window: its own list says the step and the part */
export const question = (text) => asked(text).replace(/^Part [^\s:]+:\s*/, "");
/** The whole of what a row asks, for hover */
export const askOf = (item) => (["question", "blocker", "round cap"].includes(item.need.kind) && item.row?.needs ? asked(item.row.needs) : sayOf(item));

export { waitsFor };

/** A row's sentence with its wait, as one sentence */
export const withWait = (text, wait) => {
  if (!wait) return text;
  return /[?!]$/.test(text) ? `${text} ${wait[0].toUpperCase()}${wait.slice(1)}` : `${text.replace(/\.$/, "")}, ${wait}`;
};

/** The needs row's second line: what the story asks, or what is ready */
export function sayOf({ need, row }) {
  const asks = row?.needs ? cut(asked(row.needs), 140) : "";
  if (need.kind === "look") return row?.about || "It waits for your look.";
  if (need.kind === "merge") return row?.link?.pr ? `PR ${row.link.pr} ${need.passed ? "passed, " : ""}waits to merge` : "It waits to merge.";
  if (need.kind === "codex") return need.files ? `Codex changed ${plural(need.files, "file")}` : "Codex finished the change. It waits to be collected.";
  if (need.kind === "proposal") return `${plural(need.count || 1, "proposal")} to review`;
  if (need.kind === "check") return "The newest check is red and no agent works on it.";
  return asks || row?.about || "";
}
