// Typed log entries (#313 part 2; docs/specs/self-maintaining-stories.md "Spec values"): each type's fields and who
// may write it. `kind` stays beside `type`, the name readers knew before (a proposal's is `later`); a tool's report
// without an agent's verdict is a `note` of kind report. Tests: test/story/story-types.test.js,
// test/story/story-migration-types.test.js.
const { iso, refused } = require("./text");

const VERDICTS = ["APPROVED", "CHANGES", "BLOCKED", "DONE", "PARTIAL", "NEEDS_CONTEXT"];
// needs: required fields; oneOf: one of them required; also: kept when given; cli: `story log` refuses it (its
// writer named); agent: a subagent's `story log` refuses it
const TYPES = {
  "stage-move": { needs: ["from", "to"], also: ["why"], cli: "is written by the hook or the merge tool: move the story with trickster story set <id> --stage <stage>" },
  fact: { needs: ["kind", "via"], cli: "is written by tools and hooks: trickster story fact <id> <kind>" },
  report: { needs: ["role", "verdict"], also: ["sha", "plain"] },
  decision: { needs: ["source"], also: ["idea", "ideaText", "firstRound"], agent: "holds the owner's words: the main conversation writes it" },
  proposal: { needs: ["exit"], kind: "later" },
  "moved-in": { needs: ["from"], cli: "is written by the duplicate exit and by put: trickster story put <x> into <y>" },
  finding: { oneOf: ["pr", "sha"] },
  note: { also: ["from", "files", "closed", "plain"] },
  retro: { needs: ["signal", "subject", "evidence"], also: ["count", "lastAt", "closed", "n"], cli: 'is written by tools and hooks: trickster story retro log [<id>] --signal <signal> --subject <what> --cause "<text>" --evidence "<text>"' },
  imported: { also: ["kind"], cli: "is written by the migration only" },
};
const OPTIONS = ["source", "verdict", "role", "sha", "pr", "exit", "from", "idea"]; // `story log --<name> <value>`
const REPORT = /^(?:trickster:)?([a-z][\w-]*):\s*(APPROVED|CHANGES|BLOCKED|DONE|PARTIAL|NEEDS_CONTEXT)\b/;

/** An agent's report line's fields ("builder: DONE: …" → { role, verdict }), else null */
const reportFields = (text) => { const found = REPORT.exec(String(text ?? "").trim()); return found ? { role: found[1], verdict: found[2] } : null; };

/** A `decision` that can stand as the owner's yes or ruling: a first-round or idea mark records a wish, not that */
const ownersAnswer = (entry) => entry.type === "decision" && !entry.firstRound && entry.idea === undefined;

/** A log entry of `type` → { entry } or a refusal naming the missing field or the writer; cli: typed by `story log`, agent: by a subagent */
function typedEntry(type, text, fields = {}, { by = "claude", now, cli = false, agent = false, kind } = {}) {
  const rule = TYPES[type];
  if (!rule) return refused(400, `A log type is one of: ${Object.keys(TYPES).join(", ")}`);
  if (cli && rule.cli) return refused(400, `A ${type} entry ${rule.cli}`);
  if (agent && rule.agent) return refused(403, `A ${type} entry ${rule.agent}`);
  const given = (key) => ![undefined, null, ""].includes(fields[key]);
  const missing = (rule.needs || []).filter((key) => !given(key)).map((key) => `--${key}`);
  if (rule.oneOf && !rule.oneOf.some(given)) missing.push(rule.oneOf.map((key) => `--${key}`).join(" or "));
  if (missing.length) return refused(400, `A ${type} entry needs ${missing.join(", ")}`);
  if (type === "report" && !VERDICTS.includes(fields.verdict)) return refused(400, `A report's verdict is one of: ${VERDICTS.join(", ")}`);
  const words = String(text ?? "").trim();
  if (!words || [...words].length > 2000) return refused(400, "A log entry needs text, up to 2000 characters");
  const kept = [...(rule.needs || []), ...(rule.oneOf || []), ...(rule.also || [])].filter(given);
  return { entry: { at: iso(now), by, type, kind: kind || rule.kind || type, text: words, ...Object.fromEntries(kept.map((key) => [key, fields[key]])) } };
}

/** A tool's report text as an entry: a `report` when it names an agent and its verdict, else a `note` (kind report) */
function reportEntry(text, by, at) {
  const fields = reportFields(text);
  return { at, by: by || "trickster", type: fields ? "report" : "note", kind: "report", text, ...(fields || {}) };
}

module.exports = { TYPES, VERDICTS, OPTIONS, reportFields, typedEntry, reportEntry, ownersAnswer };
