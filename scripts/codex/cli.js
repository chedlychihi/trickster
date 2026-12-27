// `trickster codex` command line: start, status and collect a Codex job.
const { loadConfig, withDefaults } = require("../lib/config");
const { settings } = require("./settings");

// collect runs the job's tests and code outside any sandbox: said before anything runs, then --yes or a typed yes
const WARNING = (id) => `trickster codex collect runs the job's tests and code on this machine: no sandbox, with the network and the env.pass names. Review the Changes view (the diff, dashboard /codex/${id}/changes) first.`;

function askTerminal(question) {
  return new Promise((resolve) => {
    const prompt = require("node:readline").createInterface({ input: process.stdin, output: process.stderr });
    let answered = false;
    prompt.on("close", () => { if (!answered) resolve(""); });
    prompt.question(question, (answer) => { answered = true; prompt.close(); resolve(answer); });
  });
}

const PARTIAL = (id) => `trickster codex collect --partial applies the job's changes as one wip commit without running its tests (the next check does). Review the Changes view (the diff, dashboard /codex/${id}/changes) first.`;
const DISCARD = "trickster codex discard closes the job and applies nothing; its clone and report are kept aside, the branch is untouched.";

async function confirmed(id, yes, { err, isTTY, ask }, what = "collect") {
  err(what === "discard" ? DISCARD : what === "partial" ? PARTIAL(id) : WARNING(id));
  if (yes) return true;
  if (!isTTY) { err("Refused: pass --yes once you have reviewed the Changes, or answer in your own terminal."); return false; }
  if (String(await ask("Type yes to run it: ") ?? "").trim() === "yes") return true;
  err("Nothing collected.");
  return false;
}

async function main(args, { root = process.cwd(), env = process.env, out = console.log, err = console.error,
  isTTY = Boolean(process.stdin.isTTY && process.stderr.isTTY), ask = askTerminal } = {}, cause) {
  const writeError = err;
  if (cause) err = (line) => { cause.reason = String(line); cause.output = `${cause.output || ""}${line}\n`; writeError(line); };
  try {
    const config = loadConfig(root) || withDefaults({});
    if (!settings(config, env).enabled) { out("Codex is off; nothing done."); return 0; }
    const [command, id, ...options] = args;
    if (command === "review") {
      if (!id || (options.length && !(options.length === 2 && options[0] === "--role"))) throw new Error("Usage: trickster codex review <story> [--role card|security] (no answer argument)");
      const done = await require("./review").review(root, id, { env, role: options[1], out, err });
      if (done.off) out("Codex is off; nothing done.");
      return 0;
    }
    if (command === "kind" && id) { // #889: the planner's offer line
      const store = require("../story/store").openStore(root), number = Number(String(id).replace(/\D/g, ""));
      const card = require("../story/cards").readCard(store.dir, number);
      if (!card) throw new Error(`No saved card for ${id}`);
      out(require("./kinds").line(number, card.text, store.config, root)); return 0;
    }
    if (!["run", "collect", "discard"].includes(command) || !id) throw new Error("Usage: trickster codex run <story> [--timeout-minutes N] | collect <story> [--partial] [--yes] | discard <story> [--yes]");
    const runOptions = options.length === 2 && options[0] === "--timeout-minutes";
    const flags = options.every((one) => one === "--yes" || (one === "--partial" && command === "collect")) ? options : null;
    if (options.length && !(command === "run" ? runOptions : flags)) throw new Error("Unknown Codex option");
    const partial = command === "collect" && flags.includes("--partial");
    if (command !== "run" && !await confirmed(id, flags.includes("--yes"), { err, isTTY, ask }, command === "discard" ? "discard" : partial ? "partial" : "collect")) return 1;
    const done = command === "run" ? await require("./jobs").run(root, id, { env, timeoutMinutes: runOptions ? Number(options[1]) : undefined })
      : command === "discard" ? await require("./partial").discard(root, id, { env })
        : partial ? await require("./partial").partial(root, id, { env }) : await require("./collect").collect(root, id, { env });
    if (done.off) out("Codex is off; nothing done.");
    else if (done.state === "red") { err(`Codex red: ${done.reason}; report ${done.report}`); return 1; }
    else out(`Codex ${done.state}: #${done.id}, ${done.branch}${done.worktree ? `; worktree ${done.worktree}` : ""}${done.report ? `; report ${done.report}` : ""}`);
    return 0;
  } catch (error) {
    if (cause) Object.assign(cause, { reason: error.reason || error.message, output: error.output });
    err(`trickster codex: ${error.message}`); return 1;
  }
}

module.exports = { main: (args, opts = {}) => ["run", "collect"].includes(args[0])
  ? require("../lib/causes").withCause(opts.root || process.cwd(), { command: `codex ${args[0]}`, story: args[1] }, (cause) => main(args, opts, cause), { err: opts.err })
  : main(args, opts), WARNING };
