// The owner's proof files and folder, for hook fact-guard (#749, #750): a subagent's shell call that names profile.json, switches.json,
// approvals.json or the trust folder (.git/trickster) is judged as a whole statement (split on ; && || & and newlines, quotes honoured):
// every pipe stage must start with a reader (a fixed list), no `$(`, backtick, `<(` or `>(` may appear, no redirect or tee may go into
// a name, and a reader may not carry a writing or running flag. A shell wrapper (cmd /c, powershell -Command, bash -c) is judged by
// the command it wraps. A name is a word that holds the file name after a path separator or at its start, or `.git/trickster`; a
// quoted sentence that only mentions a name is no name. An allow-list, so a new writer, an alias or a pattern word never decides.
// Known limits (the sloppy-agent limit, as for runs.jsonl): a name built at run time, a script file, a variable holding the path.
// Tests: test/journeys/local-gate-switch-guard.test.js.
const NAME = /(?<![\s\w.-])(?:profile|switches|approvals)\.json|\.git\/+trickster\b/i;
const names = (word) => NAME.test(word) || NAME.test(word.replace(/\/+/g, ""));
const READERS = new Set(["cat", "type", "get-content", "gc", "grep", "egrep", "fgrep", "rg", "jq", "ls", "dir", "get-childitem", "gci", "head", "tail",
  "select-string", "sls", "wc", "findstr", "test", "test-path", "echo", "printf", "sed"]);
const GIT_READS = new Set(["diff", "log", "show", "status", "commit", "add"]);
const SKIP = new Set(["sudo", "env", "time", "call"]);
const SHELLS = new Set(["cmd", "powershell", "pwsh", "bash", "sh"]);
const WRITING = /^(?:--(?:output|pre|ext-diff|textconv|no-index|exec-path|open-files-in-pager)(?:=.*)?|-OutFile)$/i;
const WHY = "the profile choice, the approvals, the switches and the trust folder are the owner's: a subagent never writes profile.json, approvals.json or switches.json (reading is allowed)";

/** Statements → { raw, stages: [{ words, redirects: [{ op, word }] }] }; quotes join into the word, a quoted | ; & > never splits */
function parse(text) {
  const out = [];
  let start = 0, word = "", has = false, op = null, stage = { words: [], redirects: [] }, stages = [stage];
  const endWord = () => {
    if (has) { if (op) stage.redirects.push({ op, word }); else stage.words.push(word); }
    if (has) { word = ""; has = false; op = null; }
  };
  const endStatement = (at, skip = 1) => { endWord(); op = null; out.push({ raw: text.slice(start, at), stages }); stage = { words: [], redirects: [] }; stages = [stage]; start = at + skip; };
  for (let at = 0; at < text.length; at++) {
    const ch = text[at];
    if (ch === "'" || ch === '"') {
      const close = text.indexOf(ch, at + 1);
      const end = close < 0 ? text.length : close;
      word += text.slice(at + 1, end); has = true; at = end;
    } else if (/[ \t]/.test(ch)) endWord();
    else if (ch === "\n" || ch === "\r" || ch === ";") endStatement(at);
    else if (ch === "&") endStatement(at, text[at + 1] === "&" ? 2 : 1), at += text[at + 1] === "&" ? 1 : 0;
    else if (ch === "|") {
      if (text[at + 1] === "|") { endStatement(at, 2); at++; } else { endWord(); stage = { words: [], redirects: [] }; stages.push(stage); }
    } else if (ch === ">" || ch === "<") {
      endWord();
      let found = ch;
      while (/[>|&]/.test(text[at + 1] || "") && ch === ">") found += text[++at];
      op = found;
    } else { word += ch; has = true; }
  }
  endStatement(text.length);
  return out.filter((one) => one.raw.trim());
}

/** The command of a stage: { word, args } or, for a shell wrapper, { inner } the text it runs */
function commandOf(words) {
  let at = 0;
  const base = (one) => String(one ?? "").replace(/^[({]+/, "").replace(/^.*\//, "").replace(/\.(?:exe|cmd|bat|com|ps1)$/i, "").toLowerCase();
  while (at < words.length && SKIP.has(base(words[at]))) at++;
  if (SHELLS.has(base(words[at]))) return { inner: words.slice(at + 1).filter((one) => !/^[-/]\w/.test(one)).join(" ") };
  return { word: base(words[at]), args: words.slice(at + 1) };
}

function stageOk({ word, args }) {
  if (!READERS.has(word) && word !== "git") return false;
  if (args.some((arg) => WRITING.test(arg))) return false;
  if (word === "sed") return !args.some((arg) => /^--in-place|^-\w*i/.test(arg));
  if (word === "git") {
    const rest = args[0] === "-C" ? args.slice(2) : args;
    return GIT_READS.has(String(rest[0]).toLowerCase()) && !args.includes("-o");
  }
  return true;
}

/** true when the text breaks the rule (it names a trust name and is not only readers); wrappers are judged by what they run */
function judge(text) {
  for (const { raw, stages } of parse(text)) {
    for (const stage of stages) { const run = commandOf(stage.words); if (run.inner && judge(run.inner)) return true; }
    const redirects = stages.flatMap((stage) => stage.redirects);
    if (![...stages.flatMap((stage) => stage.words), ...redirects.map((one) => one.word)].some(names)) continue;
    if (/\$\(|`|<\(|>\(/.test(raw) || redirects.some((one) => one.op.startsWith(">") && names(one.word))) return true;
    if (stages.some((stage) => { const run = commandOf(stage.words); return !run.inner && !stageOk(run); })) return true;
  }
  return false;
}

/** The refusal text for a call (raw text) or null */
function refusal(command) {
  const text = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ").replace(/\\/g, "/").replace(/\$\(\)|\$\{[^}]*\}/g, "");
  return judge(text) ? WHY : null;
}

module.exports = { refusal };
