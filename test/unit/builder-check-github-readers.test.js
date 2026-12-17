// #956 review: an unfinished draft cannot satisfy the orchestrator; local cleanup needs no GitHub.
const test = require("node:test");
const assert = require("node:assert/strict");
const { project, minimalConfig } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");
const GH = require("../../scripts/lib/gh");

test("the orchestrator reads isDraft from GitHub", (t) => {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  const store = openStore(p.main);
  const draft = { number: 12, state: "OPEN", headRefName: "feature/x", baseRefName: "main", isDraft: true };
  t.mock.method(GH, "ghJson", (args) => {
    if (args[0] !== "pr") return [];
    const fields = args[args.indexOf("--json") + 1].split(",");
    return [Object.fromEntries(Object.entries(draft).filter(([key]) => fields.includes(key)))];
  });
  const file = require.resolve("../../scripts/story/orchestrate");
  delete require.cache[file];
  t.after(() => { delete require.cache[file]; });
  const O = require(file);
  const data = O.gather(store, { cwd: p.main });
  assert.equal(data.prs[0].isDraft, true, "request GitHub's draft flag");
});

test("a built draft still holds Batch done until ship", () => {
  const O = require("../../scripts/story/orchestrate");
  const draft = { number: 12, state: "OPEN", headRefName: "feature/x", isDraft: true };
  const story = { id: 1, title: "work", stage: "building", updatedAt: new Date().toISOString(), link: { branch: "feature/x" } };
  const input = { stories: [story], branches: [{ name: "feature/x", ahead: 1 }], prs: [draft], built: new Set([1]) };
  for (const link of [story.link, { ...story.link, pr: 12 }]) {
    const found = O.leftOut({ ...input, stories: [{ ...story, link }] });
    assert.equal(found[0]?.kind, "ready-to-ship");
    assert.match(found[0].text, /draft PR #12/);
    assert.match(O.batchDoneRefusal(found), /#1.*not shipped/);
  }
  assert.deepEqual(O.leftOut({ ...input, prs: [{ ...draft, isDraft: false }] }), []);
});

for (const origin of [null, "https://gitlab.example/acme/shop.git"]) {
  test(`cleanup with ${origin || "a local origin"} makes no GitHub call or draft notice`, (t) => {
    const p = project(t);
    p.git("remote", "add", "origin", origin || p.dir);
    const read = t.mock.method(GH, "ghJson", () => { throw new Error("GitHub must not be queried"); });
    const ctx = require("../../scripts/ship/context").context(p.main);
    const lines = require("../../scripts/story/cleanup").sweep(ctx, { dry: true });
    assert.equal(read.mock.callCount(), 0);
    assert.doesNotMatch(lines.join("\n"), /draft PRs|origin is not a GitHub/);
  });
}

test("cleanup still reads drafts when origin is GitHub", (t) => {
  const p = project(t);
  p.git("remote", "add", "origin", "https://github.com/acme/shop.git");
  const read = t.mock.method(GH, "ghJson", () => []);
  const ctx = require("../../scripts/ship/context").context(p.main);
  const lines = require("../../scripts/story/cleanup").sweep(ctx, { dry: true });
  assert.equal(read.mock.callCount(), 1);
  assert.match(lines.join("\n"), /draft PRs: 0 removed, 0 kept/);
});
