// early: checks project neutrality
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { offenders } = require("../helpers/neutral");

// Split words keep the neutrality test from naming its own forbidden terms.
const FIRST_PROJECT_WORDS = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"],
  ["\\bb", "ot\\b"], ["\\bdev", ":up\\b"], ["\\bw", "ow\\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");

test("code, docs and README carry no first-project words", () => {
  assert.deepEqual(offenders(ROOT, ["bin", "scripts", "hooks", ".claude-plugin", "docs", "README.md", "package.json"], FIRST_PROJECT_WORDS), []);
});

test("no personal paths in code, docs or tests", () => {
  assert.deepEqual(offenders(ROOT, ["bin", "scripts", "hooks", "docs", "test", "README.md"], /[A-Za-z]:[\\/]+Users[\\/]+(?!x[\\/])\w|\/home\/\w|\bDesk[t]op\b/), []);
});

// Story #64 step 16: a binary file (by extension, or a NUL byte in its first 8000 bytes) is skipped; a text file is not.
test("the neutral scan skips binary files holding a project word in their bytes and still flags a text file", { timeout: 10000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster neutral é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const word = ["war", "craft"].join("");
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`IDAT${word}`)]);
  fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(path.join(dir, "docs", "shot.png"), png);
  fs.writeFileSync(path.join(dir, "docs", "blob.dat"), Buffer.concat([Buffer.from("x\0y "), Buffer.from(word)]));
  fs.writeFileSync(path.join(dir, "docs", "note.md"), `a ${word} line\n`);
  assert.deepEqual(offenders(dir, ["docs"], FIRST_PROJECT_WORDS), [path.join("docs", "note.md")]);
});
