// The words of the Look OK reply (#962, docs/specs/look-ok-in-chat.md value 3, Test plan "look-ok-chat-words"): the whole
// message, trimmed and without a final "." or "!", is Look OK (any case, look-ok, lookok), optionally followed by #<id> or
// story <id>; any longer message is an ordinary one. The matcher has no export the spec names, so each message goes through
// the real hook against a project with story #1 (and, in the second test, #2) already shown, and counts the look-ok facts.
const test = require("node:test");
const assert = require("node:assert/strict");
const { storyProject } = require("../helpers/story-mgmt");
const { hook } = require("../helpers/look-ok-chat");
const { readFacts } = require("../../scripts/story/facts");
const { openStore } = require("../../scripts/story/store");

/** A project with `n` stories, each shown its pictures a minute ago (an ask with an empty list) */
function shown(t, n) {
  const p = storyProject(t, { ui: { lookStep: true } });
  for (let id = 1; id <= n; id++) {
    p.ok("add", `Story ${id}`);
    openStore(p.wt).record({ story: String(id), kind: "look-asked", by: "claude", data: { pr: id, shownAt: new Date(Date.now() - 60e3).toISOString(), pictures: [], head: "a".repeat(40) } });
  }
  p.oks = () => readFacts(openStore(p.wt).factsFile).facts.filter((fact) => fact.kind === "look-ok").length;
  return p;
}
/** how many look-ok facts one message adds */
const adds = (p, prompt) => { const before = p.oks(); const done = hook(p, prompt); assert.equal(done.status, 0, `${prompt}: ${done.stderr}`); return p.oks() - before; };

test("the whole message is Look OK, in any case, trimmed, with a final dot or bang, and an optional #id or story id", { timeout: 60000 }, (t) => {
  const p = shown(t, 1);
  for (const text of ["Look OK", "look ok", "LOOK OK", "look-ok", "Look-OK", "lookok", "LookOK", "  Look OK  ", "Look OK\n", "Look OK.", "Look OK!", "look ok #1", "Look OK story 1", "look-ok #1.", "Look OK story 1!"]) {
    assert.equal(adds(p, text), 1, JSON.stringify(text));
  }
});

test("a longer message, another word or an id that is not a candidate records nothing", { timeout: 60000 }, (t) => {
  const p = shown(t, 1);
  for (const text of ["", "ok", "Look", "Look OK, ship it", "looks fine, ship it", "Look OK but the cart is wrong", "Needs changes", "needs changes #1", "I said Look OK",
    "Look OK #1 and more", "Look OK #9", "Look OK story 9", "Look OK #", "Look OK #one", "Please say Look OK", "Look OK?", "Look OK?!", "Look OKAY", "Look OK. Thanks"]) {
    assert.equal(adds(p, text), 0, JSON.stringify(text));
  }
});

test("with two candidates a bare Look OK records nothing and #id records that story only", { timeout: 60000 }, (t) => {
  const p = shown(t, 2);
  assert.equal(adds(p, "Look OK"), 0); assert.equal(adds(p, "look-ok."), 0);
  assert.equal(adds(p, "Look OK #2"), 1);
  const facts = readFacts(openStore(p.wt).factsFile).facts.filter((fact) => fact.kind === "look-ok");
  assert.equal(facts.length, 1); assert.match(String(facts[0].story), /(^|-)2$/);
});
