// The owner's proof files and folder, for hook fact-guard (#749, #750): a subagent's shell call that names profile.json, switches.json,
// approvals.json or the trust folder (.git/trickster) is refused unless every command part naming one starts with a reader (a fixed
// list), and no redirect or tee goes into one. An allow-list, so a new writer, an alias or a pattern word never decides.
// Known limits (the sloppy-agent limit, as for runs.jsonl): a name built at run time, a script file, a variable holding the path.
// Tests: test/journeys/local-gate-switch-guard.test.js.
const TRUST = /(?:profile|switches|approvals)\.json|\.git\/+trickster\b/i;
const REDIRECT = new RegExp(`(?:>|\\btee(?:-object)?\\b)[^|;&\\r\\n]*(?:${TRUST.source})`, "i");
const READERS =new Set(["cat", "type", "get-content", "gc", "grep", "egrep", "fgrep", "rg", "jq", "ls", "dir", "get-childitem", "gci", "head", "tail",
  "select-string", "sls", "wc", "findstr", "test", "test-path", "echo", "printf"]);
const GIT_READS = new Set(["diff", "log", "show", "status", "commit", "add"]);
const PREFIX = new Set(["cmd", "powershell", "pwsh", "sudo", "env", "time", "call", "bash", "sh"]);

/** The first word (quotes kept off, path and extension cut, lower case) and the rest of a command part, from text with `\` already `/` */
function first(text) {
  const found = /^\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(text.replace(/^[\s({]+/, ""));
  if (!found) return { word: "", rest: "" };
  const word = (found[1] ?? found[2] ?? found[3]).replace(/^.*\//, "").replace(/\.(?:exe|cmd|bat|com|ps1)$/i, "").toLowerCase();
  return { word, rest: text.replace(/^[\s({]+/, "").slice(found[0].length) };
}

function reader(part) {
  let { word, rest } = first(part);
  while (PREFIX.has(word)) { // cmd /c, powershell -Command "...": the command is what follows the switches
    rest = rest.replace(/^(?:\s+[-/][\w-]+)+/, "").replace(/^\s*["']/, "");
    ({ word, rest } = first(rest));
  }
  if (word === "git") return GIT_READS.has(first(rest.replace(/^\s+-C\s+\S+/, "")).word);
  return READERS.has(word);
}

/** The refusal text for a call (raw text) or null */
function refusal(command) {
  const text = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ").replace(/\\/g, "/").replace(/`/g, "").replace(/\$\(\)|\$\{[^}]*\}/g, "");
  const plain = text.replace(/["']/g, "");
  if (!TRUST.test(plain)) return null;
  const why = "the profile choice, the approvals, the switches and the trust folder are the owner's: a subagent never writes profile.json, approvals.json or switches.json (reading is allowed)";
  if (REDIRECT.test(plain)) return why; // a redirect or tee into one (`>|` too: its target is also a part that is no reader)
  return text.split(/[;|&\r\n]+/).some((part) => TRUST.test(part.replace(/["']/g, "")) && !reader(part)) ? why : null;
}

module.exports = { refusal };
