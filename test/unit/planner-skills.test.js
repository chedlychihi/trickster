// The planner's rule changes (docs/specs/planner.md, "Rule changes", Test plan "Skills", story #87): each file says
// the thing (a key term, never the exact wording), as test/unit/story-management-skills.test.js does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const T = { timeout: 10000 };

test("orchestrate SKILL.md names plan.md (the numbered steps went in #438 Fix 8)", T, () => {
  const text = read("skills", "orchestrate", "SKILL.md");
  assert.match(text, /plan\.md/);
});

// board-sweep.md (#283), "Retired": the plan's own OK / change question is the sweep round's Path question
test("plan.md: the four parts and the postponed line, asked in the sweep's round, what OK writes", T, () => {
  const text = read("skills", "orchestrate", "plan.md");
  for (const part of [/Goal/, /Path/, /Parallel now/, /Parked/]) assert.match(text, part);
  assert.match(text, /postponed N times/i);
  assert.doesNotMatch(text, /OK \/ change/, "no question of its own");
  assert.match(text, /\bsweep\b/i, "its Path is the sweep's Path question");
  assert.match(text, /story line\b/);
  assert.match(text, /story line after [^\n]*--goal/);
});

test("list.md triage proposes the leverage tag", T, () => {
  assert.match(read("skills", "orchestrate", "list.md"), /`?leverage`?/);
});

test("checkup names replan", T, () => {
  assert.match(read("skills", "checkup", "SKILL.md"), /replan/i);
});

test("notice.md: a blocker replans, a merge does not", T, () => {
  const text = read("skills", "orchestrate", "notice.md");
  assert.match(text, /blocker[^\n]*replan/i);
  assert.match(text, /merge[^\n]*\b(no|never|not)\b[^\n]*replan/i);
});

// docs/specs/spec-aware-planner.md, "Rule changes" (story #326)
test("plan.md names Depends on, Merged, not moved and Clashes; the Path question settles each clash", T, () => {
  const text = read("skills", "orchestrate", "plan.md");
  for (const word of [/Depends on/, /Merged, not moved/, /Clashes/]) assert.match(text, word);
  assert.match(text, /Clashes[^\n]*(story set <id> --after|rebase)|(story set <id> --after|rebase)[^\n]*Clashes/s);
});

// story #324 (owner 29-11): merge related stories by context; a grown story is built in ordered parts
test("plan.md merges related stories by context into one round, never only steps on a main story", T, () => {
  const text = read("skills", "orchestrate", "plan.md");
  assert.match(text, /merged by context into one round/);
  assert.match(text, /Never only add steps to a main story/);
});

test("plan.md: a story grown by merging 3+ stories or over ~3 h is built in ordered parts, one in flight", T, () => {
  const text = read("skills", "orchestrate", "plan.md").replace(/\s+/g, " ");
  assert.match(text, /3\+ stories or over ~3 h[^.]*built in ordered parts/);
  assert.match(text, /one part in flight, each green and reviewed before the next/);
  assert.match(text, /owner sees most first/);
  assert.match(text, /proposed and confirmed when the merge happens/);
  assert.match(text, /one branch and one PR for all parts \(steps `Part <letter>:`\), part PRs only with the owner's yes/);
});

test("plan.md has no hand-read spec paragraph: plan --path reads the specs (#326)", T, () => {
  assert.doesNotMatch(read("skills", "orchestrate", "plan.md"), /The command ranks titles, tags and stages only/);
});

// story #339 (owner 29-11): one fixed status shape in chat
// #339 (docs/specs/short-messages.md): the bold-state lines and the 5 lines moved into rule chat-messages (journey short-messages-texts)
test("notice.md: step 5 points at rule chat-messages and keeps no shape of its own", T, () => {
  const text = read("skills", "orchestrate", "notice.md");
  assert.match(text, /chat-messages/);
  assert.doesNotMatch(text, /one line per changed story/);
  assert.doesNotMatch(text, /Merged, Needs you, Running, Red, Approved/);
});

test("list.md's sweep carries the Clashes in its Path question", T, () => {
  const sweep = /\n## The sweep\n[\s\S]*?(?=\n## )/.exec(read("skills", "orchestrate", "list.md"));
  assert.ok(sweep, "a sweep section");
  assert.match(sweep[0], /Clashes/);
});
