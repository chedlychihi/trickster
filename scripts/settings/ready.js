// #1211 (docs/specs/setup-asks.md, setup-asks-data.md): the ready sets and questions of setup, their change list,
// the one write under the settings lock and the read-back. The table: ready-table.js. Loaded only by the commands that use it.
const fs = require("node:fs");
const path = require("node:path");
const Settings = require("../lib/settings");
const WM = require("../lib/workflow-mode");
const Config = require("../lib/config");
const Work = require("../lib/config-work");
const Store = require("../lib/main-checkout").cloneSettings;
const { SETS, TOPICS, QUESTIONS } = require("./ready-table");

const DAY = ["light", "normal", "turbo"];
const RANK = { never: 0, ask: 1, always: 2 };
const keyOf = (profile, knob) => (knob === "modes.usageCap" ? knob : `work.profiles.${profile}.${knob}`);

/** One knob the way its reader reads it */
function valueOf(config, root, profile, knob) {
  if (knob === "modes.usageCap") return config.modes.usageCap;
  if (knob === "stories") return require("../story/one-list").storyCap(config, root, profile).cap;
  const kind = /^agents\.(.+)\.model$/.exec(knob)?.[1];
  if (kind) return config.work.profiles[profile].agents?.[kind]?.model ?? Work.SHIPPED[kind].model;
  return knob.split(".").reduce((value, part) => value?.[part], config.work.profiles[profile]);
}
const valuesOf = (config, root, profile, question) => question.knobs.map((knob) => valueOf(config, root, profile, knob));

/** The project's own side of `root`: its config without this clone's values, the shipped one before a config exists */
function contextOf(root) {
  const exists = fs.existsSync(path.join(root, Config.CONFIG_FILE));
  const team = exists ? Settings.teamOf(root) : { raw: {}, config: Config.withDefaults({}) };
  const questions = QUESTIONS.filter((one) => one.id !== "looks" || !exists || team.raw.ui);
  return { root, team: team.config, questions };
}
const effective = (context, entries) => Settings.apply(context.team, entries);
const asked = (context) => context.questions.filter((one) => !one.hidden);

/** The stricter of the wanted and the project's value: refinement and the short way are never loosened */
function strict(question, value, project) {
  if (question.id === "refine") return RANK[value] >= RANK[project] ? value : project;
  if (question.id === "short") return Math.min(value, project);
  return value;
}

/** A set's own values, per question id; every other question is the project's */
function setValues(context, name) {
  const project = (knob) => valueOf(context.team, context.root, "normal", knob);
  if (name === "fast") return { looks: [1] };
  if (name !== "careful") return {};
  return { pace: [Math.min(1, project("builders")), Math.min(3, project("stories"))], stop: [Math.min(75, project("modes.usageCap"))], refine: ["always"], short: [0] };
}

/** The words after --ready: { set, answers: { id: option } }; anything unknown is refused with the valid ones */
function parse(context, args) {
  const out = { set: null, answers: {} };
  for (const arg of args) {
    const at = arg.indexOf("=");
    if (at < 0) {
      if (!Object.hasOwn(SETS, arg) || out.set) throw new Error(`unknown set "${arg}"; choose one of ${Object.keys(SETS).join(", ")}`);
      out.set = arg;
      continue;
    }
    const id = arg.slice(0, at), option = arg.slice(at + 1), question = asked(context).find((one) => one.id === id);
    if (!question) throw new Error(`unknown id "${id}"; choose ${asked(context).map((one) => one.id).join(", ")}`);
    const valid = [...question.options.map((one) => one.id), "project"];
    if (!valid.includes(option)) throw new Error(`${id}: unknown answer "${option}"; choose ${valid.join(", ")}`);
    out.answers[id] = option;
  }
  return out;
}

/** Removes one key, also where it is a leaf of an own parent entry; that entry's other leaves stay */
function clear(entries, key) {
  delete entries[key];
  const parts = key.split(".");
  const drop = (object, [head, ...rest]) => {
    if (!Object.hasOwn(object, head)) return;
    if (rest.length) {
      if (!Store.object(object[head])) return;
      drop(object[head], rest);
      if (Object.keys(object[head]).length) return;
    }
    delete object[head];
  };
  for (let at = parts.length - 1; at > 0; at--) {
    const parent = parts.slice(0, at).join("."), own = entries[parent];
    if (!own || !Store.object(own.value)) continue;
    drop(own.value, parts.slice(at));
    if (!Object.keys(own.value).length) delete entries[parent];
  }
}

/** Changes `entries` in place; `view` is the profile the set or the clone uses. Returns what was asked for there, by question id */
function plan(context, { set, answers }, view, entries) {
  const wanted = {};
  const write = (profile, question, value) => question.knobs.forEach((knob, at) => {
    const key = keyOf(profile, knob), project = valueOf(context.team, context.root, profile, knob);
    const next = strict(question, value[at], project);
    if (next === project) clear(entries, key);
    else {
      clear(entries, key);
      entries[key] = { value: next, at: new Date().toISOString(), by: "owner" };
    }
    if (profile === view) (wanted[question.id] ||= [])[at] = next;
  });
  const projectOf = (profile, question) => valuesOf(context.team, context.root, profile, question);
  if (set) {
    const own = setValues(context, set);
    for (const question of context.questions) {
      for (const profile of DAY) for (const knob of question.knobs) clear(entries, keyOf(profile, knob));
      wanted[question.id] = projectOf(view, question);
      if (own[question.id]) write(view, question, own[question.id]);
    }
  }
  for (const [id, option] of Object.entries(answers)) {
    const question = context.questions.find((one) => one.id === id);
    for (const profile of id === "pace" ? [view] : DAY) write(profile, question, option === "project" ? projectOf(profile, question) : question.options.find((one) => one.id === option).value);
  }
  return wanted;
}

/** The profile in use now and the one after the answers; `pace` alone is refused where the profile has its own number */
function profiles(context, { set, answers }) {
  const now = WM.profileName(context.root, effective(context, Store.readState(context.root).entries));
  if (set) return { now, view: SETS[set].profile || context.team.work.default };
  if (answers.pace && (now === "light" || now === "night")) throw new Error("Light and Night have their own number: choose a set, or trickster work normal first");
  const view = now === "night" ? context.team.work.default : now; // night is left alone and nothing switches
  return { now: view, view };
}

function shown(question, values) {
  const one = [...new Set(values)].join(" / ");
  if (question.id === "pace") return values.join(" / ");
  if (question.id === "stop") return one === "off" ? one : `${one}%`;
  if (question.id === "short") return one === "0" ? "off" : `${one} lines`;
  return one;
}

/** The change list: [{ question?, text }] and the first and last line around it */
function changes(context, request, { now, view }, before, after) {
  const rows = [];
  for (const question of context.questions) {
    const from = valuesOf(before, context.root, now, question), to = valuesOf(after, context.root, view, question);
    if (from.join() === to.join()) continue;
    const moved = question.id === "pace" && now !== view ? ` (work profile ${view})` : "";
    rows.push({ question, text: `${question.label}: ${shown(question, from)} -> ${shown(question, to)}${question.id === "lines" ? " lines" : ""}${moved}` });
  }
  if (now !== view && !rows.some((row) => row.question.id === "pace")) rows.unshift({ text: `work profile: ${now} -> ${view}` });
  const own = Object.keys(request.answers).filter((id) => request.answers[id] !== "project").map((id) => context.questions.find((one) => one.id === id).label);
  const head = `After this: ${request.set ? SETS[request.set].label : view}${own.length ? `, with your own ${own.join(" and ")}` : ""}`;
  const same = asked(context).length - rows.filter((row) => row.question && !row.question.hidden).length;
  return { head, rows, tail: `${same} ${same === 1 ? "answer stays as it is" : "answers stay as they are"}` };
}

const current = (root, profile, knob) => valueOf(Config.loadConfig(root) || Settings.apply(Config.withDefaults({}), Store.readState(root).entries), root, profile, knob);

/** Each asked value as its reader reads it: { code, bad: { question id: line } }. `read` is a test's */
function readBack(root, profile, wanted, read = current) {
  const bad = {};
  for (const question of QUESTIONS) {
    for (const [at, value] of Object.entries(wanted[question.id] || [])) {
      const knob = question.knobs[at], got = read(root, profile, knob);
      if (got !== value) bad[question.id] = `not in effect: ${question.label}: ${knob === "stories" ? "this project allows" : "it reads"} ${got}`;
    }
  }
  return { code: Object.keys(bad).length ? 1 : 0, bad };
}

/** `settings --ready` (write false) and `set --ready` (write true); returns the exit code */
function run(root, args, { write, out }) {
  const context = contextOf(root), request = parse(context, args);
  const entries = structuredClone(Store.readState(root).entries), before = effective(context, entries);
  const where = profiles(context, request);
  if (!write) {
    plan(context, request, where.view, entries);
    const list = changes(context, request, where, before, effective(context, entries));
    for (const line of list.rows.length ? [list.head, ...list.rows.map((row) => row.text), list.tail] : ["Nothing changes"]) out(line);
    return 0;
  }
  let wanted, old, fresh, failed = false;
  Store.update(root, (own) => {
    old = effective(context, own);
    wanted = plan(context, request, where.view, own);
    fresh = effective(context, own);
  }, {
    after: () => {
      if (!request.set) return;
      try { if (request.set === "balanced") WM.clearProfile(root); else WM.setProfile(root, SETS[request.set].profile); } catch { failed = true; }
    },
  });
  const list = changes(context, request, where, old, fresh);
  const { code, bad } = readBack(root, where.view, wanted);
  if (!list.rows.length && !code && !failed) { out("Nothing changes"); return 0; }
  out(list.head);
  for (const row of list.rows) {
    if (row.question && bad[row.question.id]) continue;
    out(failed ? row.text : `${row.text}: ${row.question?.follow ? "saved; Claude follows it" : "in effect"}`);
  }
  for (const line of Object.values(bad)) out(line);
  out(list.tail);
  if (failed) out("settings written, work profile not: run it again");
  return failed ? 1 : code;
}

/** `--json`: the questions with the value now and the recommended one (the set's, else the project's), for the skill to ask from */
function json(root, args) {
  const context = contextOf(root), { set } = parse(context, args);
  const clone = effective(context, Store.readState(root).entries);
  const now = WM.profileName(root, clone), view = set ? SETS[set].profile || context.team.work.default : now === "night" ? context.team.work.default : now;
  const project = (knob) => valueOf(context.team, root, "normal", knob);
  const jobs = project("builders"), stop = Math.min(75, project("modes.usageCap"));
  const fast = ["The main conversation builds", "One job at a time", "Two jobs side by side", "Three jobs side by side"][valueOf(context.team, root, "turbo", "builders")] || `${valueOf(context.team, root, "turbo", "builders")} jobs side by side`;
  const screen = context.questions.some((one) => one.id === "looks") ? ` Offers one better version of a screen, not ${project("uxFindings.proposals")}.` : "";
  const lines = {
    balanced: `The way this project is set up: ${jobs === 0 ? "the main conversation builds, one job at a time" : jobs === 1 ? "one job at a time" : `${jobs} jobs side by side`}, no new work after ${project("modes.usageCap")}% of your weekly Claude limit.`,
    careful: `${jobs === 0 ? "The main conversation builds, one job at a time" : "One job at a time"}, no new work after ${stop}%. A second agent checks every plan before anything is built. Slower.`,
    fast: `${fast}; for a strong PC and a large Claude plan.${screen} Same tests and reviews.`,
  };
  const questionOf = (question) => {
    const theirs = valuesOf(context.team, root, view, question);
    const offered = question.options.filter((one) => question.id !== "refine" || strict(question, one.value[0], theirs[0]) === one.value[0]);
    const list = offered.some((one) => one.value.join() === theirs.join()) ? offered : [...offered, { id: "project", label: `The project's value: ${shown(question, theirs)}`, value: theirs }];
    const own = set && setValues(context, set)[question.id];
    const best = (own && list.find((one) => one.value.join() === own.join())) || list.find((one) => one.value.join() === theirs.join()) || list.at(-1);
    const present = valuesOf(clone, root, view, question).join();
    return { id: question.id, question: question.question,
      options: [best, ...list.filter((one) => one !== best)].map((one) => ({ id: one.id, label: one.label, recommended: one === best, now: one.value.join() === present })) };
  };
  return { profile: view, sets: Object.entries(SETS).map(([id, one]) => ({ id, label: one.label, line: lines[id] })),
    topics: Object.entries(TOPICS).map(([id, label]) => ({ id, label, questions: asked(context).filter((one) => one.topic === id).map(questionOf) })) };
}

const ownEntries = (root) => Settings.inspect(Store.readState(root).entries).good;

/** One note per own value that is looser than the project's now (a project that tightened later), for `doctor --setup` */
function looser(root) {
  const team = contextOf(root).team, mine = Settings.apply(team, ownEntries(root)), notes = [];
  const note = (key, value, project) => notes.push(`own value looser than the project's: ${key} is ${value}, the project says ${project} (trickster unset ${key})`);
  for (const profile of Work.NAMES) {
    for (const [knob, isLooser] of [["refinement", (a, b) => RANK[a] < RANK[b]], ["shortLines", (a, b) => a > b]]) {
      const value = mine.work.profiles[profile][knob], project = team.work.profiles[profile][knob];
      if (isLooser(value, project)) note(`work.profiles.${profile}.${knob}`, value, project);
    }
  }
  const cap = mine.modes.usageCap, project = team.modes.usageCap;
  if (cap !== project && cap <= 75 && project < cap) note("modes.usageCap", cap, project);
  return notes;
}

/** `works as: …`: the profile in use and how many own values apply to it */
function worksAs(root, profile) {
  const count = Object.keys(ownEntries(root)).filter((key) => key.startsWith(`work.profiles.${profile}.`) || key === "modes.usageCap" || key === "heavySlots").length;
  return `works as: ${profile}${count ? `, ${count} value${count === 1 ? "" : "s"} of your own` : ""} (change it: /trickster:setup how)`;
}

module.exports = { run, json, readBack, looser, worksAs };
