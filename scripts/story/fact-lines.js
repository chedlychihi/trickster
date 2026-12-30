// Fact lines (#313 part 3; docs/specs/self-maintaining-stories.md "Agent fact lines"): the last lines of an agent's
// final report, read by the agent-stop hook (scripts/hooks/agents-status.js), which writes one fact per good line:
//   fact: tests-written branch=<branch> commit=<sha> failing=<n>     (test-writer, or the builder on a tiny-route card)
//   fact: built branch=<branch> commit=<sha> [part=<letter>[,…]]     (builder, Codex; part: a story with part steps, #1427;
//                                                                              one line names every part it built, #1490)
//   fact: critiqued branch=<branch> commit=<sha> spec=<path> findings=<n> [pass=builder]   (spec-reviewer, #857, #1189)
// A `verdict:` text line records nothing since #884 (a reviewer runs `trickster verdict`, scripts/story/verdict.js); the parser only
// reports that one was written (`text`), for the stop hook's "run the command" finding.
// Only the report's trailing block of such lines counts (a line quoted in the body writes nothing). A line that does
// not parse is returned in `bad` with its kind and reason: the hook writes no fact and a finding for it.
// Tests: test/story/story-facts-by-tool.test.js, test/story/story-fact-lines.test.js.
const SHA = /^[0-9a-f]{7,40}$/i;
const BRANCH = /^[\w./-]+$/;
const FACTS = {
  "tests-written": { roles: ["test-writer", "builder"], keys: { branch: BRANCH, commit: SHA, failing: /^\d+$/ } },
  built: { roles: ["builder", "codex"], keys: { branch: BRANCH, commit: SHA }, optional: { part: /^[^\s:]+$/ } },
  critiqued: { roles: ["spec-reviewer"], keys: { branch: BRANCH, commit: SHA, spec: /^docs\/specs\/[\w.-]+\.md$/, findings: /^\d+$/ }, optional: { pass: /^builder$/ } }, // #857: the critic read the spec; the hook checks the commit holds the file
};

/** One `fact:` line → { fact: { kind, data } } or { kind, why } */
function factOf(line, role) {
  const [kind, ...pairs] = line.replace(/^fact:\s*/i, "").trim().split(/\s+/);
  const rule = Object.hasOwn(FACTS, kind) ? FACTS[kind] : null; // never an object's own key (constructor, __proto__)
  if (!rule) return { kind, why: `unknown fact kind "${kind}" (one of: ${Object.keys(FACTS).join(", ")})` };
  if (!rule.roles.includes(role)) return { kind, why: `a ${role} does not write ${kind} (${rule.roles.join(" or ")} does)` };
  const given = Object.fromEntries(pairs.map((pair) => pair.split(/=(.*)/s).slice(0, 2)));
  const optional = Object.keys(rule.optional || {}).filter((key) => given[key] !== undefined);
  const wrong = [...Object.entries(rule.keys), ...optional.map((key) => [key, rule.optional[key]])].filter(([key, pattern]) => !pattern.test(given[key] ?? "")).map(([key]) => key);
  if (wrong.length) return { kind, why: `${kind} needs ${Object.keys(rule.keys).map((key) => `${key}=<…>`).join(" ")}; missing or wrong: ${wrong.join(", ")}` };
  return { fact: { kind, data: Object.fromEntries([...Object.keys(rule.keys), ...optional].map((key) => [key, ["failing", "findings"].includes(key) ? Number(given[key]) : given[key]])) } };
}

// The agent's one line for the user (#1186, value 17): in the same trailing block; kept as `plain` only when a person can read it
const FOR_YOU = /^for-you:\s*/i;
const TECHNICAL = [/\b(?=[0-9a-f]*\d)[0-9a-f]{7,}\b/i, /[\w.-]+[\\/][\w.-]+|\b[\w-]+\.(js|jsx|json|md|css|ts|py|png|txt|yml)\b/i, /#\d/, /`/, /\b[A-Z]+_[A-Z_]+\b|\b(DONE|PARTIAL|BLOCKED|NEEDS_CONTEXT|APPROVED|CHANGES|GREEN|RED)\b/];
const plainOf = (words) => (words && [...words].length <= 140 && !TECHNICAL.some((one) => one.test(words)) ? words : undefined);
// #1293: `open: <what>` names what must stop the automatic ship, `open: none` says nothing does; read in any markdown dress,
// as a table row, or as the lines under an `Open` heading
const OPEN = /^(?:(?:[>#*+|-]|\d+[.)]|\[[ xX]?\])\s*)*[*_`]*open[*_`]*\s*[:|][*_`]*\s*/i;
const OPEN_HEAD = /^#+\s*[*_`]*open[*_`]*$/i;
const TRAILER = /^(#|(fact|verdict|for-you|not run|probe|processes left):)/i;
const NONE = /^none\.?(\s*\([^()]*\))?\.?$/i;

/** The lines under an `Open` heading, up to a blank line, the next heading or the report's trailing lines */
function sectionOf(lines) {
  const said = [];
  for (const line of lines) {
    if (TRAILER.test(line) || OPEN.test(line) || (!line && said.length)) break;
    if (line) said.push(line.replace(/^(?:(?:[>*+|-]|\d+[.)]|\[[ xX]?\])\s+)*[*_`]*/, ""));
  }
  return said.length || lines.some((line) => OPEN.test(line)) ? said : [""];
}
/** The lines that count as a report: a for-you or open line alone never does */
const factLines = (text) => linesOf(text).filter((line) => !FOR_YOU.test(line) && !OPEN.test(line));

/** The one reading of a report's raw text, wherever its open lines stand: the open problem, "" for none, null when it says nothing */
function openOf(text) {
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim());
  const said = lines.flatMap((line, at) => (OPEN.test(line) ? [line.replace(OPEN, "")] : OPEN_HEAD.test(line) ? sectionOf(lines.slice(at + 1)) : []))
    .map((one) => one.replace(/[*_`|\s]+$/, ""));
  const problem = said.find((one) => !NONE.test(one));
  return problem === undefined ? (said.length ? "" : null) : problem || "(not named)";
}

/** Does a built report wait for the main conversation? `open` (openOf's answer) decides; a report that says nothing
 *  waits on DONE_WITH_CONCERNS or PARTIAL unless `green()`: the end check is green at its commit */
function concernsOf(first, open, green) {
  if (/^\W*BLOCKED\b/.test(first || "")) return true;
  if (typeof open === "string") return open !== "";
  return /^\W*(DONE_WITH_CONCERNS|PARTIAL)\b/.test(first || "") && !green();
}

/** concernsOf over a report file (#1293: the Codex job's); one that cannot be read holds */
function heldByFile(file, green) {
  let text;
  try { text = require("node:fs").readFileSync(file, "utf8"); } catch { return true; }
  return concernsOf(text, openOf(text), green);
}

/** The fact and verdict lines ending a report (its text, or lines already kept), as written: the block after the last other line */
function linesOf(text) {
  if (Array.isArray(text)) return text;
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.slice(lines.findLastIndex((line) => !/^(fact|verdict|for-you):/i.test(line) && !OPEN.test(line)) + 1);
}

/** The fact and verdict lines of a report text that sit before other text (they are not the last lines, so they count for nothing) */
function strayOf(text) {
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const kept = linesOf(text).length;
  return lines.slice(0, lines.length - kept).filter((line) => /^(fact|verdict):/i.test(line));
}

/** A report's fact lines → { facts: [{ kind, data }] (the last line of a kind wins), text: the first `verdict:` line | null, bad: [{ line, kind, why }] } */
function parseReport(text, role) {
  const facts = new Map();
  const bad = [];
  let said = null;
  let plain;
  for (const line of linesOf(text)) {
    if (FOR_YOU.test(line)) { plain = plainOf(line.replace(FOR_YOU, "").trim()); continue; }
    if (OPEN.test(line)) continue; // read by concernsOf
    if (/^verdict:/i.test(line)) { said ??= line; continue; }
    const one = factOf(line, role);
    if (one.why) bad.push({ line, kind: one.kind, why: one.why });
    else facts.set(one.fact.kind, one.fact);
  }
  return { facts: [...facts.values()], text: said, bad, ...(plain ? { plain } : {}) };
}

/** #1190 (docs/specs/gap-place.md value 2): a report's `gap: <sentence> [file, file]` lines, `gap?:` one that asks the user
 * first. They are no fact lines and change nothing of how those are read */
const gapLinesOf = (text) => String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter((line) => /^gap\??:/i.test(line));

/** Gap lines → { gaps: [{ text, files, ask }] (at most 3), bad: [{ line, why }] } */
function gapsOf(lines) {
  const gaps = [];
  const bad = [];
  for (const line of lines) {
    const [, ask, start, atEnd, inside, tail = ""] = /^gap(\?)?:\s*(.*?)(?:\s*\[([^\]]*)\]\.?|\s+\[([^\]]*)\]\.?(\s+[^\[\]]*))?$/i.exec(line) || [];
    const rest = start && `${start}${tail.trimEnd()}`, named = atEnd ?? inside; // text may follow the bracket
    const why = !rest ? "a gap line is `gap: <one sentence> [file, file]`" : gaps.length === 3 ? "a report holds at most 3 gap lines" : null;
    if (why) bad.push({ line, why });
    else gaps.push({ text: rest.slice(0, 300), files: String(named || "").split(",").map((one) => one.trim()).filter(Boolean), ask: Boolean(ask) });
  }
  return { gaps, bad };
}

const FINDING = /^\s*(?:(?:[-*]|\d+[.)])\s+)?((?=[^\s:]*[./\\])[^\s:]+:\d+(?::\d+)?:?(?:\s.*)?)$/;
// the backticks or bold around a line's leading path, with or without its line number
const MARKED = /^(\s*(?:(?:[-*]|\d+[.)])\s+)?)(?:\*\*|`)+([^\s`*]+)(?:\*\*|`)+((?::\d+){0,2}:?)(?:\*\*|`)*/;

/** The findings a report lists: its lines that start `<file>:<line>` (bulleted or numbered; the path may be in backticks or bold), each clipped to 200 characters, at most 20 */
function findingsOf(text) {
  let later = false;
  const found = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.replace(MARKED, "$1$2$3");
    if (/^\s*(?:#{1,4}\s*)?Later:/i.test(line)) { later = true; continue; }
    if (/^\s*(?:#{1,4}\s*)?(?:Must-fix|Findings|Processes left|verdict):/i.test(line)) later = false;
    const finding = FINDING.exec(line)?.[1];
    if (!later && finding) found.push(finding.trim().slice(0, 200));
  }
  return found.slice(0, 20);
}

/** A `Design fix:` line naming a file (name.ext) or a function (name() or name(args)) */
const designFix = (text) => [...String(text ?? "").matchAll(/^\s*(?:[-*]\s+)?Design fix:\s*(.+)$/gim)].some((one) => /[\w-]+\.[A-Za-z]{1,5}\b|\b[A-Za-z_$][\w$]*\(/.test(one[1]));

/** The classes of a `--classes a;b` value, trimmed; "none" (any case) is no class (#899): the one reading of the command, the facts and the earlier-classes reader */
const classesOf = (text) => (Array.isArray(text) ? text : String(text ?? "").split(";")).map((one) => String(one).trim()).filter((one) => one && one.toLowerCase() !== "none");

module.exports = { openOf, concernsOf, heldByFile, gapLinesOf, gapsOf, parseReport, linesOf, factLines, strayOf, findingsOf, designFix, classesOf };
