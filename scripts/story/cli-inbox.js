// Main stories, Inbox exits, resolutions, log writes and milestone counts from the CLI.
const S = require("./stories");
const M = require("./management");
const Inbox = require("./inbox");
const { agentProposal } = require("./typed-set");
const { readFacts } = require("./facts");
const COMMANDS = ["main", "idea", "triage", "resolve", "answer", "drop", "milestones", "done"];
const { OPTIONS } = require("./log-types");

function run(command, rest, { store, env, out, err, local, cwd, caller }) {
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const fail = (message) => { err(message); return 1; };
  const options = { by: env.TRICKSTER_AGENT || option("--by") || "you", now: store.now(), config: store.config, agent: Boolean(env.TRICKSTER_AGENT || caller?.()) };
  const mutate = (apply) => {
    const agent = Boolean(env.TRICKSTER_AGENT || caller?.());
    const result = store.change(apply, { why: option("--why"), agent, placement: { agent, track: option("--track") } });
    if (result.error) return fail(result.error);
    const verb = command === "done" ? "Done" : command;
    out(`${verb} #${result.item.id}: ${result.item.title}${result.warning ? `; ${result.warning}` : ""}`);
    if (command === "idea" && require("./triage-proofs").modeOf(store) !== "off") out(`Active tracks: ${require("./tracks").activeOf(require("./tracks").readPlan(store.dir)).map((one) => one.name).join(", ") || "none"}`);
    if (command === "triage" && rest[1] === "accept" && !options.away && option("--track") !== undefined)
      out(require("./tracks").fillAccepted(store, result.item.id, option("--track")));
    return 0;
  };
  const id = (value) => local(value);
  if (command === "triage" && ["pack", "check", "apply", "undo"].includes(rest[0])) return require("./triage-pass").run(rest, { store, env, out, err, cwd, caller });
  if (command === "milestones") { out(M.milestones(store.read().items)); return 0; }
  if (command === "main") {
    const args = rest.slice(1);
    const verb = rest[0];
    for (const index of verb === "merge" ? [0, 1] : verb === "add" ? [] : [0]) {
      const ref = id(args[index]);
      if (ref.error) return fail(ref.error);
      args[index] = ref.id;
    }
    if (options.agent) return mutate((list) => {
      const found = verb === "add" ? Inbox.idea(list, args[0], options) : S.find(list, args[0]);
      if (found.error) return found;
      return Inbox.proposal(found.list || list, found.item, `Main ${verb}: ${args.join(" ")}`, options);
    });
    return mutate((list) => require("./mains").mainStory(list, verb, args, options));
  }
  if (command === "idea") {
    if (!rest[0] || rest[0].startsWith("--")) return fail('Usage: story idea "<text>" --why "<what and why>" [--main <id>] [--track <id|name>]');
    const why = String(option("--why") ?? "").trim();
    if (!why || why.startsWith("--")) return fail('story idea needs --why "<what and why>"');
    if (rest.includes("--track") && !option("--track")) return fail("--track needs an active track id or name");
    const ref = option("--main") === undefined ? {} : id(option("--main"));
    if (ref.error) return fail(ref.error);
    if (rest.includes("--probe") && option("--from") === undefined) return fail("--probe needs --from <id>");
    const from = option("--from") === undefined ? {} : id(option("--from"));
    if (from.error) return fail(from.error);
    if (from.id && S.find(store.read(), from.id).error) return fail(`No story #${from.id}`);
    const intake = require("./idea-intake");
    intake.closeStories(store.read(), rest[0]).forEach((line) => out(`close: ${line}`));
    return mutate((list) => intake.withWhy(Inbox.idea(list, rest[0], { ...options, short: option("--short"), main: ref.id, from: from.id, probe: rest.includes("--probe") }), why));
  }
  const [storyRef, step] = String(rest[0] || "").split(".");
  if (String(rest[0] || "").split(".").length > 2 || (step !== undefined && (!["resolve", "answer"].includes(command) || !/^\d+$/.test(step)))) return fail("Resolve needs <id>[.<step>]; other commands need a story id");
  if (command === "answer" && step === undefined) return fail('Usage: story answer <id>.<step> "<answer>"');
  const target = id(storyRef);
  if (target.error) return fail(target.error);
  if (command === "done") {
    return mutate((list) => {
      if (options.agent) return agentProposal(list, target.id, "Done", null, options);
      const result = S.doneStory(list, target.id, options);
      if (result.error) return result;
      return M.event(result.list, result.item, "resolved", result.item.resolution, options);
    });
  }
  const fields = { reason: option("--reason"), until: option("--until"), pr: option("--pr"), noPr: rest.includes("--no-pr"), route: option("--route"), serves: option("--serves") };
  for (const key of Object.keys(require("./criteria").FIELDS)) if (rest.includes(`--${key}`)) fields[key] = option(`--${key}`) ?? "";
  for (const key of ["main", "story", "to", "on"]) {
    const value = command === "triage" && rest[1] === "duplicate" && key === "to" ? rest[2] : option(`--${key}`);
    if (value === undefined) continue;
    const ref = id(value);
    if (ref.error) return fail(ref.error);
    fields[key] = Number(ref.id);
  }
  if (option("--moves") !== undefined) fields.moves = Number(option("--moves"));
  if (command === "answer") {
    // the owner answers: a subagent never does (TRICKSTER_AGENT, or the call log's agent call, #84 Part 0)
    if (options.agent || caller?.()) return fail("trickster story answer: a subagent never answers a question: the owner does");
    const RC = require("./round-cap");
    const item = S.find(store.read(), target.id).item, asked = item?.steps?.find((one) => one.id === Number(step));
    const unattended = rest.includes("--unattended"); // #1172 value 16: the orchestrator's answer, under its name
    const why = unattended && RC.unattendedRefusal(store, item, asked, rest[1] ?? "", options.now);
    if (why) return fail(why);
    const terminal = process.stdin.isTTY && process.stdout.isTTY; // the owner's own, also a tab inside Claude Code (#998)
    if (!unattended && env.CLAUDECODE && !terminal && RC.isRoundCap(asked) && RC.unattendedSince(store.root, store.config, options.now) !== null)
      return fail("trickster story answer: while unattended (Away, or a night run) the orchestrator answers a round cap with --unattended; the owner answers in their own terminal");
    if (!RC.isRoundCap(asked)) return mutate((list) => S.stepStory(list, target.id, { step, answer: rest[1] ?? "" }, options));
    const who = unattended ? "orchestrator" : "owner";
    const done = store.change((list) => {
      // again under the lock: a verdict written while this waited counts
      const now = unattended && RC.unattendedRefusal(store, S.find(list, target.id).item, asked, rest[1] ?? "", options.now);
      return now ? require("./text").refused(409, now) : RC.answer(list, target.id, step, rest[1] ?? "", { now: options.now, source: who, by: who, config: store.config, kinds: store.kinds });
    });
    if (done.error) return fail(done.error);
    const dropped = done.drop ? RC.finish(store, target.id, done.drop, { now: store.now(), env }) : null;
    if (dropped?.error) return fail(dropped.error);
    out(`answered #${target.id}.${step}: ${String(rest[1]).trim().slice(0, 60)}${dropped ? `; #${target.id} resolved wont-do (its branch is kept)${dropped.note ? `; ${dropped.note}` : ""}` : ""}`);
    return 0;
  }
  if (command === "log") {
    if (option("--kind") === "note" && require("./list-notes").isPunch(S.find(store.read(), target.id).item) && (env.TRICKSTER_AGENT || caller?.()))
      return fail('A subagent files punch-list notes only with trickster verdict <APPROVED|CHANGES> --sha <head> --low "<file>: <text>"');
    const flags = ["--kind", "--by", ...OPTIONS.map((name) => `--${name}`)];
    const words = rest.slice(1).filter((arg, index, args) => !flags.includes(arg) && (index === 0 || !flags.includes(args[index - 1])));
    const typed = Object.fromEntries(OPTIONS.map((name) => [name, option(`--${name}`)]).filter(([, value]) => value !== undefined));
    const from = typed.from === undefined ? undefined : Number(String(typed.from).replace(/^#/, ""));
    if (typed.idea !== undefined && option("--kind") !== "decision") return fail("--idea marks a decision: use --kind decision");
    const Ideas = require("./owner-ideas");
    const marked = typed.idea !== undefined;
    const done = mutate((list) => S.withItem(list, target.id, (item) => {
      if (marked) { typed.ideaText = Ideas.clean(typed.idea); typed.idea = Ideas.ideasOf(item).reduce((top, one) => Math.max(top, one.n), 0) + 1; } // the store's lock gives the number
      const text = words.join(" ") || typed.ideaText || "", extra = option("--kind") === "note" ? require("./list-notes").filed(item, text, from) : {}; // a punch list's note: one line, its file (#917)
      return extra.error ? extra : M.logEntry(item, option("--kind"), text, { ...options, fields: { ...typed, ...extra.fields }, cli: true });
    }, options));
    if (done === 0 && marked) {
      let hasSpec = true;
      try { hasSpec = require("./spec-ready").findSpecs(store, S.find(store.read(), target.id).item).specs.size > 0; } catch (error) { err(`warning: the spec lookup failed (${String(error.message).split("\n")[0].slice(0, 120)}); the next step is its spec`); }
      out(Ideas.next(target.id, typed.idea, hasSpec));
    }
    return done;
  }
  options.away = require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away";
  if (command === "triage" && rest.includes("--track") && (options.agent || caller?.())) return fail("Tracks and plan notes are the owner's: report it in your hand-off");
  if (command === "triage") return mutate((list) => Inbox.triage(list, target.id, rest[1], fields, options));
  const ref = `${target.id}${step === undefined ? "" : `.${step}`}`;
  return mutate((list) => require("./resolve").resolve(list, ref, command === "drop" ? "wont-do" : rest[1], fields, { ...options, facts: readFacts(store.factsFile).facts, clone: store.clone() }));
}

module.exports = { COMMANDS, run };
