#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): `gh pr create`, and a `gh pr edit` that sets the description, is refused (exit 2,
// the reason on stderr goes back to the agent) when the body breaks the project's PR template (`prGate.prTemplate`):
// a `## ` heading of the template missing, or a line of the template's own text left as is. Also a title or body
// Git Bash turned into a path ("/x" → "C:/Program Files/Git/x"). The text checked: the file of --body-file / -F, else
// the whole command. A project without a template: only the Git Bash check. The refusal ends with a body skeleton. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");

const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
// The bullet goes, a checklist box stays: "[ ] x" left unticked is the template's text, "[x] x" is the author's answer
const strip = (line) => line.trim().replace(/^[-*]\s+/, "");

const HEADING = /^#{2,3}\s+\S/;
/** The template's own text lines (not headings, comments or blanks), stripped */
const ownText = (template) => new Set(lf(template).split("\n").filter((line) => line.trim() && !/^#/.test(line.trim()) && !/^<!--/.test(line.trim())).map(strip).filter(Boolean));

/** The body with the template's own lines dropped; a section the drop leaves empty reads "None." (ship's self-heal, #228) */
function healBody(body, template) {
  if (template === null) return body;
  const own = ownText(template), out = [];
  let heading = -1, dropped = false;
  const close = () => { if (dropped && heading >= 0 && out.slice(heading + 1).every((line) => !line.trim())) out.splice(heading + 1, Infinity, "None.", ""); };
  for (const line of lf(body).split("\n")) {
    if (HEADING.test(line)) { close(); heading = out.length; dropped = false; }
    if (own.has(strip(line))) dropped = true;
    else out.push(line);
  }
  close();
  return out.join("\n");
}

/** { ok, errors } of a PR body against the template's text (null: no template, nothing to check) */
function checkBody(body, template) {
  if (template === null) return { ok: true, errors: [] };
  const lines = lf(template).split("\n");
  const headings = lines.filter((line) => HEADING.test(line)).map((line) => line.replace(/^#+\s+/, "").trim());
  const own = ownText(template);
  const bodyLines = lf(body).split("\n");
  const found = new Set(bodyLines.filter((line) => /^#{2,3}\s+\S/.test(line)).map((line) => line.replace(/^#+\s+/, "").trim().toLowerCase()));
  const errors = headings.filter((heading) => !found.has(heading.toLowerCase())).map((heading) => `missing "## ${heading}" (the PR template's heading)`);
  for (const line of bodyLines) if (own.has(strip(line))) errors.push(`template text left as is: "${strip(line).slice(0, 60)}": write your own`);
  return { ok: !errors.length, errors };
}

function flag(command, names) {
  const match = command.match(new RegExp(`(?:^|\\s)(?:${names})(?:\\s+|=)(?:"((?:[^"\\\\]|\\\\.)*)"|'([^']*)'|(\\S+))`));
  return match ? match[1] ?? match[2] ?? match[3] : null;
}

/** Git Bash (MSYS) turns an argument starting with "/" into a Windows path: only the title and the body are checked */
function mangledText(command, tool) {
  const values = [...command.matchAll(/(?:^|\s)(?:--title|-t|--body|-b)(?:\s+|=)(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+))/g)].map((match) => match[1] ?? match[2] ?? match[3]);
  if (values.some((value) => /Program Files[\\/]Git/i.test(value))) return 'it contains "Program Files/Git": Git Bash already turned a "/…" word into a path; write the text again';
  if (tool !== "Bash" || /\bMSYS_NO_PATHCONV=1\b/.test(command)) return null;
  return values.some((value) => /^\/(?!\/)/.test(value)) ? 'a title or description starting with "/" becomes "C:/Program Files/Git/…" in Git Bash: put MSYS_NO_PATHCONV=1 before gh' : null;
}

const MAX_BODY = 1024 * 1024;
/** The text of a --body-file: a regular file of at most 1 MB, else null. A \\ or // path (UNC, device: a pipe never ends, SMB sends the NTLM hash) is never opened */
function readBody(cwd, file) {
  if (/^[\\/]{2}/.test(file)) return null;
  try {
    const full = path.resolve(cwd, file);
    const stat = fs.lstatSync(full); // a link is never followed
    return stat.isFile() && stat.size <= MAX_BODY ? fs.readFileSync(full, "utf8") : null;
  } catch { return null; }
}

/** The gate shell-gates runs: { code, message } for a parsed input */
function gate(input) {
  const command = String(input?.tool_input?.command || "");
  // Only gh run as a command (at the start, after ; && || | ( or a new line, VAR=value in front), not a grep or echo's text
  const gh = command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""').match(/(?:^|[;&|(\n]|\b(?:then|do)\s)\s*(?:[A-Za-z_]\w*=\S*\s+)*(?:\S*[\\/])?gh(?:\.exe)?\s+pr\s+(create|edit)\b[^;&|\n]*/);
  if (!gh) return { code: 0 };
  if (/\s(?:--repo|-R)(?:\s|=)/.test(gh[0])) return { code: 0 }; // another repository's PR carries none of this project's rules
  const mangled = mangledText(command, input?.tool_name);
  if (mangled) return { code: 2, message: `Blocked: ${mangled}.\n` };
  if (gh[1] === "edit" && !/(?:--body|--body-file|-b|-F)(?:\s|=)/.test(command)) return { code: 0 };
  const cwd = input?.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let config;
  // a bad config (doctor names it) must not switch the template check off: the default template path stands in (#410, fail closed)
  try { config = require("../lib/config").loadConfig(cwd); } catch { config = { prGate: { prTemplate: ".github/pull_request_template.md" } }; }
  if (!config) return { code: 0 };
  let template = null;
  try { template = fs.readFileSync(path.join(cwd, config.prGate.prTemplate), "utf8"); } catch { /* no template: nothing to check */ }
  let body = command;
  const file = flag(command, "--body-file|-F");
  if (file && file !== "-") {
    body = readBody(cwd, file);
    if (body === null) return { code: 0 }; // unreadable, not a regular file, too big or a UNC path: no false refusal
  }
  const result = checkBody(body, template);
  if (result.ok) return { code: 0 };
  return { code: 2, message: [`Blocked: this PR description doesn't follow the project's PR template (${config.prGate.prTemplate}; skill pr-format):`, ...result.errors.map((error) => `- ${error}`)].join("\n") + `\nStart from this body:\n${lf(template).split("\n").filter((line) => HEADING.test(line)).map((line) => `## ${line.replace(/^#+\s+/, "").trim().replace(/[^\x20-\x7e]/g, "?").slice(0, 80)}\n<write here>`).join("\n\n")}\n` };
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  const result = gate(input);
  if (result.message) process.stderr.write(result.message);
  return result.code;
}

if (require.main === module) process.exitCode = main();
module.exports = { checkBody, healBody, mangledText, readBody, gate };
