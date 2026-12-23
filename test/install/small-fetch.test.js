// #1251: setup and update fetch only the version they save, never the history or the project's own drawings. Before, a
// new user downloaded 95 MB for 3 MB of files, and git stopped after 3 minutes on a slow connection.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PIN } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { tagCommit, fetchTag, differences } = require("../../scripts/install/source");

const TIME = { timeout: 120000 };
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};

/** A source whose tag v<PIN> has an older commit with a drawing and holds another drawing under docs/; { src, unneeded } */
function drawings(t) {
  const src = sourceRepo(t);
  const file = path.join(src.dir, "docs", "drawing.png");
  const commit = (text) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    src.git("add", "-A");
    src.git("commit", "-q", "-m", text);
    return String(src.git("rev-parse", "HEAD:docs/drawing.png")).trim();
  };
  const first = commit("an old drawing");
  const old = String(src.git("rev-parse", "HEAD")).trim(); // the older commit itself: a fetch with history asks for it
  const unneeded = [first, commit("today's drawing"), old];
  src.git("tag", "-f", "-a", `v${PIN}`, "-m", `v${PIN}`);
  return { src, unneeded };
}

test("a version is fetched without its history and without files no saved copy holds", TIME, (t) => {
  const { src, unneeded } = drawings(t);
  src.git("config", "uploadpack.allowFilter", "true"); // as GitHub does
  // both drawings are gone from the source: a fetch that asks for either of them fails
  for (const id of unneeded) fs.rmSync(path.join(src.dir, ".git", "objects", id.slice(0, 2), id.slice(2)), { force: true });
  const into = temp(t);
  fetchTag(src.dir, PIN, tagCommit(src.dir, PIN), into);
  assert.deepEqual(differences(src.dir, into), [], "every package file is there, byte for byte");
  assert.equal(fs.existsSync(path.join(into, "docs")), false);
});

test("a source that cannot leave files out still gives the whole version", TIME, (t) => {
  const { src } = drawings(t);
  src.git("config", "uploadpack.allowFilter", "false");
  const into = temp(t);
  fetchTag(src.dir, PIN, tagCommit(src.dir, PIN), into);
  assert.deepEqual(differences(src.dir, into), []);
});
