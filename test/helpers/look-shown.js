// A story project with a fake gh for the `story look-shown` tests (test/story/story-look-shown.test.js).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("./story-mgmt");
const { ROOT } = require("./project");
const { appendFact } = require("../../scripts/story/facts");
const { openStore } = require("../../scripts/story/store");

const PR_HEAD = "d".repeat(40); // never the head of any checkout of the fixture: the ask must name the PR's

function project(t, labels = [], { pr = true, ui = { lookStep: true, uxReviewer: false }, work } = {}) {
  const gh = path.join(require("node:os").tmpdir(), `look-shown-gh-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(gh, JSON.stringify(pr ? [{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: PR_HEAD, baseRefName: "main" }] : []));
  t.after(() => fs.rmSync(gh, { force: true }));
  // uxReviewer off: these tests are about the ask; the check before it is test/story/try-out.test.js (#1228)
  const p = storyProject(t, { ...(ui ? { ui } : {}), ...(work ? { work } : {}) }, { TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh.js"), FAKE_GH_FILE: gh });
  p.ok("add", "Cart é"); p.ok("set", "1", "--branch", "feature/x");
  p.runIn = (cwd, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, pictures: labels.map((label) => ({ label, path: `${label.slice(0, 20)}.png`, by: "claude", at: new Date().toISOString() })) })) } }));
  p.asks = () => p.facts().filter((fact) => fact.kind === "look-asked");
  return p;
}

/** `trickster next` as the main conversation */
function next(p) {
  const done = spawnSync(process.execPath, [CLI, "next"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "", CLAUDE_CODE_SESSION_ID: "s1" } });
  assert.equal(done.status, 0, done.stderr);
  return done.stdout;
}

/** The merged fact as the merge tool or the watcher writes it, `minutes` ago */
function merged(p, { pr = 1, files = "work", minutes = 0 } = {}) {
  appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "merged", by: "watcher", data: { pr, sha: "e".repeat(40), files, branch: "feature/x" } }, Date.now() - minutes * 60000);
  assert.ok(!openStore(p.main).reconcile().error);
}

/** The look step changed in the project's config, in both checkouts */
function setUi(p, ui) {
  for (const root of [p.main, p.wt]) {
    const file = path.join(root, "trickster.config.json");
    const { ui: old, ...raw } = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify(ui ? { ...raw, ui } : raw));
  }
}

module.exports = { project, PR_HEAD, next, merged, setUi };
