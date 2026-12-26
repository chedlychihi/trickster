#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): the shell gates in one node start (#410): git-flags,
// no-python, shell-traps, pr-format, lost-worktree (#919), wide-run (#1208), secret-read (#1274) after ask-gate (#1317), in that order (pr-format, lost-worktree and wide-run read files). Four starts under load
// hit the 15 s hook limit, and Claude Code then ran the action unchecked. First refusal wins (exit 2, its message on stderr only);
// a gate that throws leaves one stderr line and the loop goes on (a crash never skips the next gate); a prompting trap's context
// is kept and printed as one JSON object on exit 0. Never allows: it refuses, stays silent, or (ask-gate, a lone trickster change) answers ask with that gate's sentence.
// Only wide-run (a whole test run) and ask-gate (a trickster call) start another process (git). Tests: test/install/hook-timeouts.test.js, test/install/hook-timeouts-attacks.test.js.
const fs = require("node:fs");

const GATES = [
  { name: "ask-gate", check: (input) => require("./ask-gate").gate(input) }, // #1317: first, so a change that is not alone gets its own text; its ask counts only when no gate refuses, from the typed line only
  { name: "git-flags", check: (input) => require("./git-flags").gate(input) },
  { name: "no-python", check: (input) => require("./no-python").gate(input) },
  { name: "shell-traps", check: (input) => require("./shell-traps").gate(input) },
  { name: "pr-format", check: (input) => require("./pr-format").gate(input) },
  { name: "lost-worktree", check: (input) => require("./lost-worktree").gate(input) }, // #919: after the others, so their own texts come first
  { name: "wide-run", check: (input) => require("./wide-run").gate(input) }, // #1208: reads git and the base config, only for a wide command
  { name: "secret-read", check: (input) => require("./secret-read").gate(input) }, // #1274
];

const READ_MS = 10000;
const NOTE = "Read behind rtk; if this is only text, run it without rtk.";

// the pinned stub's own rule; a stub that cannot load counts every command as a commit (the safe side)
const isGitWrite = (command) => { try { return require("../../hooks/pinned.js").isGitWrite(command); } catch { return true; } };

/** Runs the gates over a parsed input; io.err(text) and io.out(text) write; 2 when a gate refused, or crashed on a commit or push, else 0 */
function runGates(input, gates, io) {
  const contexts = [];
  let ask = null;
  let crashed = false;
  const crash = (what, error) => { crashed = true; io.err(`trickster shell-gates: ${what} crashed (${require("../checks/secrets").errorLine(error)}); the other gates still ran\n`); };
  // #921: rtk runs the rest of its line, so every gate also judges the line read behind it (behind-rtk.js); one deadline over all readings
  const command = input?.tool_input?.command;
  const deadline = Date.now() + READ_MS;
  let behind = { lines: [], unclear: false };
  if (typeof command === "string" && /rtk/i.test(command)) {
    try { behind = require("./behind-rtk").readings(command, { powershell: /^powershell$/i.test(String(input.tool_name)) }); } catch (error) { crash("the rtk reading", error); }
  }
  const refuse = (name, message, rule) => { io.err(message); io.cause?.(name, rule || message); return 2; };
  // #1371: and the line, and each rtk reading, with its redirects out of the way (redirects.js)
  const extra = behind.lines.map((line) => ({ line, rtk: true }));
  if (typeof command === "string") {
    try {
      const { joined, dropped } = require("./redirects"), powershell = /^powershell$/i.test(String(input.tool_name));
      require("./git-flags-parse").clock.start = performance.now(); // an earlier hook of this process may have spent the budget
      for (const [at, one] of [command, ...behind.lines].entries()) {
        const next = joined(one, powershell); // and without the redirects before words: </dev/null git commit -n hides the verb
        for (const line of [next, dropped(next ?? one, powershell, true)]) if (line !== null) extra.push({ line, rtk: at > 0 });
      }
    } catch (error) { crash("the redirect reading", error); }
  }
  if (behind.unclear) return refuse("rtk", `Blocked: an rtk call in this line could not be read to its end (too many rtk in a row). ${NOTE}\n`);
  for (const gate of gates) {
    let result;
    try { result = gate.check(input); } catch (error) { crash(gate.name, error); continue; }
    if (result?.code === 2) return refuse(gate.name, result.message || `Blocked by ${gate.name}\n`, result.rule || result.message || `Blocked by ${gate.name}`);
    if (result?.context) contexts.push(result.context);
    if (result?.ask) ask = result.ask;
    for (const { line, rtk } of extra) {
      if (Date.now() > deadline) {
        return behind.lines.length ? refuse("rtk", `Blocked: the line behind rtk took too long to read. ${NOTE}\n`)
          : refuse("redirect", "Blocked: the line with a redirect took too long to read; run each command as its own call.\n");
      }
      let again;
      try { again = gate.check({ ...input, tool_input: { ...input.tool_input, command: line } }); } catch (error) { crash(gate.name, error); continue; }
      if (again?.code === 2) { const message = again.message || `Blocked by ${gate.name}\n`; return refuse(gate.name, rtk ? `${message.endsWith("\n") ? message : `${message}\n`}${NOTE}\n` : message, again.rule || message); }
    }
  }
  // a gate that did not finish checked nothing: a commit or a push is refused (like pinned.js's timeout)
  if (crashed && isGitWrite(input?.tool_input?.command)) { io.err("Blocked: no commit, push or merge while a safety gate crashes; try again.\n"); io.cause?.("safety gate", "no commit, push or merge while a safety gate crashes", { quiet: true }); return 2; }
  if (ask || contexts.length) io.out(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", ...ask, ...(contexts.length && { additionalContext: contexts.join("\n") }) } }));
  return 0;
}

function main(raw) {
  let input, text = "";
  try { text = raw ?? fs.readFileSync(0, "utf8"); input = JSON.parse(text || "{}"); } catch {
    // #824: unreadable input that names a guarded command is refused (the gates could not read it)
    if (!isGitWrite(text)) return 0;
    process.stderr.write("Blocked: the shell-gates hook could not read its input, so a guarded command was not checked. Run the command in your own terminal (outside Claude Code), where this hook does not run.\n");
    return 2;
  }
  return runGates(input, GATES, { err: (text) => process.stderr.write(text), out: (text) => process.stdout.write(text),
    cause: (label, rule, how) => { try { require("../lib/causes").hookCause(input, `shell-gates/${label}`, rule, how); } catch { process.stderr.write("cause: could not save the cause record\n"); } } });
}

if (require.main === module) process.exitCode = main();
module.exports = { main, runGates, GATES };
