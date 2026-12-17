// The `## Use cases` and `## User journeys` sections of a spec v4 (docs/specs/spec-use-cases.md, story #896, values 2, 3, 12).
// Pure: text in, one problem line each out; the labelled reader is probe-section.js. Tests: test/unit/spec-use-cases.test.js.
const { readSection, bodyOf, visible } = require("./probe-section");

const JOURNEY_LABELS = ["First and daily", "Failure and recovery", "Another person or machine", "Leaving and off"];
const JOURNEYS = { heading: "## User journeys", labels: JOURNEY_LABELS, maxLines: 30, maxAnswer: 600 };
const CASES = "## Use cases";
const MAX_CASES = 15;
const ARROW = "(?:→|->)";

const sectionLines = (text, heading) => bodyOf(text, heading).body;

/** The Journey names of the Test plan: `Journey <name>` up to ` (` or the line end, backticks stripped */
const journeyNames = (text) => sectionLines(text, "## Test plan").flatMap((line) => {
  const found = /^\s*Journey\s+(.+)$/.exec(line.replace(/`/g, ""));
  return found ? [found[1].replace(/\(.*$/, "").trim().replace(/:$/, "").trim()] : [];
});

/** Problems of `## Use cases`: count, outcome and the Spec value or Not included it names; `required`: a missing heading is one too (card save; the doc lint reports it itself) */
function useCaseProblems(text, { required = false } = {}) {
  const where = `section "${CASES}"`;
  const { starts, body } = bodyOf(text, CASES);
  if (!starts) return required ? [`${where} is missing`] : [];
  const items = [];
  body.forEach((line, at) => { if (line.startsWith("- ")) items.push({ at: at + 1, text: line }); else if (/^\s/.test(line) && items.length) items.at(-1).text += ` ${line.trim()}`; });
  const problems = [];
  if (items.length < 1) problems.push(`${where} has no use case (at least 1, each a line starting "- ")`);
  if (items.length > MAX_CASES) problems.push(`${where} has ${items.length} use cases (at most ${MAX_CASES})`);
  const values = new Set(visible(text).flatMap((line) => (/^(\d+)\. /.exec(line) ? [line.split(".")[0]] : [])));
  const listed = /^Not included:/m.test(visible(text).join("\n").split(/^## /m)[0]);
  for (const item of items) {
    const outcome = new RegExp(`${ARROW}\\s*(?:Spec value (\\d+)|(Not included)|follow-up #\\d+)$`).exec(item.text.trimEnd());
    if (!outcome) problems.push(`${where}: line ${item.at} has no outcome (Spec value n | Not included | follow-up #id)`);
    else if (outcome[1] && !values.has(outcome[1])) problems.push(`${where}: Spec value ${outcome[1]} does not exist`);
    else if (outcome[2] && !listed) problems.push(`${where}: line ${item.at} says Not included, but the head has no "Not included:" line`);
  }
  return problems;
}

/** Problems of `## User journeys`: the labelled reader's, then each journey's `→ test: <name>` against the Test plan */
function journeyProblems(text, { required = false } = {}) {
  const { missing, problems, found } = readSection(text, JOURNEYS);
  const where = `section "${JOURNEYS.heading}"`;
  if (missing) return required ? [`${where} is missing`] : [];
  const names = journeyNames(text);
  for (const { label, parts } of found) {
    if (/^none\b/i.test(parts.filter(Boolean).join(" "))) continue;
    const journeys = [];
    for (const part of parts.filter(Boolean)) { if (part.startsWith("- ")) journeys.push(part); else if (journeys.length) journeys[journeys.length - 1] += ` ${part}`; }
    for (const journey of journeys) {
      const name = new RegExp(`${ARROW}\\s*test:\\s*(.+)$`).exec(journey.trimEnd())?.[1].replace(/`/g, "");
      if (name === undefined) problems.push(`${where}: "${label}:" has a journey without "→ test: <name>"`);
      else if (!names.includes(name)) problems.push(`${where}: "${label}:" names test "${name}", not a Journey in ## Test plan`);
    }
  }
  return problems;
}

module.exports = { JOURNEY_LABELS, useCaseProblems, journeyProblems };
