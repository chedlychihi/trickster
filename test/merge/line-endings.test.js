// #1313: a green lane counts for the same commit in another checkout, whatever line endings git wrote to the disk;
// a difference git would commit, or one it calls changed, still runs the lane again.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const { gitIn, templateSet } = require("../helpers/project");
const Status = require("../../scripts/ship/status");
const T = { timeout: 240000 };
const tpls = templateSet(); // the sample project is built once for this file
test.after(() => tpls.dispose());
const LF = "one\ntwo\n", CRLF = "one\r\ntwo\r\n";
const say = (run) => `${run.stdout}${run.stderr}`;
const autocrlf = (p, value) => gitIn(p.wt, "config", "core.autocrlf", value);
// git itself writes the file again, with this clone's line endings
const checkout = (root, file) => { fs.rmSync(path.join(root, file)); gitIn(root, "-c", "core.autocrlf=true", "checkout", "-q", "HEAD", "--", file); return fs.readFileSync(path.join(root, file), "utf8"); };
const commit = (p, file, text) => { put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change"); return gitIn(p.wt, "rev-parse", "HEAD").trim(); };
const key = (p, root = p.wt) => Status.keysOf(p, p.config.lanes, root).A;

test("two checkouts of one commit, one LF and one CRLF, have the same lane keys", T, (t) => {
  const p = fixture(t, { template: tpls }); autocrlf(p, "true");
  const sha = commit(p, "A/input.txt", LF);
  p.git("reset", "-q", "--hard", sha);
  assert.equal(fs.readFileSync(path.join(p.wt, "A", "input.txt"), "utf8"), LF);
  assert.equal(checkout(p.main, "A/input.txt"), CRLF, "git wrote CRLF into the other checkout");
  assert.equal(key(p, p.main), key(p));
});

test("a green test file is not run again after a checkout wrote its other line endings", T, (t) => {
  const p = fixture(t, { template: tpls, lanes: [{ name: "A", command: "node --test test/a.test.js", files: ["test/**"], cache: true }], fallbackLane: "A" });
  autocrlf(p, "true"); seed(p);
  const text = 'require("node:test")("a", () => require("node:fs").appendFileSync(".trickster-count-A", "run\\n"));\n';
  commit(p, "test/a.test.js", text);
  const first = check(p); assert.equal(first.status, 0, say(first));
  assert.equal(checkout(p.wt, "test/a.test.js"), text.replace(/\n/g, "\r\n"));
  const second = check(p); assert.equal(second.status, 0, say(second));
  assert.equal(count(p, "A"), 1, say(second));
});

test("line endings git calls changed give another key", T, (t) => {
  const p = fixture(t, { template: tpls }); autocrlf(p, "false");
  commit(p, "A/input.txt", LF);
  const before = key(p);
  put(p.wt, "A/input.txt", CRLF);
  assert.notEqual(key(p), before, "not committed yet");
  commit(p, "A/input.txt", CRLF);
  assert.notEqual(key(p), before, "committed as CRLF");
});

test("a changed word in a CRLF file gives another key", T, (t) => {
  const p = fixture(t, { template: tpls }); autocrlf(p, "true");
  commit(p, "A/input.txt", LF);
  const before = key(p);
  put(p.wt, "A/input.txt", "one\r\n2\r\n");
  assert.notEqual(key(p), before);
});

test("a .gitattributes change gives every lane another key: a fresh checkout gets other bytes from the same blobs", T, (t) => {
  const p = fixture(t, { template: tpls }); autocrlf(p, "false");
  commit(p, "A/input.txt", LF);
  for (const file of [".gitattributes", "other/.gitattributes"]) {
    const before = key(p);
    commit(p, file, "*.txt text eol=crlf\n");
    assert.notEqual(key(p), before, file);
  }
});
