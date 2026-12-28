// #887: `story set <id> --branch <b> --force "<reason>"` moves a link whose branch has no PR and no remote copy; a pushed
// branch, a PR, an unknown remote or a missing reason keeps "one story, one branch". The move is a forced fact that replays.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox } = require("../helpers/inbox-work");
const { story } = require("../helpers/simplify");
const { bareRemote } = require("../helpers/project");
const { typedSet } = require("../../scripts/story/typed-set");

const T = { timeout: 180000 };
const OLD = "feature/a-1-old";
const NEW = "feature/a-1-new";
const setup = (t, link, { remote = true } = {}) => {
  const p = inbox(t, [story(1, { kind: "chore", link })]);
  if (remote) bareRemote(p);
  return p;
};
const move = (p, force = "wrong branch") => typedSet(p.store(), 1, { branch: NEW }, { agent: false, force });

test("an unpushed branch with no PR moves with a reason, as a forced fact that replays", T, (t) => {
  const p = setup(t, { pr: null, branch: OLD });
  const result = move(p);
  assert.equal(result.error, undefined);
  assert.equal(p.item(1).link.branch, NEW);
  const fact = p.facts().trim().split("\n").map((row) => JSON.parse(row)).find((one) => one.kind === "forced");
  assert.deepEqual([fact.data.fields.branch, fact.data.fields.movedFrom, fact.data.reason], [NEW, OLD, "wrong branch"]);
  assert.equal(p.store().read().items[0].link.branch, NEW, "a reread (fact replay) keeps the move");
});

test("a pushed branch, a missing reason and an unknown remote keep the refusal", T, (t) => {
  const pushed = setup(t, { pr: null, branch: OLD });
  pushed.git("push", "-q", "origin", `main:refs/heads/${OLD}`);
  assert.equal(move(pushed).status, 409);
  assert.equal(move(setup(t, { pr: null, branch: OLD }), "  ").status, 409);
  assert.equal(move(setup(t, { pr: null, branch: OLD }, { remote: false })).status, 409, "no origin: fail closed");
  assert.equal(pushed.item(1).link.branch, OLD);
});

test("a linked PR keeps the refusal", T, (t) => {
  const p = setup(t, { pr: 405, branch: OLD });
  assert.equal(move(p).status, 409);
});

test("replay: a forced fact with movedFrom frees only a branch move, never a PR relink or a wrong movedFrom", T, (t) => {
  const forced = (p, fields) => p.store().record({ story: "1", kind: "forced", by: "claude", via: "forced", data: { fields, reason: "r" } });
  const linked = setup(t, { pr: 405, branch: OLD });
  forced(linked, { pr: 999, movedFrom: "x" });
  forced(linked, { branch: NEW, movedFrom: OLD });
  assert.deepEqual([linked.store().read().items[0].link.pr, linked.store().read().items[0].link.branch], [405, OLD], "a PR link never moves");
  const wrong = setup(t, { pr: null, branch: OLD });
  forced(wrong, { branch: NEW, movedFrom: "x" });
  assert.equal(wrong.store().read().items[0].link.branch, OLD, "movedFrom must be the linked branch");
});

// #1225: a branch that another open story has is refused to a second one (stories.js, so set, add and the dashboard), with its owner named.
const S = require("../../scripts/story/stories");
const now = new Date("2026-12-26T12:00:00Z");
const TAKEN = "feature/a-1-first";
/** story 1 on TAKEN, story 2 on its own branch, story 3 unlinked; `extra` patches story 1 */
function three(extra = {}) {
  let list = S.emptyList();
  for (const title of ["First", "Second", "Third"]) list = S.addStory(list, { title }, { now }).list;
  const links = { 1: TAKEN, 2: "feature/a-2-second" };
  return { ...list, items: list.items.map((one) => ({ ...one, link: links[one.id] ? { pr: null, branch: links[one.id] } : null, ...(one.id === 1 ? extra : {}) })) };
}
const give = (list, id, branch = TAKEN) => S.setStory(list, id, { branch }, { now, move: true });

test("another open story's branch is refused to a sibling and to an unlinked story, naming its owner", () => {
  for (const id of [2, 3]) {
    const done = give(three(), id);
    assert.equal(done.status, 409, `story ${id}`);
    assert.ok(done.error.includes('#1 "First"') && done.error.includes(`trickster story put ${id} into 1`), done.error);
    assert.ok(!done.error.includes("\n"), "one line");
  }
});

test("adding a new story on a taken branch names what works for a story that does not exist yet", () => {
  const done = S.addStory(three(), { title: "New", branch: TAKEN }, { now });
  assert.equal(done.status, 409);
  assert.ok(done.error.includes('#1 "First"') && done.error.includes("add it without --branch") && done.error.includes("trickster story step add 1 task"), done.error);
  assert.ok(!done.error.includes("story put 4 "), "story 4 was never made");
});

test("replay: an agent start naming another open story's branch keeps the agent and does not link", T, (t) => {
  const p = inbox(t, [story(1, { kind: "chore", link: { pr: null, branch: OLD } }), story(2, { kind: "chore" })]);
  p.store().record({ story: "2", kind: "agent-started", by: "claude", data: { role: "builder", branch: OLD } });
  const item = p.store().read().items[1];
  assert.equal(item.agent, "builder");
  assert.equal(item.link?.branch ?? null, null);
  assert.ok(item.log.some((entry) => entry.text.includes(`already has branch ${OLD}`) && entry.text.includes("#1 ")), JSON.stringify(item.log));
});

// Every kind whose replay links a branch; the others (built, codex-done, cloud-done, critiqued, spec-agreed, merged, ...) name none
const LINKING = { "agent-resumed": { role: "builder" }, "codex-started": {}, "tests-written": { commit: "abcdef0", failing: 1 }, pr: { pr: 7 }, shipped: { pr: 8 }, forced: { reason: "r" } };

test("replay: no fact kind links another open story's branch, and every linking kind still links a free one", T, (t) => {
  const kinds = Object.keys(LINKING);
  const others = kinds.flatMap((kind, at) => [story(2 + 2 * at, { kind: "chore" }), story(3 + 2 * at, { kind: "chore" })]);
  const p = inbox(t, [story(1, { kind: "chore", link: { pr: null, branch: OLD } }), ...others]);
  const record = (id, kind, branch) => {
    const data = kind === "forced" ? { ...LINKING[kind], fields: { branch } } : { ...LINKING[kind], branch, ...(LINKING[kind].pr ? { pr: LINKING[kind].pr * 100 + id } : {}) };
    assert.equal(p.store().record({ story: String(id), kind, by: "claude", data }).error, undefined, kind);
  };
  kinds.forEach((kind, at) => { record(2 + 2 * at, kind, OLD); record(3 + 2 * at, kind, `${NEW}-${at}`); });
  const items = p.store().read().items;
  const linked = (id) => items.find((one) => one.id === id).link?.branch ?? null;
  assert.deepEqual(kinds.map((kind, at) => [kind, linked(2 + 2 * at), linked(3 + 2 * at)]), kinds.map((kind, at) => [kind, null, `${NEW}-${at}`]));
});

test("a branch may be shared by parts of one main story, a put-into story, a finished one, itself and a shared docs branch", () => {
  const ok = (list, id, branch) => assert.equal(give(list, id, branch).error, undefined);
  const parts = three({ parent: 3 });
  parts.items[1] = { ...parts.items[1], parent: 3 };
  ok(parts, 2);
  ok(three({ parent: 2 }), 2); // the main story and its part
  ok(three({ resolution: { kind: "put into", to: 2 } }), 2);
  ok(three({ resolution: { kind: "done" } }), 3);
  ok(three(), 1);
  const docs = three({ link: { pr: null, branch: "docs/night-specs" } });
  ok(docs, 3, "docs/night-specs");
  assert.equal(give(three({ link: { pr: null, branch: "docs/a-1-first" } }), 3, "docs/a-1-first").status, 409, "a docs branch named for one story is its own");
});

test("a built line naming another open story's branch is refused when no brief named it", () => {
  const list = three();
  const ctx = { store: { factsFile: "no such file é", config: { branches: { base: "main" } }, read: () => list } };
  const said = require("../../scripts/story/fact-check").factProblem(ctx, 3, "builder", { kind: "built", data: { branch: TAKEN, commit: "abcdef0" } }, "");
  assert.match(said.ask || "", /#1 "First"/);
});
