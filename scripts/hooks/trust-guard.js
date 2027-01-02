// The owner's proof files and folder, for hook fact-guard (#749, #750): fail closed. One loose test over the raw call text (any case, no
// lookbehind): when profile.json, switches.json, approvals.json, away.json or the trust folder is mentioned anywhere, the call is refused if it holds
// anything the guard cannot model (an escaped quote, `${`, `$(`, a backtick, `<(`, `>(`, a parenthesis, a brace, a here-doc). Otherwise
// each statement that mentions a name (split on ; && || & and newlines, quotes honoured) needs every pipe stage to start with a reader
// (a fixed list), no `>` redirect, and no writing or running flag. A shell wrapper (cmd /c, powershell -Command, bash -c) is judged by
// the command it wraps. An allow-list, so a new writer or a pattern word never decides (an alias does, see the limits).
// The model is a sloppy agent, not an attacker: the real proof is the Allow tap and the Edit deny rule, this is a net for natural mistakes.
// Known limits (accepted, as for runs.jsonl): shell aliases and PATH tricks (`alias cat=cp`, `Set-Alias`, `./grep.bat`), a name built at run
// time, a script file, a variable or `$var` path, a glob name (`switches.*`), an 8.3 short name, `-EncodedCommand`, `tail -f` and
// `Get-Content -Wait` as long-running readers. Tests: test/unit/local-gate-switch-guard.test.js.
const NAME = /(?:profile|switches|approvals|lanes-shown|away)\.json|trickster[\\/]+settings\.json|\.git[\\/]+trickster/i;
/** The text with quotes, backslashes, backticks and empty $() / ${…} dropped: `sw""itches.json` and `sw\itches.json` read as the name */
const plain = (text) => text.replace(/["'\\`]/g, "").replace(/\$\(\)|\$\{[^}]*\}/g, "");
const mentions = (text) => NAME.test(text) || NAME.test(plain(text));
const UNMODELLED = /\\["']|\$\{|\$\(|`|<\(|>\(|[({]|<</;
const READERS = new Set(["cat", "type", "get-content", "gc", "grep", "egrep", "fgrep", "rg", "jq", "ls", "dir", "get-childitem", "gci", "head", "tail",
  "select-string", "sls", "wc", "findstr", "test", "test-path", "echo", "printf"]);
const GIT_READS = new Set(["diff", "log", "show", "status", "commit"]);
const SKIP = new Set(["sudo", "env", "time", "call"]);
const SHELLS = new Set(["cmd", "powershell", "pwsh", "bash", "sh"]);
const WRITING = /^(?:--(?:output|pre|ext-diff|textconv|no-index|exec-path|open-files-in-pager)(?:=.*)?|-OutFile)$/i;
const WHY = (name) => `${name} is the owner's (profile, approvals, switches, away, trust folder): a subagent never writes it; ask the owner. A read passes as a plain call to cat, head, tail, rg or ls. To edit a file that only names it, use the Edit tool`;
const named = (call) => (NAME.exec(plain(call)) || NAME.exec(call) || ["a trust file"])[0];

/** Statements → { raw, stages: [{ words, redirects: [{ op, word }] }] }; quotes join into the word, a quoted | ; & > never splits */
function parse(text) {
  const out = [];
  let start = 0, broken = false, word = "", has = false, op = null, stage = { words: [], redirects: [] }, stages = [stage];
  const endWord = () => {
    if (has) { if (op) stage.redirects.push({ op, word }); else stage.words.push(word); }
    if (has) { word = ""; has = false; op = null; }
  };
  const endStatement = (at, skip = 1) => { endWord(); op = null; out.push({ raw: text.slice(start, at), stages }); stage = { words: [], redirects: [] }; stages = [stage]; start = at + skip; };
  for (let at = 0; at < text.length; at++) {
    const ch = text[at];
    if (ch === "'" || ch === '"') {
      const close = text.indexOf(ch, at + 1);
      if (close < 0) broken = true; // an unterminated quote: the guard and the shell may disagree on what follows
      const end = close < 0 ? text.length : close;
      word += text.slice(at + 1, end); has = true; at = end;
    } else if (ch === "#" && !has) broken = true; // a comment: the shell ignores the rest, the guard would read it
    else if (/[ \t]/.test(ch)) endWord();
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
  return Object.assign(out.filter((one) => one.raw.trim()), { broken });
}

/** The command of a stage: { word, args } or, for a shell wrapper, { inner } the text it runs */
function commandOf(words) {
  let at = 0;
  const base = (one) => String(one ?? "").replace(/\\/g, "/").replace(/^[({]+/, "").replace(/^.*\//, "").replace(/\.(?:exe|cmd|bat|com|ps1)$/i, "").toLowerCase();
  let viaRtk = false;
  // rtk runs the rest of its line (#921): stepped over as sudo is, with its options; behind it `test` runs a command, so it is no reader there
  while (at < words.length && (SKIP.has(base(words[at])) || base(words[at]) === "rtk")) {
    if (base(words[at++]) === "rtk") { viaRtk = true; while (/^-/.test(words[at] || "")) at++; }
  }
  if (SHELLS.has(base(words[at]))) return { inner: words.slice(at + 1).filter((one) => !/^[-/]\w/.test(one)).join(" ") };
  return { word: base(words[at]), args: words.slice(at + 1), viaRtk };
}

function stageOk({ word, args, viaRtk }) {
  if (!READERS.has(word) && word !== "git") return false;
  if (viaRtk && word === "test") return false;
  if (args.some((arg) => WRITING.test(arg))) return false;
  if (word === "git") {
    const rest = args[0] === "-C" ? args.slice(2) : args;
    return GIT_READS.has(String(rest[0]).toLowerCase()) && !args.includes("-o");
  }
  return true;
}

/** Chat hooks must stay readers across the whole call: a copied hook could otherwise run in another statement. */
function readersOnly(command) {
  const text = String(command || "");
  if (UNMODELLED.test(text) || text.includes(">")) return false;
  const statements = parse(text);
  return !statements.broken && statements.every(({ stages }) => stages.every((stage) => {
    const run = commandOf(stage.words);
    return !("inner" in run) && stageOk(run);
  }));
}

/** true when the text breaks the rule (a statement mentions a name and is not only readers); wrappers are judged by what they run */
function judge(text) {
  const statements = parse(text);
  if (statements.broken) return true;
  for (const { raw, stages } of statements) {
    for (const stage of stages) { const run = commandOf(stage.words); if (run.inner && judge(run.inner)) return true; }
    // a redirect into a name, or to a variable or glob target (it may be one), anywhere in a call that mentions a name
    if (stages.some((stage) => stage.redirects.some((one) => one.op.startsWith(">") && (mentions(one.word) || /[$%*?[]/.test(one.word))))) return true;
    if (!mentions(raw)) continue;
    if (stages.some((stage) => { const run = commandOf(stage.words); return !run.inner && !stageOk(run); })) return true;
  }
  return false;
}

/** The refusal text for a call (raw text) or null */
function refusal(command) {
  const call = String(command || "");
  if (!mentions(call)) return null;
  if (UNMODELLED.test(call)) return WHY(named(call));
  return judge(call.replace(/\\\r?\n/g, " ")) ? WHY(named(call)) : null;
}

module.exports = { refusal, parse, commandOf, readersOnly };
