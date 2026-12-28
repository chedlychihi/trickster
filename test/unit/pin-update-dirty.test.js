// #880 (docs/features/install-and-update.md): the post-merge update skips a dirty main checkout, names the dirty files and
// the command to rerun, and saves a cause record. afterMerge is called directly on a temp git repo (no claude, no gh).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { afterMerge } = require("../../scripts/install/latest");

const NAMES = ["tracked é file.txt", "other.txt"];
const VERSION = "9.9.9-dev.1";
const git = (cwd, ...args) => {
  const ran = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd, encoding: "utf8", windowsHide: true });
  assert.equal(ran.status, 0, ran.stderr);
};

/** a temp repo on main (folder name with a space and non-ASCII), two tracked files, both changed after the commit */
function dirtyMain(t) {
  const main = fs.mkdtempSync(path.join(os.tmpdir(), "pin dirty ñ "));
  t.after(() => { try { fs.rmSync(main, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* best effort */ } });
  git(main, "init", "-q", "-b", "main");
  for (const name of NAMES) fs.writeFileSync(path.join(main, name), "one\n");
  git(main, "add", "-A");
  git(main, "commit", "-qm", "first");
  for (const name of NAMES) fs.appendFileSync(path.join(main, name), "two\n");
  return main;
}
const causeDir = (main) => path.join(main, ".git", "trickster", "causes");
const causes = (main) => { try { return fs.readdirSync(causeDir(main)).filter((name) => name.endsWith(".json")); } catch { return []; } };

test("a dirty main checkout: the skip output names each dirty file and the rerun command", (t) => {
  const main = dirtyMain(t), lines = [];
  const code = afterMerge(main, { version: VERSION, base: "main", out: (line) => lines.push(line) });
  const text = lines.join("\n");
  assert.equal(code, 0);
  for (const name of NAMES) assert.ok(text.includes(name), `names ${name}:\n${text}`);
  assert.ok(text.includes("trickster update --latest"), `names the rerun command:\n${text}`);
});

test("a dirty main checkout: a cause record's reason names the dirty files", (t) => {
  const main = dirtyMain(t);
  afterMerge(main, { version: VERSION, base: "main", out: () => {} });
  const found = causes(main);
  assert.equal(found.length, 1, "one cause record");
  const record = JSON.parse(fs.readFileSync(path.join(causeDir(main), found[0]), "utf8"));
  for (const name of NAMES) assert.ok(record.reason.includes(name), `reason names ${name}: ${record.reason}`);
});

test("a clean main checkout writes no cause record", (t) => {
  const main = dirtyMain(t);
  git(main, "checkout", "-q", "--", ".");
  afterMerge(main, { version: VERSION, base: "main", out: () => {} });
  assert.deepEqual(causes(main), []);
});
