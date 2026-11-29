// Main stories, Inbox exits, resolutions, log writes and milestone counts from the CLI.
const S = require("./stories");
const M = require("./management");
const Inbox = require("./inbox");
const { agentProposal } = require("./typed-set");
const { readFacts } = require("./facts");
const COMMANDS = ["main", "idea", "triage", "resolve", "answer", "drop", "milestones", "done", "undo"];
const { OPTIONS } = require("./log-types");

function run(command, rest, { store, env, out, err, local, cwd }) {
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const fail = (message) => { err(message); return 1; };
  const options = { by: env.TRICKSTER_AGENT || option("--by") || "you", now: store.now(), config: store.config, agent: Boolean(env.TRICKSTER_AGENT) };
  const mutate = (apply) => {
    const result = store.change(apply);
    if (result.error) return fail(result.error);
    const verb = command === "done" ? "Done" : command === "undo" ? "Open again" : command;
    out(`${verb} #${result.item.id}: ${result.item.title}${result.warning ? `; ${result.warning}` : ""}`);
    return 0;
  };
  const id = (value) => local(value);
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
    if (!rest[0] || rest[0].startsWith("--")) return fail('Usage: story idea "<text>" [--main <id>]');
    const ref = option("--main") === undefined ? {} : id(option("--main"));
    if (ref.error) return fail(ref.error);
    return mutate((list) => Inbox.idea(list, rest[0], { ...options, main: ref.id }));
  }
  const [storyRef, step] = String(rest[0] || "").split(".");
  if (String(rest[0] || "").split(".").length > 2 || (step !== undefined && (!["resolve", "answer"].includes(command) || !/^\d+$/.test(step)))) return fail("Resolve needs <id>[.<step>]; other commands need a story id");
  if (command === "answer" && step === undefined) return fail('Usage: story answer <id>.<step> "<answer>"');
  const target = id(storyRef);
  if (target.error) return fail(target.error);
  if (["done", "undo"].includes(command)) {
    return mutate((list) => {
      if (options.agent && command === "done") return agentProposal(list, target.id, "Done", null, options);
      const found = S.find(list, target.id);
      if (found.error) return found;
      const result = (command === "done" ? S.doneStory : S.undoStory)(list, target.id, options);
      if (result.error) return result;
      return M.event(result.list, result.item, command === "done" ? "resolved" : "forced", command === "done" ? result.item.resolution : { fields: { stage: "todo" }, reason: "story undo" }, options);
    });
  }
  const fields = { reason: option("--reason"), until: option("--until"), pr: option("--pr"), noPr: rest.includes("--no-pr"), route: option("--route") };
  for (const key of ["main", "story", "to", "on"]) {
    const value = command === "triage" && rest[1] === "duplicate" && key === "to" ? rest[2] : option(`--${key}`);
    if (value === undefined) continue;
    const ref = id(value);
    if (ref.error) return fail(ref.error);
    fields[key] = Number(ref.id);
  }
  if (option("--moves") !== undefined) fields.moves = Number(option("--moves"));
  if (command === "answer") return mutate((list) => S.stepStory(list, target.id, { step, answer: rest[1] ?? "" }, options));
  if (command === "log") {
    const flags = ["--kind", "--by", ...OPTIONS.map((name) => `--${name}`)];
    const words = rest.slice(1).filter((arg, index, args) => !flags.includes(arg) && (index === 0 || !flags.includes(args[index - 1])));
    const typed = Object.fromEntries(OPTIONS.map((name) => [name, option(`--${name}`)]).filter(([, value]) => value !== undefined));
    return mutate((list) => S.withItem(list, target.id, (item) => M.logEntry(item, option("--kind"), words.join(" "), { ...options, fields: typed, cli: true }), options));
  }
  options.away = require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away";
  if (command === "triage") return mutate((list) => Inbox.triage(list, target.id, rest[1], fields, options));
  const ref = `${target.id}${step === undefined ? "" : `.${step}`}`;
  return mutate((list) => require("./resolve").resolve(list, ref, command === "drop" ? "wont-do" : rest[1], fields, { ...options, facts: readFacts(store.factsFile).facts, clone: store.clone() }));
}

module.exports = { COMMANDS, run };
