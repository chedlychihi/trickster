// #631 (owner note 19-12): a command run from any worktree of the clone honours the layer. The review command reads
// work.profiles.normal.codexReviews; the committed config leaves it off, `trickster set` turns the card role on. Only Codex is a fake script.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, saveCopy, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { settingsProject } = require("../helpers/session-settings");
const Facts = require("../../scripts/story/facts");

const CLI = path.join(ROOT, "bin/trickster.js");
const ANSWER = JSON.stringify({ verdict: "APPROVED", findings: [], lows: [], classes: [], "design-fix": null });
const REVIEWS = "work.profiles.normal.codexReviews";

function fixture(t) {
  const p = settingsProject(t, { branches: { base: "main" }, codex: { enabled: true, worktreeRoot: "../reviews" } });
  saveCopy(p.main, { change: (copy) => fs.appendFileSync(path.join(copy, "agents", "card-reviewer.md"), "\nPINNED card REVIEW\n") });
  put(p.wt, "src/value.js", "module.exports = 42;\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Build value");
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const store = require("../../scripts/story/store").openStore(p.main);
  store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Value", kind: "chore" }));
  require("../../scripts/story/cards").saveCard(store.dir, 1, "SAVED CARD FROM STATE");
  store.record({ story: 1, kind: "codex-started", by: "codex", data: { branch: "feature/x" } });
  store.record({ story: 1, kind: "built", by: "codex", data: { branch: "feature/x", commit: head } });
  const bin = path.join(p.dir, "fake bin");
  put(bin, "codex", `#!/usr/bin/env node
const fs = require('node:fs'); const args = process.argv.slice(2);
process.stdin.resume(); process.stdin.on('end', () => fs.writeFileSync(args[args.indexOf('-o') + 1], ${JSON.stringify(ANSWER)}));\n`);
  if (process.platform !== "win32") fs.chmodSync(path.join(bin, "codex"), 0o755);
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH || process.env.Path}`, TRICKSTER_AGENT: "", CLAUDECODE: "", TRICKSTER_AUTO_SHIP_EXEC: path.join(p.dir, "missing node") };
  return { ...p, store, review: (cwd) => spawnSync(process.execPath, [CLI, "codex", "review", "1", "--role", "card"], { cwd, env, encoding: "utf8", windowsHide: true, timeout: 90000 }),
    verdicts: () => Facts.readFacts(store.factsFile).facts.filter((one) => one.kind === "verdict") };
}

test("codex review honours codexReviews set in the layer, from any worktree of the clone", { timeout: 240000 }, (t) => {
  const p = fixture(t);
  const refused = p.review(p.wt);
  assert.notEqual(refused.status, 0);
  assert.match(`${refused.stdout}${refused.stderr}`, /role card is not allowed by work\.profiles\.normal\.codexReviews/, "off in the committed config");
  const set = p.set([REVIEWS, '["card"]'], {}, p.main);
  assert.equal(set.status, 0, `${set.stdout}${set.stderr}`);
  for (const cwd of [p.wt, p.main]) {
    const done = p.review(cwd);
    assert.equal(done.status, 0, `from ${cwd}: ${done.stdout}${done.stderr}`);
  }
  assert.equal(p.verdicts().length, 1, "one verdict recorded, the second run found it");
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8")).work, undefined, "the committed config is unchanged");
});
