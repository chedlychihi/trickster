// What a story's derived fields read from its facts (Fix 7: "the dashboard's lifecycle
// reads fact times"): `history` [{ stage, at, by, from? }] (the stages it went through, by the time of the fact that
// started each), `agentAt` (when its working agent started) and `readyAt` (when its last wait ended, from `after`).
// Read-only: store.js adds them on read and never saves them. Tests: test/story/derived-stage.test.js.
const STARTS = ["agent-started", "agent-resumed", "codex-started", "tests-written", "fixes", "built", "approved", "red"];
const STAGE_OF = { "pr": "merge", "shipped": "merge", "look-asked": "look", "merged": "done" };

const ROLE = { "test-writer": "tests", builder: "building", codex: "building" };
const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined); // a role or fact kind named like a prototype key reads as unknown
const WORK = { "tests-written": "tests", built: "checks", approved: "checks", red: "checks" };
const workOf = (fact) => (["agent-started", "agent-resumed"].includes(fact.kind) ? own(ROLE, fact.data?.role) || "building" : own(WORK, fact.kind) || "building");

/** The stages the facts of one story (in order) took it through, from its added time */
function historyOf(item, facts) {
  const first = { stage: item.inbox ? "inbox" : "todo", at: item.addedAt, by: item.by || "you" };
  const log = [first];
  const enter = (stage, fact) => {
    if (log.at(-1).stage !== stage) log.push({ stage, from: log.at(-1).stage, at: fact.ts, by: fact.by || "trickster", why: fact.kind });
  };
  for (const fact of facts) {
    if (fact.kind === "hold") enter("hold", fact);
    else if (fact.kind === "unhold") enter("todo", fact);
    else if (STARTS.includes(fact.kind)) { if (!["merge", "look", "done"].includes(log.at(-1).stage)) enter(workOf(fact), fact); }
    else if (STAGE_OF[fact.kind] && (fact.kind !== "merged" || require("./facts").isWork(fact))) enter(STAGE_OF[fact.kind], fact);
  }
  if (item.hold && log.at(-1).stage !== "hold") log.push({ stage: "hold", from: log.at(-1).stage, at: item.hold.at || item.updatedAt, by: item.hold.by || "you", why: item.hold.reason });
  if (item.resolution && log.at(-1).stage !== "done") log.push({ stage: "done", from: log.at(-1).stage, at: item.resolution.at, by: item.resolution.by || "you", why: item.resolution.kind });
  return log;
}

// The word a story in doing (or merge) shows, from its latest fact: tests, building, checks, look (else "doing" / "merge")
const WORD = { "tests-written": "tests", built: "checks", fixes: "building", approved: "checks", red: "checks", closed: "checks", "codex-started": "building", "codex-red": "checks" };

/** The facts a story's stage is shown from: with the look step off, no ask and no answer holds it (#1493) */
const lookFacts = (facts, config) => (config?.ui?.lookStep === true ? facts : facts.filter((fact) => !["look-asked", "look-ok"].includes(fact.kind)));

function displayOf(stage, facts) {
  facts = facts.slice(facts.findLastIndex((fact) => fact.kind === "merged" && require("./facts").isWork(fact)) + 1); // a reopened story starts anew (#965)
  if (stage === "merge") {
    const last = [...facts].reverse().find((fact) => ["look-asked", "look-ok"].includes(fact.kind));
    return last?.kind === "look-asked" ? "look" : "merge";
  }
  if (!["todo", "doing"].includes(stage)) return stage;
  // a story with no PR yet can be in its look too (#962): its newest ask, when no answer or later work follows it
  for (const fact of [...facts].reverse()) {
    if (fact.kind === "look-asked") return "look";
    if (fact.kind === "look-ok") break;
    if (stage === "todo") continue;
    if (["agent-started", "agent-resumed"].includes(fact.kind) && own(ROLE, fact.data?.role)) return ROLE[fact.data.role];
    if (own(WORD, fact.kind)) return WORD[fact.kind];
  }
  return stage;
}

/** The time the story's agent started (its latest start fact), when an agent is on it */
const agentAtOf = (item, facts) => (item.agent ? [...facts].reverse().find((fact) => ["agent-started", "agent-resumed", "codex-started"].includes(fact.kind))?.ts ?? null : null);

/** When the last wait in `after` ended, once all have (the story is ready since then), else null */
const readyAtOf = (item) => (item.after?.length && item.after.every((entry) => entry.doneAt) ? item.after.map((entry) => entry.doneAt).sort().at(-1) : null);

module.exports = { lookFacts, displayOf,historyOf, agentAtOf, readyAtOf };
