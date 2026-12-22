// The project's memory beside its stories: decisions (what was chosen, why, who asked, on which paths; the earlier
// ones on the same paths shown before a spec question or in a PR body, a file changed twice in 30 days flagged as a
// flip-flop) and review rounds (findings with P0-P3 and evidence, each fixed by a PR, open, or dropped with why; the
// last round of an area comes back when it is reviewed again; its picks become decisions). <state>/decisions.json and
// <state>/rounds.json; pure functions plus their files. Tests: test/story/phase3-stories.test.js.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { clean, iso } = require("./text");

const WINDOW_MS = 30 * 86400000;
const ROUND_KINDS = ["review", "audit", "retro", "ux-review"];
const refused = (status, error) => ({ status, error });
const pathsOf = (paths) => [...new Set((paths || []).map((one) => String(one?.path || one).replace(/\\/g, "/")).filter(Boolean))];
// The rule files: what the process says (a decision on one shows up in the PR body)
const RULE_PATH = /^(?:CLAUDE\.md$|AGENTS\.md$|docs\/rules\/|\.claude\/(?:skills|agents|rules)\/)/;
/** A path's area: its top folder (a file at the root: "root") */
const areaOf = (paths) => { const first = pathsOf(paths)[0]; return first ? (first.includes("/") ? first.split("/")[0] : "root") : "root"; };

// ---------- decisions

/** A decision added (the same `source` twice: the first kept) → { decision, decisions } or a refusal */
function addDecision(decisions, fields, { now, by = "claude" } = {}) {
  if (!clean(fields.what)) return refused(400, "A decision needs what changed");
  if (fields.source) {
    const known = decisions.find((one) => one.source === fields.source);
    if (known) return { status: 200, decision: known, decisions };
  }
  const paths = pathsOf(fields.paths || (fields.path ? [fields.path] : []));
  const prior = decisions.filter((one) => (!fields.pr || one.pr !== fields.pr) && paths.some((file) => one.paths.includes(file))).at(-1);
  const decision = { ...fields, id: Math.max(0, ...decisions.map((one) => one.id)) + 1, what: clean(fields.what), why: clean(fields.why), askedBy: clean(fields.askedBy),
    paths, area: areaOf(paths), date: fields.date || iso(now), by, replaces: fields.replaces ?? prior?.id ?? null };
  delete decision.path;
  return { status: 200, decision, decisions: [...decisions, decision] };
}

/** The decisions on these paths; a path changed by 2 or more of them in the last 30 days is a flip-flop (its warning) */
function history(decisions, paths, now) {
  const files = pathsOf(paths);
  const entries = decisions.filter((one) => one.paths.some((file) => files.includes(file)));
  const recent = entries.filter((one) => now - Date.parse(one.date) >= 0 && now - Date.parse(one.date) <= WINDOW_MS);
  const repeated = files.map((file) => ({ file, entries: [...new Map(recent.filter((one) => one.paths.includes(file)).map((one) => [one.pr ? `pr:${one.pr}` : one.id, one])).values()] })).filter((one) => one.entries.length >= 2);
  const warning = repeated.map(({ file, entries: changes }) => `changed ${changes.length} times since ${changes.map((one) => one.date).sort()[0].slice(0, 10)}: ${file} (${changes.map((one) => one.what).join("; ")})`).join("\n");
  return { entries, flipFlop: repeated.length > 0, warning };
}

/** A PR body with "## Earlier decisions on this" added once, for the rule files it changes */
function prBody(body, decisions, paths, now) {
  const earlier = history(decisions, pathsOf(paths).filter((file) => RULE_PATH.test(file)), now);
  if (!earlier.entries.length || /^## Earlier decisions on this\s*$/m.test(body)) return body;
  const source = (one) => (one.pr ? `PR #${one.pr}` : one.story ? `story #${one.story}` : "user pick");
  return `${body.trimEnd()}\n\n## Earlier decisions on this\n${earlier.warning ? `${earlier.warning}\n\n` : ""}${earlier.entries.map((one) => `- ${one.date.slice(0, 10)}: ${one.what} (${source(one)}); why: ${one.why}`).join("\n")}\n`;
}

// ---------- rounds

const counted = (round) => {
  const counts = { fixed: 0, open: 0, dropped: 0 };
  for (const finding of round.findings) counts[finding.outcome?.status || "open"] += 1;
  return { ...round, counts };
};

function checkOutcome(outcome) {
  if (!["fixed", "open", "dropped"].includes(outcome?.status)) return refused(400, "An outcome is fixed, open or dropped");
  if (outcome.status === "fixed" && !Number.isInteger(outcome.pr)) return refused(400, "A fixed finding needs its PR");
  if (outcome.status === "dropped" && !clean(outcome.why)) return refused(400, "A dropped finding needs why");
  return null;
}

/** A round added ({ area, kind, findings, picks }) → { round, previous, memory } or a refusal; memory: { rounds, decisions } */
function addRound(memory, fields, { now, by } = {}) {
  if (!clean(fields.area) || !ROUND_KINDS.includes(fields.kind)) return refused(400, `A round needs an area and kind: ${ROUND_KINDS.join(", ")}`);
  if (!Array.isArray(fields.findings)) return refused(400, "A round needs a findings list");
  const findings = [];
  for (const [index, finding] of fields.findings.entries()) {
    if (!/^P[0-3]$/.test(finding?.priority) || !clean(finding.evidence)) return refused(400, "Each finding needs P0-P3 and evidence");
    const outcome = finding.outcome || { status: "open" };
    const bad = checkOutcome(outcome);
    if (bad) return bad;
    findings.push({ ...finding, id: finding.id || `F${index + 1}`, outcome });
  }
  if (new Set(findings.map((one) => one.id)).size !== findings.length) return refused(400, "Finding ids are unique within a round");
  const prior = previousRound(memory, fields.area).round;
  const round = { ...fields, id: Math.max(0, ...memory.rounds.map((one) => one.id)) + 1, date: fields.date || iso(now), findings, picks: fields.picks || [], previous: prior?.id || null };
  let { decisions } = memory;
  const paths = findings.map((one) => String(one.location || one.path || "").replace(/:\d+(?::\d+)?$/, "")).filter(Boolean);
  for (const [index, pick] of round.picks.entries()) {
    const what = typeof pick === "string" ? pick : pick.what;
    const added = addDecision(decisions, { what, askedBy: pick.askedBy || what, why: pick.why || "the review's pick", paths, round: round.id, source: `round:${round.id}:pick:${index}` }, { now, by });
    if (added.error) return added;
    decisions = added.decisions;
  }
  return { status: 200, round: counted(round), previous: prior, memory: { rounds: [...memory.rounds, round], decisions } };
}

/** The last round of an area with its findings by outcome (none: round null) */
function previousRound(memory, area) {
  const round = memory.rounds.filter((one) => one.area === area).at(-1) || null;
  const findings = round?.findings || [];
  const by = (status) => findings.filter((one) => one.outcome.status === status);
  return { round: round && counted(round), open: by("open"), fixed: by("fixed"), dropped: by("dropped") };
}

/** One finding's outcome set → { round, memory } or a refusal */
function setOutcome(memory, id, findingId, outcome) {
  const bad = checkOutcome(outcome);
  if (bad) return bad;
  const round = memory.rounds.find((one) => one.id === Number(id));
  if (!round) return refused(404, `No round ${id}`);
  if (!round.findings.some((one) => String(one.id) === String(findingId))) return refused(404, `No finding ${findingId} in round ${id}`);
  const changed = { ...round, findings: round.findings.map((one) => (String(one.id) === String(findingId) ? { ...one, outcome } : one)) };
  return { status: 200, round: counted(changed), memory: { ...memory, rounds: memory.rounds.map((one) => (one.id === round.id ? changed : one)) } };
}

// ---------- the files

/** The memory of a state folder ({ rounds, decisions }), changed under one lock: apply(memory) → { memory, … } or a refusal */
function memoryOf(stateDir) {
  const files = { rounds: path.join(stateDir, "rounds.json"), decisions: path.join(stateDir, "decisions.json") };
  const read = () => ({ rounds: readJson(files.rounds, []), decisions: readJson(files.decisions, []) });
  const change = (apply) => withLock(files.decisions, () => {
    const result = apply(read());
    if (!result.memory) return result;
    // Decisions first: a crash between the two writes leaves a round's picks recorded, never a round without them
    writeJson(files.decisions, result.memory.decisions);
    writeJson(files.rounds, result.memory.rounds);
    return result;
  });
  return { files, read, change };
}

module.exports = { ROUND_KINDS, RULE_PATH, areaOf, pathsOf, addDecision, history, prBody, addRound, previousRound, setOutcome, memoryOf };
