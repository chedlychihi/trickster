// #1172 value 8: a shell command cut into its calls, at a separator outside quotes only. A `\` or backtick line end joins,
// redirects are dropped, quotes and escapes go. `quoted[i]` says char i of a call came from inside quotes: quoted text is
// never a call of its own. An unclosed quote is a plain char, so it hides no later call. Read by call-log.js.
const SEPARATORS = ";&|\n";

function splitCalls(command) {
  const text = String(command || "").replace(/[\\`]\r?\n/g, " ");
  const calls = [];
  let out = "", quoted = [];
  const put = (char, inside) => { if (!"\"'`\\".includes(char)) { out += char === "\n" ? " " : char; quoted.push(inside); } };
  const end = () => { if (out.trim()) calls.push({ text: out, quoted }); out = ""; quoted = []; };
  /** the index after the quoted text that opens at `at`, its chars passed to `keep`; -1: never closed */
  const quote = (at, keep) => {
    for (let next = at + 1; next < text.length; next++) {
      if (text[next] === "\\" && text[at] === '"' && '"\\'.includes(text[next + 1])) { next++; continue; }
      if (text[next] === text[at]) { for (let each = at + 1; each < next; each++) keep(text[each]); return next + 1; }
    }
    return -1;
  };
  for (let at = 0; at < text.length;) {
    const char = text[at];
    if (char === "\\" && `"'${SEPARATORS}<>`.includes(text[at + 1])) { put(text[at + 1], true); at += 2; continue; }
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
    if (SEPARATORS.includes(char)) { end(); at++; continue; }
    put(char, false);
    at++;
  }
  end();
  return calls;
}

module.exports = { splitCalls };
