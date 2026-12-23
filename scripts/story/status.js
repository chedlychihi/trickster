// The model of `trickster story status` (parts 1a and 1b, values 2, 5-16): one pure function from the
// story list, the facts, the view, the check files and the spec reads to the plan as data. Every text a person or an agent
// wrote goes through `oneLine`, so the terminal, `--json`, a hook's context and status.md share it. No clock of its own: `now` is
// passed. Tests: test/story/status-view.test.js, test/story/status.test.js.
const { oneLine, clip, shortTitle } = require("./text");
const { stagesOf, stageLabel, extensionKinds } = require("./stages");
const { latestOf, needsLines } = require("./needs-you");
const { stateOf, IN_FLIGHT_IDS, DONE_IDS } = require("./status-state");
const { ageMin } = require("./view");
const { activeOf, cleanTracks } = require("./tracks");
const { part } = require("./mains");
const { openSteps, stepRow } = require("./goal-steps");
const { nextLine } = require("./workflow-lines");
const { computedSteps, planSteps, planView } = require("./plan-computed");
const { freeLines } = require("./waits");

const DAY = 86400000;
const GOAL_MAX = 120;
const TAIL_STATES = ["check-running", "check-red", "approved", "review", "building", "tests-written", "in-progress"]; // rows 9-15
const TAIL_MAX = 30, LINE_MAX = 117;

const TRACK_ROWS = 8;

/** The To do stories a row can print (the batch, its stored steps, the tracks, a listed main story's parts): their spec presence is read */
function specStories(list, plan = {}) {
  const listed = new Set([...(list.batch?.ids || []), ...(plan.unreadable ? [] : activeOf(plan).flatMap((track) => track.stories)),
    ...openSteps(plan).map((step) => step.story), ...(list.batch?.unfiled || [])]);
  return list.items.filter((item) => ["todo", "spec"].includes(item.stage) && (listed.has(item.id) || listed.has(item.parent) || item.tag === "ship-blocker"));
}

/** The model: { version, at, since, phase: { name, goal }, goal: { title, left, steps }, tracks, noTrack: { rows, open, merged }, needs, unverified, file } */
function statusModel({ list, facts = [], view = {}, plan = {}, checks = [], specs = new Map(), config = {}, now = Date.now(), since = null, skipped = [], withStates = false, rank = {}, drift, clone = null, planKnobs = {} }) {
  const stages = stagesOf(config?.extensions).stages;
  const labelOf = (id) => stages.find((stage) => stage.id === id)?.label || stageLabel(id);
  const extra = extensionKinds(config);
  const latest = latestOf(facts);
  const TYPE_WORD = /^\s*(?:(?:feature|fix|chore|docs|other)\s*:|\[(?:feature|fix|chore|docs|other)\])\s*/i; // the kind is no part of a short title
  const titleOf = (item) => clip(shortTitle(oneLine(String(item.title ?? "").replace(TYPE_WORD, ""), 200)), 40);
  const nameOf = (item) => `#${item.id} (${titleOf(item)})`;
  // where a stopped job stopped (value 19): outside the 40 characters of the state, cut first to keep the line under 118
  const stateFor = (item, head = nameOf(item)) => {
    const state = stateOf(item, { latest: latest.get(String(item.id)), view, checks: checks || [], specs, extra, labelOf, now });
    const step = TAIL_STATES.includes(state.id) && (item.steps || []).find((one) => !one.done);
    const room = Math.min(TAIL_MAX, LINE_MAX - `${head} | ${state.text}; next: `.length);
    return step && room > 1 ? { ...state, text: `${state.text}; next: ${oneLine(step.text.replace(/^next:\s*/i, ""), room)}` } : state;
  };
  const mergedAt = new Map(facts.filter((fact) => fact.kind === "merged").map((fact) => [String(fact.story), fact.ts]));
  const open = list.items.filter((item) => item.stage !== "done");
  const states = new Map(list.items.map((item) => [item.id, stateFor(item)]));

  const batch = list.batch;
  const from = since ?? now - DAY;
  const timeOf = (item) => Date.parse(item.doneAt || mergedAt.get(String(item.id)) || item.resolution?.at);
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const active = plan.unreadable ? [] : cleanTracks(activeOf(plan), list, facts);
  const tracked = new Set(active.flatMap((track) => track.stories));
  const rowOf = (item) => {
    const parts = item.level === "main" ? list.items.filter((one) => one.parent === item.id && part(one)) : [];
    const first = states.get(item.id).id === "merged" ? null : parts.find((one) => one.stage !== "done");
    const done = parts.filter((one) => states.get(one.id).id === "merged").length;
    const steps = !parts.length && require("./spec-parts").partsLine(item); // part steps of one story (#1164 R5): `parts n/m done`
    if (steps) return { id: item.id, title: titleOf(item), state: stateFor(item, `${nameOf(item)} ${steps}`), parts: steps };
    if (!parts.length) return { id: item.id, title: titleOf(item), state: states.get(item.id) };
    const merged = `parts ${done}/${parts.length} merged`; // on the row's line too, so the `next:` tail gets less room
    return { id: item.id, title: titleOf(item), state: stateFor(first || item, `${nameOf(item)} ${merged}`), parts: merged };
  };
  const stored = openSteps(plan).map((step) => stepRow(step, { states, view }));
  const derived = (batch?.ids || []).map((id) => list.items.find((item) => item.id === id)).filter(Boolean).map((item, at) => {
    const state = states.get(item.id);
    return { n: at + 1, text: nameOf(item), state: { id: state.id, text: state.text }, done: DONE_IDS.includes(state.id), story: item.id, pr: null };
  });
  const shown = (item) => states.get(item.id).id === "merged" && timeOf(item) >= from;
  const built = plan.unreadable ? { blockers: [], rows: derived } : computedSteps({ list, active, typed: stored, specs, states, rowOf, nameOf, shown, unfiled: batch?.unfiled });
  const steps = built.rows;
  const planned = planView(list, { states, mergedAt, nameOf, clean: oneLine });
  const first = steps.find((step) => !step.done && step.story && step.state.id === "not-started");
  const suggested = !planned && first && (() => {
    try {
      const path = require("./planner").rankPath(list, { facts, config, specs, tracks: active, ...rank }).path;
      const top = path.find((one) => !IN_FLIGHT_IDS.includes(states.get(one.id)?.id));
      return top && top.id !== first.story ? `Suggested first: ${nameOf(list.items.find((item) => item.id === top.id))}. Order kept.` : null;
    } catch { return null; }
  })();
  const order = (() => { try { return require("./next-list").orderOf({ list, plan, facts, config, clone, specs, planKnobs }); } catch { return []; } })();
  const place = new Map(order.map((id, at) => [id, at]));
  const tracks = active.map((track, at) => {
    const items = track.stories.map((id) => byId.get(id));
    const isMerged = (item) => states.get(item.id).id === "merged";
    const kept = items.filter((item) => item.stage !== "done" && !isMerged(item)); // R1: a done story is a count, never a row
    const named = kept.filter((item) => place.has(item.id)).sort((x, y) => place.get(x.id) - place.get(y.id)); // R3: the plan's order, the rest in track order after
    const rows = [...named, ...kept.filter((item) => !place.has(item.id))].map(rowOf);
    const done = items.filter(isMerged), flying = (row) => IN_FLIGHT_IDS.includes(row.state.id);
    const shown = new Set([...rows.filter(flying), ...rows.filter((row) => !flying(row))].slice(0, TRACK_ROWS));
    return { id: track.id, n: at + 1, name: oneLine(track.name, 60), direction: oneLine(track.direction, 120),
      rows: rows.filter((row) => shown.has(row)), later: rows.filter((row) => !shown.has(row)),
      merged: done.filter((item) => timeOf(item) >= from).map((item) => ({ id: item.id, title: titleOf(item) })),
      mergedCount: done.filter((item) => !track.stories.includes(item.parent)).length }; // a part of a story in the track counts with it
  });
  // #1151: a merge outside the gate left a low unanswered
  const Lows = require("./verdict-lows"), lowFacts = facts.filter((one) => ["low", "low-answer"].includes(one.kind));
  const lows = !lowFacts.length ? [] : list.items.filter((item) => item.stage === "done").flatMap((item) => Lows.lowsOf(lowFacts, [String(item.id), `${clone}-${item.id}`])
    .filter((low) => !low.answered).map((low) => ({ text: `${nameOf(item)}: unanswered low ${item.id}.${low.n} (${oneLine(low.file, 60)}): ${Lows.answerWith(item.id, low)}`, story: item.id, source: "low" })));
  const notes = (plan.unreadable ? [] : plan.needs || []).map((note) => {
    const item = byId.get(note.story);
    const name = item ? `${nameOf(item)}: ` : note.story ? `#${Number(note.story)}: ` : "";
    return { text: `${name}${oneLine(note.text, 160)}`, story: note.story ?? null, source: "note", n: note.n };
  });
  const merged = list.items.filter((item) => states.get(item.id).id === "merged" && !tracked.has(item.id))
    .map((item) => ({ item, at: timeOf(item) }))
    .filter((one) => one.at >= from).sort((a, b) => b.at - a.at)
    .map((one) => ({ id: one.item.id, title: titleOf(one.item) }));
  const loose = open.filter((item) => !tracked.has(item.id));
  const flight = loose.filter((item) => IN_FLIGHT_IDS.includes(states.get(item.id).id));

  // one line a story that went red since the window's start (value 23)
  const red = since === null ? [] : open.flatMap((item) => {
    const first = facts.find((fact) => ["red", "codex-red"].includes(fact.kind) && String(fact.story) === String(item.id) && Date.parse(fact.ts) >= since);
    return first ? [{ text: `${nameOf(item)}: check red since ${new Date(first.ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`, story: item.id, source: "red" }] : [];
  });

  const old = ageMin(view, now);
  const unread = specStories(list, plan).filter((item) => !specs?.get(item.id)?.specs?.length).length;
  const unverified = [view?.unreadable ? "PR and branch states unreadable" : "", old ? `PR and branch states are ${old} min old` : "", checks ? "" : "check files not read",
    specs?.note && unread ? `spec presence not read for ${unread} stories` : "", plan.unreadable ? "plan.json unreadable" : "", ...skipped].filter(Boolean);

  const own = planned && planSteps({ list, blockers: built.blockers, typed: stored, states, nameOf, clean: oneLine });
  // the dashboard alone: how many of a step's parts are through
  const partsOf = () => Object.fromEntries([...steps, ...(own || [])].flatMap((step) => { const parts = byId.has(step.story) && rowOf(byId.get(step.story)).parts; return parts ? [[step.story, parts]] : []; }));

  return {
    version: 1, at: new Date(now).toISOString(), since: since === null ? null : new Date(since).toISOString(),
    phase: { name: batch ? oneLine(batch.name, 60) : null, goal: batch ? oneLine(batch.goal || "", GOAL_MAX) : null },
    goal: { title: batch ? oneLine(batch.name, 60) : "Next steps", left: steps.filter((step) => !step.done).length, steps },
    blockers: (planned ? planned.blockers : built.blockers.map((row) => row.text)).map((name) => `${name} blocks shipping: first`), suggested: suggested || null,
    plan: planned && { rows: planned.rows, lines: planned.lines, steps: own },
    tracks, free: freeLines(open, 5, titleOf), drift: drift ?? require("./drift").storyDrift({ list, plan, view }),
    noTrack: { rows: flight.map((item) => ({ id: item.id, title: titleOf(item), state: states.get(item.id) })), open: loose.length - flight.length, merged },
    needs: [...needsLines(list, facts, { title: nameOf, clean: oneLine }), ...lows, ...red, ...notes],
    unverified, file: null,
    next: Object.fromEntries(open.filter((item) => IN_FLIGHT_IDS.includes(states.get(item.id).id)).map((item) => [item.id, nextLine({ state: states.get(item.id), route: item.route?.path })]).filter(([, line]) => line)), // #874: the map's line a story in flight gets
    ...(withStates ? { states: Object.fromEntries([...states].map(([id, one]) => [id, { id: one.id, text: one.text }])), parts: partsOf() } : {}),
  };
}

module.exports = { statusModel, specStories };
