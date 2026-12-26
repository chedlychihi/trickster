// Story #1396 parts A and D (docs/specs/tidy-once.md), the rules: which cleanup call asks or waits, when a removal
// record expires, and which branch overlap.js counts as merged. Journeys: test/ship/tidy-once.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { templateSet } = require("../helpers/project");
const { refused, silent, nightOn, awayOn } = require("../helpers/ask");
const { cardText } = require("../helpers/planner-specs");
const { cleanState } = require("../../scripts/lib/retention");
const { startCheck } = require("../../scripts/story/overlap");
const Cards = require("../../scripts/story/cards");

delete process.env.CLAUDE_PROJECT_DIR; // the gate reads the input's cwd
const tpls = templateSet();
test.after(() => { tpls.check(); tpls.dispose(); });

for (const [name, set] of [["a night run", (p) => nightOn(p.main)], ["Away", awayOn]]) {
  test(`cleanup --remove is held in ${name}; --list, --dry-run and a plain cleanup never ask`, { timeout: 120000 }, (t) => {
    const p = tpls.copy(t);
    set(p);
    for (const command of ["trickster cleanup", "trickster cleanup --list", "trickster cleanup --dry-run"]) silent(p.main, command);
    refused(p.main, "trickster cleanup --remove abc123", /Not run: put it in the morning report/);
  });
}

test("cleanup --remove is refused when it is not run alone", { timeout: 120000 }, (t) => {
  const p = tpls.copy(t);
  refused(p.main, "true && trickster cleanup --remove abc123", /Run it alone: trickster cleanup --remove abc123/);
});

test("a removal record expires after the retention days; a fresh one and the list stay", { timeout: 120000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tidy é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  const file = (name, days) => {
    const at = new Date(Date.now() - days * 24 * 3600e3), full = path.join(dir, name);
    fs.writeFileSync(full, "{}");
    fs.utimesSync(full, at, at);
  };
  file("cleanup-removed-old.json", 31);
  file("cleanup-removed-new.json", 1);
  file("cleanup-list.json", 31);
  cleanState(dir, { retentionDays: 30 });
  assert.deepEqual(fs.readdirSync(dir).sort(), ["cleanup-list.json", "cleanup-removed-new.json"]);
});

/** Story 1 (its card declares src/a.js) on feature/other, left merged, empty or unmerged → the start check of story 9 on the same file */
function overlapping(t, shape) {
  const p = tpls.copy(t);
  p.git("worktree", "remove", p.wt);
  p.git("switch", "-q", "-c", "feature/other");
  if (shape !== "empty") {
    fs.mkdirSync(path.join(p.main, "src"), { recursive: true });
    fs.writeFileSync(path.join(p.main, "src", "a.js"), "1\n");
    p.git("add", "-A"); p.git("commit", "-qm", "work");
  }
  p.git("switch", "-q", "main");
  if (shape === "merged") p.git("merge", "-q", "--no-ff", "-m", "merge other", "feature/other");
  p.git("commit", "-q", "--allow-empty", "-m", "main moves on");
  const items = [{ id: 1, title: "Other", kind: "chore", stage: "building", link: { branch: "feature/other" } }, { id: 9, title: "Mine", kind: "chore", stage: "building" }];
  const store = { root: p.main, dir: path.join(p.main, ".trickster"), config: { branches: { base: "main" }, planner: {} }, read: () => ({ items }) };
  Cards.saveCard(store.dir, 1, cardText("src/a.js"), { for: "either", now: Date.now() });
  return startCheck(store, 9, ["src/a.js"], { readOnly: true, prsUnread: true });
}

test("overlap: a branch git shows as merged is not in flight, without the PR list", { timeout: 120000 }, (t) => {
  assert.deepEqual(overlapping(t, "merged").refuse, []);
});

test("overlap: an unmerged branch and an empty one on the base's first-parent line stay in flight", { timeout: 120000 }, (t) => {
  for (const shape of ["unmerged", "empty"]) assert.match(overlapping(t, shape).refuse.join("\n"), /#1 declares src\/a\.js/, shape);
});
