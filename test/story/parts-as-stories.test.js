// `story reopen` is the main conversation's (docs/specs/parts-as-stories.md, story #993). Part stories are gone (#1192): a spec's
// parts are steps of the story (one-pr-per-story.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, story } = require("../helpers/inbox-work");
const say = (run) => `${run.stdout}\n${run.stderr}`;

test("parts-as-stories: reopen is refused for a subagent; for the main conversation it keeps the old PR link and counts", { timeout: 300000 }, (t) => {
  const done = { kind: "done", at: "2026-11-01T09:00:00.000Z", by: "claude", pr: 7 };
  const p = inbox(t, [story(5, { title: "Old part", kind: "feature", link: { pr: 7 }, resolution: done, doneAt: done.at })]);
  const refused = p.cli(["reopen", "5", "part B is its own story"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(refused.status, 0, say(refused));
  assert.match(say(refused), /only the main conversation/);
  assert.equal(p.item(5).resolution.kind, "done", "still Done");
  const ok = p.cli(["reopen", "5", "part B is its own story"]);
  assert.equal(ok.status, 0, say(ok));
  assert.deepEqual([p.item(5).link.pr, p.item(5).reopened, p.item(5).resolution], [7, 1, undefined]);
});
