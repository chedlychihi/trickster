// #1200 (docs/specs/guards-judge-what-runs.md): what a shell line really runs, asked by both shell guards. Requires only
// git-flags-parse.js, so the nest, agent-verbs.js and own-folders.js can require it without a circle.
const { PREFIXES, POWERSHELL, RUNNERS, program, pastOptions, unwrapAt, tick } = require("./git-flags-parse");

const XARGS = new Set("-a -d -E -I -J -L -R -n -P -s --arg-file --delimiter --max-args --max-lines --max-procs --max-chars".split(" "));

/** Bash heredoc bodies after a line break at i, each appended to the command that declared it (an unquoted one is also
 *  handed to open(), #1200); the index of the line break ending the last delimiter line */
function heredocs(s, i, pending, open) {
  for (const { delimiter, quoted, command } of pending) {
    let text = "";
    while (i < s.length) {
      tick();
      const next = s.indexOf("\n", i + 1), stop = next < 0 ? s.length : next;
      const line = s.slice(i + 1, stop);
      i = stop;
      if (line.trim() === delimiter) break;
      text += `${line}\n`;
    }
    command.body += text;
    if (!quoted) open(text, command.start);
  }
  pending.length = 0;
  return i;
}

/** Split s from i into commands ({ text, body: the heredocs fed to it, pipe: it follows a |}) up to close (")" or "`")
 *  outside quotes and groups; out.levels gets each level's commands, out.bodies each substitution body
 *  ($(…), bash `…`, <(…), >(…), @(…)), scanned in turn; so is each substitution of an unquoted heredoc body and of a
 *  PowerShell expanding text (#1200). out.found: each body with the text before its command, level by level (prefix:
 *  that of the outer levels). Returns the index of close (or the end). */
function scan(s, i, close, ps, out, prefix = []) {
  const from = i;
  let here = 0; // where an expanding here-string's content starts
  const escape = ps ? "`" : "\\";
  const commands = [], pending = [], groups = [];
  let command = { text: "", body: "", pipe: false, start: i }, quote = null;
  const end = (pipe = false) => {
    if (command.text.trim() || command.body) commands.push(command);
    command = { text: "", body: "", pipe, start: i + 1 };
  };
  const before = (start) => [...prefix, s.slice(from, start)];
  const inner = (text, start, closer, outer) => {
    const stop = scan(text, start, closer, ps, out, outer);
    out.bodies.push(text.slice(start, stop));
    out.found.push({ text: text.slice(start, stop), before: outer.join("\n"), levels: outer });
    return stop;
  };
  // a text the shell expands: quotes are no quotes there, only $( and, in Bash, a backtick run; an escape keeps them text
  const open = (text, start) => {
    for (let j = 0; j < text.length; j += 1) {
      if (!(j & 255)) tick();
      if (text[j] === escape) j += 1;
      else if (text.startsWith("$(", j)) j = inner(text, j + 2, ")", before(start));
      else if (!ps && text[j] === "`") j = inner(text, j + 1, "`", before(start));
    }
  };
  const body = (start, closer) => {
    const stop = inner(s, start, closer, before(command.start));
    command.text += s.slice(i, stop + 1);
    return stop;
  };
  for (; i < s.length; i += 1) {
    if (!(i & 255)) tick();
    const c = s[i], two = s.slice(i, i + 2);
    if (quote === "'") { command.text += c; if (c === "'") quote = null; continue; }
    if (quote?.startsWith("@")) { // a PowerShell here-string, up to the line that starts with its quote and @
      const ending = c === "\n" && new RegExp(`^[ \\t]*${quote[1]}@`).exec(s.slice(i + 1, i + 40));
      command.text += c + (ending ? ending[0] : "");
      if (ending) {
        if (quote === "@\"") open(s.slice(here, i), command.start);
        i += ending[0].length; quote = null;
      }
      continue;
    }
    if (c === escape && i + 1 < s.length) { command.text += two; i += 1; continue; }
    if (two === "$(" || (!quote && /^[<>@]\($/.test(two))) { i = body(i + 2, ")"); continue; }
    if (c === close && !groups.length &&(!quote || close === "`")) break;
    if (!ps && c === "`") { i = body(i + 1, "`"); continue; }
    if (quote) { command.text += c; if (c === "\"") quote = null; continue; }
    if (c === "'" || c === "\"") { quote = c; command.text += c; continue; }
    if (c === "@" && /^@['"][ \t]*\r?\n/.test(s.slice(i, i + 40))) { quote = two; command.text += two; i += 1; here = i + 1; continue; }
    if (s.startsWith("<<<", i)) { command.text += "<<<"; i += 2; continue; }
    const heredoc = two === "<<" && /^<<-?[ \t]*(?:'([^']*)'|"([^"]*)"|([^\s;&|()<>]+))/.exec(s.slice(i, i + 200));
    if (heredoc) {
      const quoted = heredoc[3] === undefined || /[\\'"]/.test(heredoc[3]); // <<\EOF, <<E"O"F
      pending.push({ delimiter: heredoc[1] ?? heredoc[2] ?? heredoc[3], quoted, command });
      command.text += heredoc[0];
      i += heredoc[0].length - 1;
    } else if (c === "\n") { end(); i = heredocs(s, i, pending, open); command.start = i + 1; }
    else if (c === "(") { // a group at a word's start splits commands; a call's parenthesis (Create('…')) stays in the word
      const split = !command.text.trim() || /\s$/.test(command.text);
      groups.push(split);
      if (split) end(); else command.text += c;
    } else if (c === ")") { // a call's parenthesis stays; a group, an unmatched ) (a case branch) or a name() head ends it
      const split = groups.pop();
      if (split === false && !command.text.endsWith("(")) command.text += c;
      else end();
    }
    else if (c === "|") { if (s[i + 1] === "|") { end(); i += 1; } else { end(true); if (s[i + 1] === "&") i += 1; } }
    else if (c === "&" && !/[<>]/.test(s[i - 1] || "") && s[i + 1] !== ">") { if (s[i + 1] === "&") i += 1; end(); }
    else if (c === ";") end();
    else command.text += c;
  }
  if (quote === "@\"") open(s.slice(here), command.start); // never closed
  end();
  out.levels.push(commands);
  return i;
}

/** The end of the arithmetic that starts with the `((` at text[at] (its `))`), or 0: a `<<` in it is a shift, no heredoc */
function mathEnd(text, at) {
  for (let depth = 0, i = at; i < text.length; i += 1) {
    if (!(i & 255)) tick();
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")" && !(depth -= 1)) return text[i - 1] === ")" ? i : 0;
  }
  return 0;
}

/** PowerShell's `$name = command`: the index of the command, or at when words[at] starts none; a glued command is written
 *  back into words */
function pastAssignment(words, at) {
  const left = /^\$(?!env:\w+=.)[\w:]+([-+*/]?=)?/i.exec(words[at] || "");
  if (!left) return at;
  const rest = words[at].slice(left[0].length);
  if (left[1]) {
    if (!rest) return at + 1;
    words[at] = rest;
    return at;
  }
  const next = !rest && /^[-+*/]?=(.*)$/.exec(words[at + 1] || "");
  if (!next) return at;
  if (!next[1]) return at + 2;
  words[at + 1] = next[1];
  return at + 1;
}

/** The heredoc's end word as written at text[at]: its plain spelling and whether it was quoted in any way */
function endWord(text, at) {
  const found = /^<<(-?)[ \t]*((?:'[^'\n]*'|"[^"\n]*"|\\.|[^\s;&|()<>'"\\])+)/.exec(text.slice(at, at + 200));
  return found && { length: found[0].length, tabs: found[1], word: found[2].replace(/['"\\]/g, ""), quoted: /['"\\]/.test(found[2]) };
}

/** The line as the shell's own rules read it: comments gone, a heredoc's end word unmistakable, $'…' as '…' (spec value
 *  2). It is judged as well as the line, never instead, so a misreading here only adds a refusal.
 *  With redirect (redirects.js, #1371) all is copied as typed, but for what it rewrites outside quotes, comments and heredocs. */
function cleaned(line, powershell = false, redirect) {
  const text = String(line || ""), escape = powershell ? "`" : "\\";
  let unique = "TRICKSTER_END";
  while (text.includes(unique)) unique += "_";
  const stack = [{ close: null, depth: 0 }], pending = [];
  let out = "", at = 0, math = 0, kept = "", got;
  const take = (length) => { out += text.slice(at, at + length); at += length; };
  const upTo = (mark, from) => { const found = text.indexOf(mark, from); return found < 0 ? text.length : found + mark.length; };
  for (let step = 0; at < text.length; step += 1) {
    if (!(step & 255)) tick();
    const top = stack.at(-1), c = text[at], two = text.slice(at, at + 2), from = at;
    if (!powershell && two === "((" && at >= math) math = mathEnd(text, at);
    if (c === escape) take(2);
    else if (two === "$(") {
      if (!powershell && text[at + 2] === "(" && at >= math) math = mathEnd(text, at + 1);
      take(2);
      stack.push({ close: ")", depth: 0 });
    }
    else if (!powershell && c === "`") { take(1); if (top.close === "`") stack.pop(); else stack.push({ close: "`", depth: 0 }); }
    else if (top.close === '"') { take(1); if (c === '"') stack.pop(); }
    else if (c === '"') { take(1); stack.push({ close: '"', depth: 0 }); }
    else if (c === "'") take(upTo("'", at + 1) - at);
    else if (powershell && /^@['"]\r?\n/.test(text.slice(at, at + 4))) take(upTo(`\n${text[at + 1]}@`, at + 2) - at);
    else if (powershell && two === "<#") { at = upTo("#>", at + 2); out += " "; }
    else if (powershell && (c === "{" || c === "}")) { out += ";"; at += 1; } // a block's commands stand on their own
    else if (at < math && two === "<<") { out += "< <"; at += 2; } // so no reader takes the shift for a heredoc
    else if (c === "#" && (!at || /[\s;&|()]/.test(text[at - 1]))) {
      while (at < text.length && text[at] !== "\n" && !(top.close === "`" && text[at] === "`")) at += 1;
    } else if (!powershell && two === "$'") {
      let end = at + 2;
      while (end < text.length && text[end] !== "'") end += text[end] === "\\" ? 2 : 1;
      out += `'${text.slice(at + 2, end).replace(/\\[\s\S]/g, (pair) => (pair === "\\'" ? "" : pair))}'`;
      at = end + 1;
    } else if (!powershell && text.startsWith("<<<", at)) take(3);
    else if (!powershell && two === "<<" && endWord(text, at)) {
      const found = endWord(text, at);
      pending.push(found);
      out += `<<${found.tabs}${found.quoted ? `'${unique}'` : unique}`;
      at += found.length;
    } else if (c === "\n" && pending.length) {
      take(1);
      for (const { tabs, word } of pending.splice(0)) {
        while (at < text.length) {
          tick();
          const end = upTo("\n", at), body = text.slice(at, end), bare = body.replace(/\r?\n$/, "");
          at = end;
          if ((tabs ? bare.replace(/^\t+/, "") : bare) === word) { out += unique + body.slice(bare.length); break; }
          out += body;
        }
      }
    } else if (redirect && (got = redirect(kept, text, at))) { [kept] = got; at += got[1]; continue; }
    else {
      if (c === "(") top.depth += 1;
      else if (c === ")") { if (top.depth) top.depth -= 1; else if (top.close === ")") stack.pop(); }
      take(1);
    }
    if (redirect) kept += text.slice(from, at);
  }
  return redirect ? kept : out;
}

/** The readings [command, powershell] of a line, each cleaned one that differs added */
const withCleaned = (readings) => readings.concat(readings.map(([command, powershell]) => [cleaned(command, powershell), powershell])
  .filter(([command], at) => command !== readings[at][0]));

/** The words of the parts that `keeps` accepts in each body's before: a text that only grows from body to body is split
 *  once, not once per body */
function partsBefore(split, keeps) {
  const seen = [];
  return (levels, shell) => levels.flatMap((text, level) => {
    const one = seen[level] && text.startsWith(seen[level].text) ? seen[level] : { text: "", parts: [] };
    if (text.length > one.text.length) one.parts.push(...split(text.slice(one.text.length), shell).filter(keeps));
    one.text = text;
    seen[level] = one;
    return one.parts;
  });
}

/** [{ text, before, levels }] for each body that runs inside the line, nested ones too; before: levels joined */
function bodiesOf(line, powershell = false) {
  const out = { levels: [], bodies: [], found: [] };
  scan(String(line || ""), 0, null, powershell, out);
  return out.found;
}

/** The words from the program on: past wrappers, assignments, prefixes, runners, xargs and npx, until none is left
 *  (spec value 4) */
function behindWrapper(words) {
  let rest = words.slice(), at = 0;
  for (let last = -1; last !== at;) {
    tick();
    last = at;
    at = unwrapAt(rest, at);
    const written = rest[at], assigned = pastAssignment(rest, at);
    if (assigned !== at || rest[at] !== written) { at = assigned; last = -1; continue; }
    const word = rest[at] || "", name = program(word);
    if (/^(?:\$env:)?[A-Za-z_]\w*=/.test(word)) at += 1;
    else if (PREFIXES.has(name)) for (at += 1; rest[at]?.startsWith("-");) at += 1;
    else if (RUNNERS.has(name)) at = pastOptions(rest, at + 1, RUNNERS.get(name), POWERSHELL.has(name));
    else if (name === "xargs") at = pastOptions(rest, at + 1, XARGS);
    else if (/^npx(?:\.(?:cmd|ps1))?$/.test(name)) {
      for (at += 1; rest[at]?.startsWith("-"); at += 1) if (rest[at] === "-p" || rest[at] === "--package") at += 1;
      rest = rest.slice(at); // a copy: the @<version> of the program goes
      if (rest.length) rest[0] = rest[0].replace(/(?<=[^\\/])@[^\\/@]*$/, "");
      at = 0;
      last = -1;
    }
  }
  return rest.slice(at);
}

module.exports = { XARGS, scan, bodiesOf, cleaned, withCleaned, behindWrapper, pastAssignment, partsBefore };
