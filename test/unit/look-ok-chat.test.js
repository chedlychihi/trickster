// Journey Look OK in chat (#962, docs/specs/look-ok-in-chat.md, Test plan): the real hook reads the owner's typed reply
// from a UserPromptSubmit payload and records the `look-ok` fact; `story look-shown` is the one writer of "the pictures
// were shown"; merge reads the same fact. Real payloads against a throwaway project (spaces and non-ASCII letters in its
// path), nothing run by an agent. Choices the spec leaves open: the command reads the labels from the story's stored
// pictures (an empty list when it has none) and the head from the checkout it runs in; the recorded line is found by its
// words "Look OK recorded for #<id>" (value 10).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { lookProject } = require("../helpers/look-ok-chat");
const { read } = require("../helpers/ship");
const { hasFact } = require("../../scripts/ship/merge");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");

const merged = (p) => read(p.file)[0].state === "MERGED";

test("the owner types Look OK after the pictures: the hook records the fact, merge no longer asks", { timeout: 60000 }, (t) => {
  const p = lookProject(t);
  p.pictures(["before /cart", "after /cart"]);
  let run = p.run("merge", ["1"]);
  assert.equal(run.status, 1); assert.match(run.stderr, /Look OK/);
  run = p.shown(); assert.equal(run.status, 0, run.stderr);
  const [ask] = p.facts("look-asked");
  assert.deepEqual(ask.data.pictures, ["before /cart", "after /cart"]); assert.equal(ask.data.head, p.head());
  const said = p.say("Look OK");
  assert.equal(said.status, 0, said.stderr);
  assert.match(said.context, /Look OK recorded for #1 \(.*, 2 pictures\)/);
  const [ok] = p.facts("look-ok");
  assert.equal(ok.by, "you"); assert.equal(ok.via, "chat");
  assert.deepEqual(ok.data.pictures, ["before /cart", "after /cart"]);
  assert.equal(ok.data.pr, 1); assert.equal(ok.data.head, p.head());
  assert.ok(Date.parse(ok.data.at) >= Date.parse(ask.data.shownAt), "the hook's own time is after the pictures");
  run = p.run("merge", ["1"]); assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.ok(merged(p));
});

test("a story with no pictures: the ask has an empty list and the reply after it is recorded", { timeout: 60000 }, (t) => {
  const p = lookProject(t);
  assert.equal(p.shown().status, 0);
  const [ask] = p.facts("look-asked");
  assert.deepEqual(ask.data.pictures, []); assert.ok(Date.parse(ask.data.shownAt) > 0);
  assert.match(p.say("look ok.").context, /Look OK recorded for #1 \(.*, 0 pictures\)/);
  assert.equal(p.facts("look-ok").length, 1);
});

test("typed before the pictures were shown: nothing is recorded and the line says why; after the pictures it is", { timeout: 60000 }, (t) => {
  const p = lookProject(t);
  p.store.record({ story: "1", kind: "look-asked", by: "claude", data: { pr: 1 } }); // an ask with no shownAt
  let said = p.say("Look OK");
  assert.equal(said.status, 0); assert.match(said.context, /pictures were not shown yet/);
  assert.deepEqual(p.facts("look-ok"), []);
  p.store.record({ story: "1", kind: "look-asked", by: "claude", data: { pr: 1, shownAt: new Date(Date.now() + 3600e3).toISOString(), pictures: [], head: p.head() } });
  said = p.say("Look OK"); // the hook's own clock is before that shownAt
  assert.match(said.context, /pictures were not shown yet/); assert.deepEqual(p.facts("look-ok"), []);
  assert.equal(p.shown().status, 0);
  assert.match(p.say("Look OK").context, /Look OK recorded for #1/);
  assert.equal(p.facts("look-ok").length, 1);
});

test("two stories wait for a look: a bare Look OK records nothing and names both, #2 records #2 only", { timeout: 60000 }, (t) => {
  const p = lookProject(t);
  openStore(p.wt).change((list) => addStory(list, { title: "Other change", kind: "chore", branch: "feature/y" }));
  // story 2 has its own PR #2 (its head is what its ask names)
  fs.writeFileSync(p.file, JSON.stringify([...JSON.parse(fs.readFileSync(p.file, "utf8")), { number: 2, state: "OPEN", title: "Other change", body: "x", headRefName: "feature/y", headRefOid: "e".repeat(40), baseRefName: "main", url: "https://example.test/pr/2" }]));
  assert.equal(p.shown(1).status, 0); assert.equal(p.shown(2).status, 0);
  const bare = p.say("Look OK");
  assert.equal(bare.status, 0); assert.match(bare.context, /#1/); assert.match(bare.context, /#2/);
  assert.deepEqual(p.facts("look-ok"), []);
  const some = p.say("Look OK #2");
  assert.match(some.context, /Look OK recorded for #2/);
  assert.equal(hasFact(p.store, 2, "look-ok", "you"), true); assert.equal(hasFact(p.store, 1, "look-ok", "you"), false);
  assert.match(p.say("look ok story 7").context, /#7|no story|not/i, "an id that is not a candidate says so");
  assert.equal(p.facts("look-ok").length, 1, "an id that is not a candidate records nothing");
});

test("a fix changes the pictures: the earlier look-ok is stale at merge until the pictures are shown and answered again", { timeout: 60000 }, (t) => {
  const p = lookProject(t);
  assert.equal(p.shown().status, 0); assert.match(p.say("Look OK").context, /recorded/);
  p.fix();
  assert.equal(p.shown().status, 0);
  let run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, "the first reply is older than the new ask"); assert.match(run.stderr, /old/i);
  assert.ok(!merged(p));
  assert.match(p.say("Look OK").context, /Look OK recorded for #1/);
  assert.equal(p.facts("look-ok").at(-1).data.head, p.head());
  run = p.run("merge", ["1"]); assert.equal(run.status, 0, run.stderr + run.stdout);
});

test("another project with no dashboard open: its own owner's reply gives its story the fact, the first project's stay as they were", { timeout: 60000 }, (t) => {
  const first = lookProject(t), second = lookProject(t);
  assert.notEqual(first.main, second.main);
  assert.equal(second.shown().status, 0);
  assert.match(second.say("Look OK").context, /Look OK recorded for #1/);
  assert.equal(second.facts("look-ok").length, 1); assert.deepEqual(first.facts("look-ok"), []);
  const run = second.run("merge", ["1"]); assert.equal(run.status, 0, run.stderr + run.stdout);
});
