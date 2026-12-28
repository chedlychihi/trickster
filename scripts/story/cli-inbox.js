// Ideas, answers and log writes from the CLI.
const S = require("./stories");
const M = require("./management");
const Inbox = require("./inbox");
const COMMANDS = ["idea", "answer"];
const { OPTIONS } = require("./log-types");

function run(command, rest, { store, env, out, err, local, cwd, caller }) {
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const fail = (message) => { err(message); return 1; };
  const options = { by: env.TRICKSTER_AGENT || option("--by") || "you", now: store.now(), config: store.config, agent: Boolean(env.TRICKSTER_AGENT || caller?.()) };
  const mutate = (apply) => {
    const agent = Boolean(env.TRICKSTER_AGENT || caller?.());
    const result = store.change(apply, { why: option("--why"), agent, placement: { agent, track: option("--track") } });
    if (result.error) return fail(result.error);
    out(`${command} #${result.item.id}: ${result.item.title}${result.warning ? `; ${result.warning}` : ""}`);
    if (command === "idea") out(`Active tracks: ${require("./tracks").activeOf(require("./tracks").readPlan(store.dir)).map((one) => one.name).join(", ") || "none"}`);
    return 0;
  };
  const id = (value) => local(value);
  if (command === "idea") {
    if (!rest[0] || rest[0].startsWith("--")) return fail('Usage: story idea "<text>" [--why "<what and why>"] [--file <path>]… [--gap [--ask "<question>"]] [--track <id|name>]');
    if (/^[a-z-]+$/.test(rest[0].trim())) return fail(`story idea: "${rest[0]}" is one word, not an idea; to see the stories run trickster story list`);
    const why = String(option("--why") ?? "").trim();
    if (why.startsWith("--") || (rest.includes("--why") && option("--why") === undefined)) return fail('--why needs its text: --why "<what and why>"');
    const files = rest.flatMap((arg, at) => (arg === "--file" ? [rest[at + 1] ?? ""] : []));
    if (files.some((file) => !file.trim() || file.startsWith("--"))) return fail("--file needs a path");
    if (rest.includes("--track") && !option("--track")) return fail("--track needs an active track id or name");
    if (rest.includes("--probe") && option("--from") === undefined) return fail("--probe needs --from <id>");
    const ask = String(option("--ask") ?? "").trim();
    if (rest.includes("--ask") && (!rest.includes("--gap") || !ask || ask.startsWith("--"))) return fail('--ask needs --gap and its question: --gap --ask "<question>"');
    const from = option("--from") === undefined ? {} : id(option("--from"));
    if (from.error) return fail(from.error);
    if (from.id && S.find(store.read(), from.id).error) return fail(`No story #${from.id}`);
    const intake = require("./idea-intake");
    intake.closeStories(store.read(), rest[0]).forEach((line) => out(`close: ${line}`));
    const code = mutate((list) => {
      const filed = Inbox.idea(list, rest[0], { ...options, short: option("--short"), from: from.id, probe: rest.includes("--probe"), gap: rest.includes("--gap"), ask: ask || undefined, files });
      return why ? intake.withWhy(filed, why) : filed;
    });
    if (code === 0 && rest.includes("--gap")) out(require("./gap-place").lineFor(store, { files, ask }));
    return code;
  }
  const [storyRef, step] = String(rest[0] || "").split(".");
  if (String(rest[0] || "").split(".").length > 2 || (step !== undefined && (command !== "answer" || !/^\d+$/.test(step)))) return fail("answer needs <id>.<step>; log needs a story id");
  if (command === "answer" && step === undefined) return fail('Usage: story answer <id>.<step> "<answer>"');
  const target = id(storyRef);
  if (target.error) return fail(target.error);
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
    out(`answered #${target.id}.${step}: ${String(rest[1]).trim().slice(0, 60)}${dropped ? `; #${target.id} ended as dropped (its branch is kept)${dropped.note ? `; ${dropped.note}` : ""}` : ""}`);
    return 0;
  }
  if (command === "log") {
    // a flag with no value: taken out before the parsing below, which drops the word after each flag
    const first = rest.includes("--first-round");
    rest = rest.filter((arg) => arg !== "--first-round");
    if (first && option("--kind") !== "decision") return fail(`--first-round marks a decision: trickster story log ${target.id} --kind decision --first-round --source "<their words>" "<what>"`);
    const kind = option("--kind") || "note"; // a text alone is a note
    if (kind === "note" && require("./list-notes").isPunch(S.find(store.read(), target.id).item))
      return fail('Punch lists take no new note: a find is one line under Ideas: trickster story idea "<file>: <text>" --why "<what and why>"');
    const flags = ["--kind", "--by", "--why", ...OPTIONS.map((name) => `--${name}`)];
    const bad = rest.find((arg, at) => arg.startsWith("--") && !flags.includes(arg) && !flags.includes(rest[at - 1]));
    if (bad) return fail(`story log: unknown flag ${bad}; a note is trickster story log ${target.id} "<text>", a decision adds --kind decision`);
    const words = rest.slice(1).filter((arg, index, args) => !flags.includes(arg) && (index === 0 || !flags.includes(args[index - 1])));
    const typed = Object.fromEntries(OPTIONS.map((name) => [name, option(`--${name}`)]).filter(([, value]) => value !== undefined));
    if (typed.idea !== undefined && option("--kind") !== "decision") return fail(`--idea marks a decision: trickster story log ${target.id} --kind decision --idea "<text>"`);
    if (first) typed.firstRound = true;
    const Ideas = require("./owner-ideas");
    const marked = typed.idea !== undefined;
    const done = mutate((list) => S.withItem(list, target.id, (item) => {
      if (marked) { typed.ideaText = Ideas.clean(typed.idea); typed.idea = Ideas.ideasOf(item).reduce((top, one) => Math.max(top, one.n), 0) + 1; } // the store's lock gives the number
      return M.logEntry(item, kind, words.join(" ") || typed.ideaText || "", { ...options, fields: typed, cli: true });
    }, options));
    if (done === 0 && marked) {
      let hasSpec = true;
      try { hasSpec = require("./spec-ready").findSpecs(store, S.find(store.read(), target.id).item).specs.size > 0; } catch (error) { err(`warning: the spec lookup failed (${String(error.message).split("\n")[0].slice(0, 120)}); the next step is its spec`); }
      out(Ideas.next(target.id, typed.idea, hasSpec));
    }
    return done;
  }
}

module.exports = { COMMANDS, run };
