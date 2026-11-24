const { loadConfig, withDefaults } = require("../lib/config");
const { settings } = require("./settings");

async function main(args, { root = process.cwd(), env = process.env, out = console.log, err = console.error } = {}) {
  try {
    const config = loadConfig(root) || withDefaults({});
    if (!settings(config, env).enabled) { out("Codex is off; nothing done."); return 0; }
    const [command, id, ...options] = args;
    if (!["run", "collect"].includes(command) || !id) throw new Error("Usage: trickster codex run <story> [--timeout-minutes N] | collect <story>");
    if (options.length && (command !== "run" || options.length !== 2 || options[0] !== "--timeout-minutes")) throw new Error("Unknown Codex option");
    const done = command === "run" ? await require("./jobs").run(root, id, { env, timeoutMinutes: options.length ? Number(options[1]) : 15 })
      : await require("./collect").collect(root, id, { env });
    if (done.off) out("Codex is off; nothing done.");
    else if (done.state === "red") { err(`Codex red: ${done.reason}; report ${done.report}`); return 1; }
    else out(`Codex ${done.state}: #${done.id}, ${done.branch}; worktree ${done.worktree}; report ${done.report}`);
    return 0;
  } catch (error) { err(`trickster codex: ${error.message}`); return 1; }
}

module.exports = { main };
