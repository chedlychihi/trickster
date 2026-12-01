// #399: the train reuses the lanes ship ran green when the merged tree's content for the lane matches (no ship record, no
// protected path: the trust folder's saved greens, as #375's per-lane reuse). Status.save(ctx, sha, lanes, { root }) also
// saves, per green lane, the fingerprint of the lane's command and its files' content in `root` (the lane cache's
// fingerprint(root, lane)); Status.greenLanes(ctx, sha, lanes, { root }) then returns only the lanes saved green for `sha`
// whose fingerprint in `root` (the merged tree) is the saved one; without `root` it is today's per-sha answer. Journeys:
// test/journeys/train-skips-green-lanes.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Status = require("../scripts/ship/status");

const A = { name: "A", command: "node a.js", files: ["A/**"] }, B = { name: "B", command: "node b.js", files: ["B/**"] };
const names = (lanes) => lanes.map((lane) => lane.name);
const git = (cwd, ...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();

/** a temp area with spaces and non-ASCII letters: `tree(files)` makes a committed checkout, `ctx` the clone's trust folder */
function area(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é lane skip "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const trust = path.join(dir, "trust");
  fs.mkdirSync(trust);
  let count = 0;
  const tree = (files) => {
    const root = path.join(dir, `tree ${++count}`);
    fs.mkdirSync(root);
    git(root, "init", "-q", "-b", "main");
    for (const [file, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); }
    git(root, "add", "-A");
    git(root, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", `commit ${count}`);
    return { root, sha: git(root, "rev-parse", "HEAD") };
  };
  return { dir, tree, ctx: { trust, config: { state: {} } } };
}
const FILES = { "A/x.txt": "one\n", "B/y.txt": "one\n", "README.md": "readme\n" };

test("reuses a lane ship saved green when the merged tree holds the same command and the same lane files (other files differ)", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES), merged = tree({ ...FILES, "B/y.txt": "base moved\n", "README.md": "other\n", "C/z.txt": "new\n" });
  Status.save(ctx, shipped.sha, [A, B], { root: shipped.root });
  assert.deepEqual(names(Status.greenLanes(ctx, shipped.sha, [A], { root: merged.root })), ["A"]);
});
test("reuses only the lanes whose files match: a lane file changed in the merged tree (head or base moved) runs", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES), merged = tree({ ...FILES, "A/base.txt": "main moved\n" });
  Status.save(ctx, shipped.sha, [A, B], { root: shipped.root });
  assert.deepEqual(names(Status.greenLanes(ctx, shipped.sha, [A, B], { root: merged.root })), ["B"]);
});
test("does not reuse a lane whose file content changed with the same file names", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES), merged = tree({ ...FILES, "A/x.txt": "two\n" });
  Status.save(ctx, shipped.sha, [A], { root: shipped.root });
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [A], { root: merged.root }), []);
});
test("does not reuse a lane whose command changed", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES);
  Status.save(ctx, shipped.sha, [A], { root: shipped.root });
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [{ ...A, command: "node a.js --x" }], { root: shipped.root }), []);
});
test("does not reuse a lane whose files globs changed", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES);
  Status.save(ctx, shipped.sha, [A], { root: shipped.root });
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [{ ...A, files: ["A/**", "B/**"] }], { root: shipped.root }), []);
});
test("does not reuse a lane that was not saved green: running (never saved), or red (the sha's saved greens dropped)", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES);
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [A], { root: shipped.root }), [], "nothing saved: a ship still running");
  Status.save(ctx, shipped.sha, [A], { root: shipped.root });
  Status.invalidate(ctx, shipped.sha);
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [A], { root: shipped.root }), [], "a red run invalidates the sha");
});
test("does not reuse a result that came from another tree: another sha with the same content has no saved green", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES), other = tree(FILES);
  Status.save(ctx, shipped.sha, [A], { root: shipped.root });
  assert.deepEqual(Status.greenLanes(ctx, other.sha, [A], { root: other.root }), []);
});
test("does not reuse a lane saved without its content fingerprint (an entry from before, or one written by hand)", (t) => {
  const { tree, ctx } = area(t);
  const shipped = tree(FILES);
  const { createHash } = require("node:crypto");
  const fp = createHash("sha256").update(JSON.stringify({ command: A.command, files: A.files })).digest("hex");
  const entry = { sha: shipped.sha, lanes: ["A"], fingerprints: { A: fp }, at: new Date().toISOString() };
  fs.writeFileSync(path.join(ctx.trust, "checks.json"), JSON.stringify({ ...entry, greens: { [shipped.sha]: entry } }));
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [A], { root: shipped.root }), []);
});
test("never uses a result written outside the trust folder (a state-folder check file, a checks.json beside the repository)", (t) => {
  const { tree, ctx, dir } = area(t);
  const shipped = tree(FILES);
  Status.save({ ...ctx, trust: path.join(dir, "elsewhere") }, shipped.sha, [A], { root: shipped.root }); // saved in another folder
  const entry = { kind: "ship", branch: "feature/x", sha: shipped.sha, lanes: [{ ...A, status: "green" }] };
  fs.mkdirSync(path.join(shipped.root, ".trickster", "checks"), { recursive: true });
  fs.writeFileSync(path.join(shipped.root, ".trickster", "checks", "forged.json"), JSON.stringify(entry));
  fs.writeFileSync(path.join(shipped.root, "checks.json"), JSON.stringify({ sha: shipped.sha, lanes: ["A"], greens: { [shipped.sha]: entry } }));
  assert.deepEqual(Status.greenLanes(ctx, shipped.sha, [A], { root: shipped.root }), []);
});
