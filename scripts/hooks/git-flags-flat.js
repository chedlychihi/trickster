// Hook git-flags, the substitution backstop (docs/specs/git-flags-nested.md Decision 3): a line holding $( or a backtick is
// read once more as ONE flat scope, with no quote, bracket, case or comment tracking, so no grammar inside a substitution
// can hide a runner call: a runner call anywhere plus a trigger word anywhere refuses. Fails closed, with known false
// refusals (the spec's Known limits).
const { tick } = require("./git-flags-parse");

/** The line without heredoc bodies, each stripped only when its opener line has no # and no (( before the <<, and only up
 *  to the first line that starts with its delimiter (no such line: the body stays in the scope) */
function stripHeredocs(text) {
  const lines = text.split("\n"), kept = [];
  for (let i = 0; i < lines.length; i += 1) {
    tick();
    kept.push(lines[i]);
    const opener = /<<(-?)[ \t]*(?:'([^']*)'|"([^"]*)"|([^\s;&|()<>'"]+))/.exec(lines[i]);
    if (!opener || /#|\(\(/.test(lines[i].slice(0, opener.index))) continue;
    const delimiter = opener[2] ?? opener[3] ?? opener[4];
    const end = lines.findIndex((line, k) => k > i && (opener[1] ? line.trimStart() : line).startsWith(delimiter));
    if (end > 0) { kept.push(lines[end]); i = end; }
  }
  return kept.join("\n");
}

/** The first runner of the line: a name of the runner set (a dot only with a word after it), an interpreter only with
 *  its code option among the options after it; null when none */
function runnerIn(text, isRunner, interpreters) {
  for (const source of [text, text.replace(/['"`\\^]/g, "")]) {
    for (const match of source.matchAll(/[A-Za-z0-9._\-/\\]+/g)) {
      tick();
      const name = match[0].split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
      const rest = source.slice(match.index + match[0].length);
      if (name === "." ? /^[ \t]+[\w/~$"'-]/.test(rest) : interpreters.has(name)
        ? /(?:^|\s)-[A-Za-z]*[ecp](?![A-Za-z])|--(?:eval|print)/.test(/^(?:[ \t]+-\S*)*/.exec(rest)[0]) : isRunner(name)) return name;
    }
  }
  return null;
}

/** The refusal of the flat reading (a judge() result) or null */
function flat(text, isRunner, interpreters, judge) {
  const line = stripHeredocs(text);
  if (!line.includes("$(") && !line.includes("`")) return null;
  const runner = runnerIn(line, isRunner, interpreters);
  return runner ? judge(line, runner) : null;
}

module.exports = { flat };
