// #713 part 1: pack -> checked proposals -> owner picks, twenty at a time -> undo the last round.
// The agent reads only the text pack; clone-local triage-pass.json keeps fingerprints, the cursor and the undo journal.
const fs = require("node:fs");
const { withLock } = require("../lib/artifacts");
const P = require("./triage-proofs");
const State = require("./triage-state");

function counts(store, list = store.read(), plan = State.planOf(store)) {
  return P.pile(list, plan, store.config.findings.inboxDays, store.now());
}
function statusLine(store, list, plan) {
  if (P.modeOf(store) === "off") return "";
  const found = counts(store, list, plan);
  const parts = [[found.without, "without a home"], [found.waiting, "to accept or close"], [found.notes, "notes"]];
  return parts.some(([n]) => n) ? `To triage: ${parts.filter(([n]) => n).map(([n, text]) => `${n} ${text}`).join(", ")}` : "";
}
function waitingLine(store) {
  if (P.modeOf(store) === "off") return "";
  const found = counts(store);
  return found.items.length || found.notes ? `Triage waits: ${found.items.length} stories, ${found.notes} notes` : "";
}
/** At the reached line: what waits and, with someone there, the command that sorts it */
function reachedLine(store) {
  const waiting = waitingLine(store);
  if (!waiting) return "";
  return require("../lib/workflow-mode").currentMode(store.root, store.config) === "Away" ? waiting : `${waiting}; trickster story triage pack`;
}
const print = (state, out) => {
  const round = state.entries.slice(state.cursor, state.cursor + 20);
  round.forEach((one, at) => out(`${at + 1}. #${one.id} ${one.label}`));
  const rest = state.entries.length - state.cursor - round.length;
  if (rest > 0) out(`${rest} more wait after this round.`);
  if (round.length) out("Owner's picks: all (story triage apply <answer>), all but --except 3,7, or --none.");
  else out("No proposals wait in this pass.");
};

function check(store, state, answers, env, cwd, out) {
  const digest = P.hash(answers);
  if (state.checked === digest) { print(state, out); return 0; }
  const list = store.read(), plan = State.planOf(store), expected = {};
  const dropped = [], valid = [];
  const proofs = P.proofsOf(answers, { env, cwd });
  for (const answer of answers) {
    const item = list.items.find((one) => one.id === answer.id), packed = state.packed.find((one) => one.id === answer.id);
    if (answer.notes) { // a punch list's group: each note is compared with its packed text
      const proved = item && require("./list-notes").prove(answer, item, proofs.tracked);
      if (proved) valid.push(proved); else dropped.push(`#${answer.id} notes ${answer.notes.join(", ")}: changed since the pack`);
      continue;
    }
    if (P.stamp(item, plan) !== packed.stamp) { dropped.push(`#${answer.id}: changed since the pack`); continue; }
    expected[answer.id] = packed.stamp;
    valid.push(P.prove(answer, item, list, proofs));
  }
  const homes = P.modeOf(store) === "ask" ? [] : valid.filter((one) => one.exit === "home");
  const changed = State.write(store, homes, expected, proofs);
  if (changed.error) throw new Error(changed.error);
  const before = state.pendingHomes || {}, pending = { ...before, ...State.joined(before, changed.journal) };
  const others = valid.filter((one) => !homes.includes(one));
  const entries = P.rows(others, list, store.config.findings.inboxDays, store.now());
  Object.assign(state, { checked: digest, entries, cursor: 0, expected, pendingHomes: pending, prs: P.mergedOf(proofs) });
  State.save(store, state);
  if (P.unreadLine(proofs)) out(P.unreadLine(proofs));
  for (const text of [...dropped, ...changed.dropped]) out(`Dropped ${text}`);
  for (const text of changed.applied) out(`Placed ${text}`);
  print(state, out);
  return 0;
}

function apply(store, state, answers, flags, env, cwd, out) {
  if (!state.checked || state.checked !== P.hash(answers)) throw new Error("the answer has not been checked, or changed: run story triage check <answer> again");
  if (flags.includes("--none")) { // an answer to this round (value 6): nothing is written, the next 20 follow
    State.settle(state);
    state.cursor += state.entries.slice(state.cursor, state.cursor + 20).length;
    State.save(store, state);
    out("None applied; the stories are kept.");
    print(state, out);
    return 0;
  }
  const at = flags.indexOf("--except"), text = at < 0 ? "" : flags[at + 1];
  if (at >= 0 && !/^\d+(,\d+)*$/.test(text || "")) throw new Error("--except needs comma-separated numbers from the shown round");
  const except = text ? text.split(",").map(Number) : [];
  const round = state.entries.slice(state.cursor, state.cursor + 20);
  if (except.some((n) => n < 1 || n > round.length)) throw new Error("--except names a number outside the shown round");
  if (!round.length && !Object.keys(state.pendingHomes || {}).length) { print(state, out); return 0; }
  const picked = round.filter((_, n) => !except.includes(n + 1));
  const proofs = P.proofsOf(picked, { env, cwd, known: state.prs });
  const changed = State.write(store, picked, state.expected, proofs);
  if (changed.error) throw new Error(changed.error);
  const pending = state.pendingHomes || {}, journal = { ...pending, ...State.joined(pending, changed.journal) };
  if (Object.keys(journal).length) state.lastApply = journal;
  state.pendingHomes = {};
  state.cursor += round.length;
  State.save(store, state);
  if (P.unreadLine(proofs)) out(P.unreadLine(proofs));
  for (const text of changed.applied) out(`Applied ${text}`);
  for (const text of changed.dropped) out(`Dropped ${text}`);
  print(state, out);
  return 0;
}

function run(rest, { store, env = process.env, out, err, cwd = store.root, caller }) {
  const [verb, file, ...flags] = rest;
  const fail = (text) => { err(`story triage ${verb}: ${text}`); return 1; };
  // pack replaces the owner's checked round, and the others write homes, decisions or their undo: the main conversation's, never an agent's
  if (env.TRICKSTER_AGENT || caller?.()) return fail("refused for an agent: propose it; the main conversation hands over the pack and the owner applies decisions");
  try {
    if (P.modeOf(store) === "off") { out("Triage is off for this work profile."); return 0; }
    if (require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away") { out(waitingLine(store) || "Triage waits: 0 stories, 0 notes"); return 0; }
    return withLock(State.fileOf(store), () => {
      const state = State.load(store);
      if (verb === "pack") {
        const list = store.read(), plan = State.planOf(store), found = counts(store, list, plan);
        const items = found.items.slice(0, 150);
        out(State.pack(store, state, list, plan, items, found.items.length - items.length, cwd));
        out(`${items.length} items; ${found.items.length - items.length} more wait. ${items.length < 5 ? "Main conversation answers; no agent." : "One agent on the cheapest model."}`);
        return 0;
      }
      if (verb === "undo") {
        State.settle(state);
        if (!state.lastApply) { out("No last apply to undo."); return 0; }
        const done = State.undo(store, state.lastApply);
        if (done.error) throw new Error(done.error);
        out(`Undone: ${done.restored.join(", ") || "none"}`);
        for (const text of done.skipped) out(`Kept ${text}`);
        delete state.lastApply;
        delete state.checked;
        State.save(store, state);
        return 0;
      }
      if (!["check", "apply"].includes(verb)) throw new Error("use story triage pack | check <answer> | apply <answer> [--except 3,7 | --none] | undo");
      if (!state.packed) throw new Error("run story triage pack first");
      let answers;
      try {
        if (fs.statSync(file).size > 1 << 20) throw new Error("the answer file is over 1 MB");
        answers = P.validate(fs.readFileSync(file, "utf8"), state.packed, store.read(), State.planOf(store)); }
      catch (error) { throw new Error(`${error.message}; run story triage check <answer> again (story triage pack for a new pass)`); }
      return verb === "check" ? check(store, state, answers, env, cwd, out) : apply(store, state, answers, flags, env, cwd, out);
    });
  } catch (error) { return fail(error.message); }
}

/** What the owner decides is the main conversation's, never an agent's and never Away: a refusal, nothing changed. "" when allowed. */
function ownerRefusal(store, { env = process.env, cwd, caller }, { agent, away }) {
  if (env.TRICKSTER_AGENT || caller?.()) return `${agent}; nothing was changed`;
  if (require("../lib/workflow-mode").currentMode(cwd || store.root, store.config) !== "Away") return "";
  return `Away: ${away}; nothing was changed. ${waitingLine(store) || "Triage waits until you return"}`;
}
/** Setting a home (value 13) */
const homeRefusal = (store, context) => ownerRefusal(store, context, { agent: "Agents propose a home: ask the main conversation to place it", away: "no home is set" });

module.exports = { run, counts, statusLine, waitingLine, reachedLine, homeRefusal, ownerRefusal };
