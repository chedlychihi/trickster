// #1109: no fact and no command links a story to a protected branch (base, live, the config's list; without branches: main).
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox } = require("../helpers/inbox-work");
const { story } = require("../helpers/simplify");
const S = require("../../scripts/story/stories");

const T = { timeout: 180000 };
const now = new Date("2026-12-26T12:00:00Z");
const config = { branches: { base: "dev", live: "main", protected: ["stable"] } };
const GUARDED = ["dev", "main", "stable", "refs/heads/Main"];
const listed = () => S.addStory(S.emptyList(), { title: "First" }, { now }).list;

test("a typed protected branch is refused by set and add, with the reason and the way on", T, () => {
  for (const branch of GUARDED) {
    for (const done of [S.setStory(listed(), 1, { branch }, { now, config }), S.addStory(listed(), { title: "New", branch }, { now, config })]) {
      assert.equal(done.status, 409, branch);
      assert.match(done.error, /is a protected branch.*--branch/, branch);
      assert.ok(!done.error.includes("\n"), "one line");
    }
  }
  assert.equal(S.setStory(listed(), 1, { branch: "feature/a-1-first" }, { now, config }).status, 200);
});

test("without a branches config main is the protected branch", T, () => {
  assert.equal(S.setStory(listed(), 1, { branch: "main" }, { now }).status, 409);
  assert.equal(S.setStory(listed(), 1, { branch: "dev" }, { now }).status, 200);
});

test("replay: a fact naming a protected branch keeps the rest of the fact and links nothing", T, (t) => {
  const kinds = [["agent-started", { role: "builder" }], ["codex-started", {}], ["tests-written", { commit: "abcdef0", failing: 1 }], ["pr", { pr: 7 }], ["forced", { reason: "r" }]];
  const p = inbox(t, kinds.map((kind, at) => story(at + 1, { kind: "chore" })), { config });
  kinds.forEach(([kind, data], at) => {
    const branch = GUARDED[at % 3];
    const written = p.store().record({ story: String(at + 1), kind, by: "claude", data: kind === "forced" ? { ...data, fields: { branch } } : { ...data, branch } });
    assert.equal(written.error, undefined, kind);
  });
  const items = p.store().read().items;
  assert.deepEqual(items.map((one) => one.link?.branch ?? null), kinds.map(() => null));
  assert.equal(items[0].agent, "builder");
  assert.equal(items[3].link.pr, 7);
  assert.ok(items[0].log.some((entry) => entry.text.includes("is a protected branch")), JSON.stringify(items[0].log));
});
