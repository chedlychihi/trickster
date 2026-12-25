// `trickster extend check <name>` and `extend place <name>` (#1198, docs/specs/own-agents.md values 2 to 4): a project's
// own agent or skill in trickster's form, every fault named at once; `place` writes an agent's entry after a passed
// try. Tests: test/story/extend-place.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Own = require("../lib/own-agents");
const { git } = require("../ship/context");
const { CONFIG_FILE, parseConfig } = require("../lib/config");
const { GATES, PACKAGE } = require("../lib/overrides");
const { convert } = require("../lib/migrations");

const USAGE = "trickster extend check <name> | extend place <name> [--files <pattern,pattern>] [--result report|stop] --tried <hand-off of the try>";
const SIZE = 6 * 1024;
const skillFile = (name) => `.claude/skills/${name}/SKILL.md`;

/** trickster's agents, skills, rules and gates: no own part takes their name */
const coreNames = () => new Set([...Own.takenNames(), ...fs.readdirSync(path.join(PACKAGE, "skills")),
  ...fs.readdirSync(path.join(PACKAGE, "rules")).map((file) => file.replace(/\.md$/, "")), ...GATES]);

/** Every fault of one file, as lines */
function faults(kind, name, text) {
  const head = Own.headOf(text), out = [];
  const need = (ok, fault) => { if (!ok) out.push(fault); };
  need(head.name === name, `head: name must be ${name}, as the file`);
  need(/^Use when\b/.test(head.description || ""), 'head: description must start with "Use when"');
  need(Buffer.byteLength(text) <= SIZE, `size: ${Buffer.byteLength(text)} bytes, over 6 KB`);
  need(!coreNames().has(name), `name: ${name} is taken by a core agent, skill, rule or gate`);
  const refused = kind === "agent" ? ["permissionMode", "hooks", "mcpServers"] : ["allowed-tools", "hooks"];
  for (const key of refused) need(!Object.hasOwn(head, key), `head: ${key} is refused`);
  if (kind === "skill") {
    need(/^\d+\.[ \t]+\S/m.test(text), "body: numbered steps are missing");
    need(/\bends?\b/i.test(text), "body: how it ends is missing");
    return out;
  }
  for (const key of ["tools", "model", "effort"]) need(head[key], `head: ${key} is missing`);
  const tools = toolsOf(head);
  need(!tools.some((tool) => tool.includes("*")), 'tools: "*" is refused, list each tool');
  need(!tools.some((tool) => ["Agent", "Task"].includes(tool)), "tools: Agent is refused");
  need(!head.effort || ["low", "medium"].includes(head.effort.toLowerCase()), `head: effort ${head.effort} is refused, low or medium`);
  need(text.includes("agent-traps"), "body: it must read rule agent-traps");
  for (const part of ["Input", "Steps", "Limits", "Report"]) need(new RegExp(`^#{1,3} ${part}\\b`, "m").test(text), `body: the part "## ${part}" is missing`);
  need(text.includes("agent-reports"), "body: the Report part must name rule agent-reports");
  return out;
}
const toolsOf = (head) => String(head.tools || "").replace(/^\[|\]$/g, "").split(",").map((one) => one.trim().replace(/^["']|["']$/g, "").split("(")[0].trim()).filter(Boolean); // a rule in brackets is the same tool
const read = (file) => { try { return fs.readFileSync(file, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; } };

/** The own agent and skill of `name` in the checkout, checked → { agent (its text), found, faults } */
function check(root, name) {
  const parts = [["agent", Own.fileOf(name)], ["skill", skillFile(name)]].map(([kind, file]) => ({ kind, file, text: read(path.join(root, file)) })).filter((one) => one.text !== null);
  return { agent: parts.find((one) => one.kind === "agent")?.text ?? null, found: parts.map((one) => one.file),
    faults: parts.flatMap((one) => faults(one.kind, name, one.text).map((fault) => `${one.file}: ${fault}`)) };
}

/** Why the hand-off of the try does not prove it passed, else null (value 3) */
function tryProblem(file, agent, result) {
  if (!file) return "no --tried: try the agent once on a sample job first, then give its hand-off file";
  const text = read(file);
  if (text === null) return `the hand-off of the try is not there: ${file}`;
  if (fs.statSync(file).mtimeMs <= fs.statSync(agent).mtimeMs) return "the hand-off of the try is older than the agent file: try it again";
  const status = /^\W*(DONE_WITH_CONCERNS|DONE|APPROVED|CHANGES)\b/.exec(text.replace(/^\uFEFF/, ""))?.[1];
  if (!status) return "the try did not pass: the hand-off's first line is no status word (DONE, APPROVED or CHANGES)";
  return result === "stop" && status !== "CHANGES" ? `the try did not pass: it says ${status}, but the sample holds a planted fault it must find (CHANGES)` : null;
}

function place(root, cwd, name, flags) {
  const result = flags.result || "report";
  if (!["report", "stop"].includes(result)) return ["--result is report or stop"];
  const found = check(root, name);
  if (found.agent === null) return [`no agent file ${Own.fileOf(name)} (a skill needs no entry: Claude Code calls it by its description)`];
  if (found.faults.length) return found.faults;
  const tools = toolsOf(Own.headOf(found.agent));
  if (result === "stop" && tools.includes("Edit")) return ["tools: Edit is refused for an agent that stops the merge (it judges, it changes no file)"];
  if (result === "stop" && !tools.some((tool) => ["Bash", "PowerShell"].includes(tool))) return ["tools: an agent that stops the merge needs Bash or PowerShell, to record its verdict"];
  const tried = tryProblem(flags.tried && path.resolve(cwd, flags.tried), path.join(root, Own.fileOf(name)), result);
  if (tried) return [tried];
  const file = path.join(root, CONFIG_FILE), text = read(file);
  if (text === null) return [`no ${CONFIG_FILE} in ${root}`];
  // 24: the first format that knows an agent entry, so an older version says "newer", not "unknown"
  const raw = convert(JSON.parse(text.replace(/^\uFEFF/, "")), 24);
  const files = String(flags.files || "").split(",").map((one) => one.trim()).filter(Boolean);
  const entry = { kind: "agent", name, ...(files.length ? { files } : {}), result };
  const others = (raw.extensions || []).filter((one) => !(one.kind === "agent" && one.name === name));
  const version = Math.max(raw.version ?? 1, 24);
  const next = `${JSON.stringify({ ...raw, version, extensions: [...others, entry] }, null, 2)}\n`;
  parseConfig(next); // a config the schema refuses is never written
  fs.writeFileSync(`${file}.new`, next); // whole or not at all
  fs.renameSync(`${file}.new`, file);
  return [];
}

function main(args, cwd = process.cwd(), { out = console.log, err = console.error } = {}) {
  const [command, name, ...rest] = args;
  const flags = {};
  for (let at = 0; at < rest.length; at += 2) {
    const key = /^--(files|result|tried)$/.exec(rest[at])?.[1];
    if (!key || rest[at + 1] === undefined || command !== "place") { err(`trickster extend: unknown or empty flag ${rest[at]}\n${USAGE}`); return 1; }
    flags[key] = rest[at + 1];
  }
  if (!["check", "place"].includes(command) || !/^[a-z][a-z0-9-]*$/.test(name || "")) { err(`${USAGE}\n(a name is a lowercase word like command-tester)`); return 1; }
  try {
    const root = git(cwd, "rev-parse", "--show-toplevel");
    let problems;
    if (command === "place") problems = place(root, cwd, name, flags);
    else {
      const found = check(root, name);
      problems = found.found.length ? found.faults : [`no file ${Own.fileOf(name)} and no file ${skillFile(name)}`];
    }
    if (problems.length) { err(`trickster extend ${command}: ${name} refused:\n${problems.map((line) => `- ${line}`).join("\n")}`); return 1; }
    out(command === "check" ? `${name} is in trickster's form` : `${name} placed: commit ${Own.fileOf(name)} and ${CONFIG_FILE} in one PR; it counts once both are on the base`);
    return 0;
  } catch (error) { err(`trickster extend ${command}: ${error.message}`); return 1; }
}

module.exports = { main, check };
