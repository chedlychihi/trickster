// early: checks project neutrality
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, gitIn, projectTemplate } = require("../helpers/project");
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
  gitIn(dir, "init", "-q");
  fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(path.join(dir, "docs", "shot.png"), png);
  fs.writeFileSync(path.join(dir, "docs", "blob.dat"), Buffer.concat([Buffer.from("x\0y "), Buffer.from(word)]));
  fs.writeFileSync(path.join(dir, "docs", "note.md"), `a ${word} line\n`);
  assert.deepEqual(offenders(dir, ["docs"], FIRST_PROJECT_WORDS), [path.join("docs", "note.md")]);
});

// ---------- story #1401: the word checks read project files, as git lists them (docs/specs/word-checks-read-git.md)

const template = projectTemplate();
test.after(() => template.dispose());
const put = (root, file, text = `a ${["war", "craft"].join("")} line\n`) => {
  fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};

test("project files: a word in a tracked or new file is reported, one in a file git excludes is not, a deleted file is skipped", { timeout: 120000 }, (t) => {
  const { main, git } = template.copy(t);
  put(main, "docs/tracked.md");
  put(main, "docs/gone.md");
  git("add", "docs");
  fs.rmSync(path.join(main, "docs", "gone.md"));
  put(main, "docs/new.md");
  put(main, "docs/drawing.md");
  fs.appendFileSync(path.join(main, ".git", "info", "exclude"), "docs/drawing.md\n");

  const found = offenders(main, ["docs"], FIRST_PROJECT_WORDS).sort();

  assert.deepEqual(found, [path.join("docs", "new.md"), path.join("docs", "tracked.md")]);
});

test("nothing read: a folder git cannot list is an error, not a pass", { timeout: 120000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster no git é "));
  const ceiling = process.env.GIT_CEILING_DIRECTORIES;
  t.after(() => {
    if (ceiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES; else process.env.GIT_CEILING_DIRECTORIES = ceiling;
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  process.env.GIT_CEILING_DIRECTORIES = path.dirname(fs.realpathSync.native(dir)); // a repository above the temp folder must not answer
  put(dir, "docs/note.md", "plain\n");

  assert.throws(() => offenders(dir, ["docs"], FIRST_PROJECT_WORDS));
});

test("nothing read: a part that lists no file is an error", { timeout: 120000 }, (t) => {
  const { main } = template.copy(t);
  put(main, "docs/note.md", "plain\n");
  fs.mkdirSync(path.join(main, "empty"));

  assert.throws(() => offenders(main, ["docs", "empty"], FIRST_PROJECT_WORDS));
});
