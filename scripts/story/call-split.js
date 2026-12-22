// #1172 value 8: a shell command cut into its calls, at a separator outside quotes only. A line end after the shell's escape
// (bash `\`, PowerShell backtick) joins; redirects, comments and here-document bodies are dropped, quotes and escapes go.
// `quoted[i]` says char i of a call came from inside quotes: quoted text (a PowerShell here-string too) is never a call of its
// own. An unclosed quote is a plain char, so it hides no later call. Read by call-log.js. Not agent-verbs.js `parts()`: that
// guard returns words with no quote marks and keeps redirect targets.
const SEPARATORS = ";&|\n";
const HEREDOC = /<<(-)?[ \t]*\\?(["']?)([A-Za-z_]\w*)\2/y;
const HERE_STRING = /@(["'])[ \t]*\r?\n([\s\S]*?)\r?\n\1@/y;
const sticky = (regex, text, at) => { regex.lastIndex = at; return regex.exec(text); };

function splitCalls(command, tool) {
  const text = String(command || ""), shell = tool === "PowerShell", escape = shell ? "`" : "\\";
  /** a here-document opened at `at` (never `<<<`, never PowerShell), or null */
  const heredoc = (at) => (!shell && text[at - 1] !== "<" ? sticky(HEREDOC, text, at) : null);
  /** the index after the bodies that start at `from`, one per opened here-document; an unended one stays text */
  const bodies = (from, opened) => {
    for (const [, dash, , word] of opened.splice(0)) {
      for (let line = from; line < text.length;) {
        const stop = text.indexOf("\n", line), next = stop < 0 ? text.length : stop + 1;
        const one = text.slice(line, next).replace(/\r?\n$/, "");
        line = next;
        if ((dash ? one.replace(/^\t+/, "") : one) === word) { from = next; break; }
      }
    }
    return from;
  };
  const opened = [];
  const calls = [];
  let out = "", quoted = [];
  const put = (char, inside) => { if (!"\"'`\\".includes(char)) { out += char === "\n" ? " " : char; quoted.push(inside); } };
  const end = () => { if (out.trim()) calls.push({ text: out, quoted }); out = ""; quoted = []; };
  /** the index after the quoted text that opens at `at`, its chars passed to `keep`; -1: never closed */
  const quote = (at, keep) => {
    const inner = [];
    for (let next = at + 1; next < text.length; next++) {
      if (text[next] === escape && text[at] === '"' && (text[next + 1] === '"' || text[next + 1] === escape)) { next++; continue; }
      if (text[at] === '"') { // "$(cat <<EOF …)": a quote inside that body closes nothing
        const here = heredoc(next);
        if (here && text.slice(at, next).includes("$(")) inner.push(here);
        if (text[next] === "\n" && inner.length) { const after = bodies(next + 1, inner); if (after > next + 1) { next = after - 1; continue; } }
      }
      if (text[next] === text[at]) { for (let each = at + 1; each < next; each++) keep(text[each]); return next + 1; }
    }
    return -1;
  };
  for (let at = 0; at < text.length;) {
    const char = text[at];
    if (char === escape) {
      const joined = sticky(/\r?\n/y, text, at + 1);
      if (joined) { put(" ", false); at += 1 + joined[0].length; continue; }
      if (`"'${escape}${SEPARATORS}<>`.includes(text[at + 1])) { put(text[at + 1], true); at += 2; continue; }
    }
    if (char === "#" && (at === 0 || /[\s;&|()]/.test(text[at - 1]))) { while (at < text.length && text[at] !== "\n") at++; continue; }
    if (shell && text.startsWith("<#", at) && text.indexOf("#>", at + 2) > 0) { at = text.indexOf("#>", at + 2) + 2; continue; }
    const string = shell && char === "@" && sticky(HERE_STRING, text, at);
    if (string) { for (const one of string[2]) put(one, true); at += string[0].length; continue; }
    const here = char === "<" && heredoc(at);
    if (here) opened.push(here);
    if (char === '"' || char === "'") {
      const next = quote(at, (one) => put(one, true));
      if (next > 0) { at = next; continue; }
    }
    if (char === ">" || char === "<") { // a redirect: its file number, its operator and its target go
      const number = /(?:^|\s)([0-9*&])$/.exec(out);
      if (number) { out = out.slice(0, -1); quoted.pop(); }
      at += /^[<>]*(?:&[0-9-]?)?[ \t]*/.exec(text.slice(at))[0].length;
      while (at < text.length && !/\s/.test(text[at]) && !SEPARATORS.includes(text[at])) {
        const next = '"\''.includes(text[at]) ? quote(at, () => {}) : -1;
        at = next > 0 ? next : at + 1;
      }
      continue;
    }
    if (char === "&" && text[at + 1] === ">") { at++; continue; } // bash `&> file`
    if (SEPARATORS.includes(char)) { end(); at = char === "\n" ? bodies(at + 1, opened) : at + 1; continue; }
    put(char, false);
    at++;
  }
  end();
  return calls;
}

module.exports = { splitCalls };
