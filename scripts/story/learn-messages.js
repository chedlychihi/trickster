// The message count of story learn (docs/specs/short-messages.md value 8, #339): how long the main conversation's
// replies are, as counts only: after an agent's report and to the user. Never prints, saves or files a message's text;
// works with learn.enabled off. Tests: test/journeys/short-messages-count.test.js.
const { locate, replies } = require("../lib/transcript");

const OVER = 120;
const KINDS = [["report", "after an agent's report"], ["user", "to the user"]];

/** The line of one kind: how many, the middle one (the lower of two), how many over 120 words, all words */
function lineOf(label, sizes) {
  const sorted = [...sizes].sort((a, b) => a - b);
  const middle = sorted[Math.ceil(sorted.length / 2) - 1] ?? 0;
  return `${label}: ${sizes.length} replies, middle ${middle} words, ${sizes.filter((size) => size > OVER).length} over ${OVER}, ${sizes.reduce((sum, size) => sum + size, 0)} words in all`;
}

function run(rest, { store, env, out, cwd }) {
  const at = rest.indexOf("--messages");
  const flag = rest[at + 1] && !rest[at + 1].startsWith("--") ? rest[at + 1] : undefined;
  const file = locate({ flag, cwd, state: store.dir, since: 0, env });
  if (!file) { out("no session record found"); return 0; }
  const all = replies(file);
  for (const [kind, label] of KINDS) out(lineOf(label, all.filter((reply) => reply.kind === kind).map((reply) => reply.words)));
  return 0;
}

module.exports = { run, lineOf };
