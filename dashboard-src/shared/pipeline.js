// The pipeline rules of the story window and the Plan's Now section (docs/specs/story-window-look.md, values 1 and 2): the stage decides `now`, facts only add times.
const STEPS = [["Spec", ["spec-agreed"]], ["Tests", ["tests-written"]], ["Build", ["built"]], ["Review", ["approved"]], ["Ship", ["pr"]], ["Merge", ["merged"]]];
const NOW = new Map([["spec", 0], ["tests", 1], ["building", 2], ["checks", 3], ["look", 3], ["merge", 5], ["done", 6]]);
const LIFE = { Spec: "agreed", Tests: "tests", Build: "built", Ship: "pr", Merge: "merged" };
/** The needs kinds that mean the story waits for the owner; a drift, codex or check row does not */
export const WAITS = ["question", "blocker", "round cap", "look", "merge", "proposal"];
const HOMELESS = ["no-track", "general"];
const isHomeless = (one) => one.kind === "drift" && HOMELESS.includes(one.gap);
/** The one list of what waits for the owner (#1096): every needs row but drift, then one row for the stories in no track */
export function waitingOf(needsList = []) {
  const rows = needsList.filter((one) => one.kind !== "drift"), count = needsList.filter(isHomeless).length;
  return count ? [...rows, { kind: "homeless", count }] : rows;
}
/** The drift rows the Plan's Drift tile draws; a story can have two */
export const gapsOf = (needsList = []) => needsList.filter((one) => one.kind === "drift" && !isHomeless(one));
const running = (runs) => runs.find((run) => run.outcome === "running");

export function pipelineOf(stage, life, needs, isRunning, runs, facts) {
  const now = NOW.get(stage) ?? -1;
  return STEPS.map(([name, kinds], n) => {
    const at = name === "Review" ? life.approved : facts.filter((fact) => kinds.includes(fact.kind)).map((fact) => fact.at).sort().at(-1) || life[LIFE[name]];
    const back = name === "Review" && life.sentBack && !(life.approved && Date.parse(life.approved) >= Date.parse(life.sentBack)) && now >= 0 && now < 6;
    const state = back ? "red" : n < now ? "done" : n === now ? "now" : "next";
    return { name, state, ...(at ? { at } : {}), ...(state === "now" ? { tone: isRunning ? "blue" : needs ? "amber" : "grey" } : {}) };
  });
}
export function holderOf(stage, needs, runs) {
  const run = running(runs);
  if (run) return { word: run.role === "codex" ? "Codex" : run.role, tone: "blue", at: run.at };
  if (needs) return { word: "Waits: you", tone: "amber" };
  return stage === "done" ? { word: "Done", tone: "green" } : { word: "Nobody", tone: "grey" };
}
