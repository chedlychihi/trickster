// #1484: a merge and its tag survive one bad GitHub answer. A small fake gh fails the calls named in GH_BAD, each once;
// `pr merge` always fails, the PR then reads as merged at GH_HEAD.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { tagMerge } = require("../../scripts/ship/dev-release");
const { mergePr } = require("../../scripts/ship/merge");

const FAKE = `
const fs = require("node:fs"), path = require("node:path"), args = process.argv.slice(2), { GH_DIR, GH_BAD, GH_TAKEN } = process.env;
const kind = args[1] === "merge" ? "merge" : args[0] === "pr" ? "view" : args.includes("POST") ? "post" : "ref", at = (name) => path.join(GH_DIR, name), sha = "a".repeat(40);
fs.appendFileSync(at("calls"), kind + " ");
const bad = GH_BAD === kind && !fs.existsSync(at("bad"));
if (bad) fs.writeFileSync(at("bad"), "");
const fail = (text) => { process.stderr.write("gh: " + text); process.exitCode = 1; };
if (kind === "merge") fail("HTTP 409");
else if (kind === "post") {
  if (GH_TAKEN || fs.existsSync(at("tag"))) fail("Reference already exists (HTTP 422)");
  else { fs.writeFileSync(at("tag"), sha); if (bad) fail("HTTP 502"); }
} else if (bad) fail("HTTP 502");
else process.stdout.write(JSON.stringify(kind === "view" ? { mergeCommit: { oid: sha }, state: "MERGED", headRefOid: process.env.GH_HEAD } : [{ ref: "refs/tags/v1.0.1-dev.1", object: { sha: GH_TAKEN || sha } }]));
`;

/** `work` (tagMerge unless given) with the fake in gh's place → { calls, error } */
function tag(t, env, work = (dir) => tagMerge({ root: dir }, "o/r", 1, "1.0.1-dev.1")) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tag retry ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  fs.writeFileSync(path.join(dir, "gh.js"), FAKE);
  const set = { TRICKSTER_GH: path.join(dir, "gh.js"), GH_DIR: dir, ...env };
  const before = Object.fromEntries(Object.keys(set).map((key) => [key, process.env[key]]));
  let error = null;
  Object.assign(process.env, set);
  try { work(dir); } catch (caught) { error = caught; } finally {
    for (const [key, value] of Object.entries(before)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  return { error, calls: fs.readFileSync(path.join(dir, "calls"), "utf8").trim().split(" ") };
}

test("the merge commit is read again after an error", (t) => {
  assert.equal(tag(t, { GH_BAD: "view" }).error, null);
});

test("a tag GitHub made though it answered with an error counts as made", (t) => {
  assert.equal(tag(t, { GH_BAD: "post" }).error, null);
});

test("a PR somebody merged at another commit is not our merge", (t) => {
  const got = tag(t, { GH_HEAD: "c".repeat(40) }, (dir) => mergePr({ root: dir }, "o/r", { number: 1, body: "" }, "d".repeat(40)));
  assert.match(String(got.error?.message), /HTTP 409/);
});

test("a tag another merge took still stops, with no second try", (t) => {
  const got = tag(t, { GH_TAKEN: "b".repeat(40) });
  assert.match(got.error.message, /tag v1\.0\.1-dev\.1 was not created: .*already exists/);
  assert.equal(got.calls.filter((one) => one === "post").length, 1);
});
