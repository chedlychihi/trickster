// The model of `trickster story status` (docs/specs/status-and-tracks.md part 1a, values 2, 5-12): one pure function from the
// story list, the facts, the view, the check files and the spec reads to the plan as data. Every text a person or an agent
// wrote goes through `oneLine`, so the terminal, `--json`, a hook's context and status.md share it. No clock of its own: `now` is
// passed. Tests: test/status-view.test.js, test/journeys/status.test.js.
const { oneLine, clip, shortTitle } = require("./text");
const { stagesOf, stageLabel, extensionKinds } = require("./stages");
const { latestOf, needsLines } = require("./needs-you");
const { stateOf, IN_FLIGHT_IDS, DONE_IDS } = require("./status-state");
const { ageMin } = require("./view");

const DAY = 86400000;
const GOAL_MAX = 120;

/** The model: { version, at, since, phase: { name, goal }, goal: { title, left, steps }, tracks, noTrack: { rows, open, merged }, needs, unverified, file } */
function statusModel({ list, facts = [], view = {}, checks = [], specs = new Map(), config = {}, now = Date.now(), since = null }) {
  const stages = stagesOf(config?.extensions).stages;
  const labelOf = (id) => stages.find((stage) => stage.id === id)?.label || stageLabel(id);
  const extra = extensionKinds(config);
  const latest = latestOf(facts);
  const TYPE_WORD = /^\s*(?:(?:feature|fix|chore|docs|other)\s*:|\[(?:feature|fix|chore|docs|other)\])\s*/i; // the kind is no part of a short title
  const titleOf = (item) => clip(shortTitle(oneLine(String(item.title ?? "").replace(TYPE_WORD, ""), 200)), 40);
  const nameOf = (item) => `#${item.id} (${titleOf(item)})`;
  const stateFor = (item) => stateOf(item, { latest: latest.get(String(item.id)), view, checks: checks || [], specs, extra, labelOf, now });
  const mergedAt = new Map(facts.filter((fact) => fact.kind === "merged").map((fact) => [String(fact.story), fact.ts]));
  const open = list.items.filter((item) => item.stage !== "done");
  const states = new Map(list.items.map((item) => [item.id, stateFor(item)]));

  const batch = list.batch;
  const steps = (batch?.ids || []).map((id) => list.items.find((item) => item.id === id)).filter(Boolean).map((item, at) => {
    const state = states.get(item.id);
    return { n: at + 1, text: nameOf(item), state: { id: state.id, text: state.text }, done: DONE_IDS.includes(state.id), story: item.id, todo: ["todo", "spec"].includes(item.stage) };
  });
  const from = since ?? now - DAY;
  const merged = list.items.filter((item) => states.get(item.id).id === "merged")
    .map((item) => ({ item, at: Date.parse(item.doneAt || mergedAt.get(String(item.id)) || item.resolution?.at) }))
    .filter((one) => one.at >= from).sort((a, b) => b.at - a.at)
    .map((one) => ({ id: one.item.id, title: titleOf(one.item) }));
  const flight = open.filter((item) => IN_FLIGHT_IDS.includes(states.get(item.id).id));

  const old = ageMin(view, now);
  const unread = steps.filter((step) => step.todo && !specs?.get(step.story)).length;
  const unverified = [view?.unreadable ? "PR and branch states unreadable" : "", old ? `PR and branch states are ${old} min old` : "", checks ? "" : "check files not read",
    specs?.note && unread ? `spec presence not read for ${unread} stories` : ""].filter(Boolean);

  return {
    version: 1, at: new Date(now).toISOString(), since: since === null ? null : new Date(since).toISOString(),
    phase: { name: batch ? oneLine(batch.name, 60) : null, goal: batch ? oneLine(batch.goal || "", GOAL_MAX) : null },
    goal: { title: batch ? oneLine(batch.name, 60) : null, left: steps.filter((step) => !step.done).length, steps: steps.map(({ todo, ...step }) => step) },
    tracks: [],
    noTrack: { rows: flight.map((item) => ({ id: item.id, title: titleOf(item), state: states.get(item.id) })), open: open.length - flight.length, merged },
    needs: needsLines(list, facts, { title: nameOf, clean: oneLine }),
    unverified, file: null,
  };
}

module.exports = { statusModel };
