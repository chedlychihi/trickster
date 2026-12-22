// Shared by test/story/board-check.test.js and test/unit/board-check-rules.test.js (#1151 part B). The spec fixes the
// commands, not their files, so these tests choose, here: `story triage pack --board` prints the pass file first, as
// `pack` does, and lists each story as `#<id> (<title>)`; an answer line is { id, exit } with
//   close { done: [{ file, line }] } | shrink { done: [{ file, line }], left: ["..."] } | duplicate { to } | keep.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { pile } = require("./triage-pass");
const { gitIn } = require("./project");

const LINE = "const total = round(sum);";

/** a triage project whose base (main) holds src/cart.js and src/badge.js */
function board(t, items, options = {}) {
  const p = pile(t, items, { files: [], ...options });
  for (const file of ["src/cart.js", "src/badge.js"]) {
    fs.mkdirSync(path.join(p.main, "src"), { recursive: true });
    fs.writeFileSync(path.join(p.main, file), `${LINE}\n`);
  }
  p.git("add", "src"); p.git("commit", "-qm", "base: code");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.boardPack = () => {
    const done = p.tri("pack", "--board");
    assert.equal(done.status, 0, done.stdout + done.stderr);
    const file = done.stdout.split(/\r?\n/)[0].trim();
    const text = fs.readFileSync(file, "utf8");
    return { out: done.stdout, ids: [...text.matchAll(/^#(\d+) \(/gm)].map((one) => Number(one[1])) };
  };
  return p;
}
const proof = (file = "src/cart.js", line = LINE) => [{ file, line }];

module.exports = { board, proof, LINE };
