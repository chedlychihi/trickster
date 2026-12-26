// Journey real description (docs/specs/real-descriptions.md, #1356), part 1: what counts as a description, the window's
// text, the spec's yes and the changed-values message. The window is read as the data it is sent: { own, notes? } of /api/state/story/<id>.
// Names the spec leaves open, pinned here, both in scripts/story/text.js: repeatsTitle(text, item), item = { title, details },
// and the one sentence splitter sentences(text) → the sentences as written, [] for none.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world } = require("../helpers/board-sections-sample");
const { ask, json } = require("../helpers/dashboard-live");
const { inbox, idea } = require("../helpers/inbox-work");
const { specText, readySpec, critic } = require("../helpers/spec-ready");
const Text = require("../../scripts/story/text");

const TITLE = "Checks page look";
const ABOUT = "Red checks hide behind grey rows. You see them first.";
// filed as one text over 120 characters: the stored title is cut with "…", the details keep it whole
const LONG = "The story window shows the title a second time as the description when a story was filed with one long text and nothing else at all";

/** One stored story → what its window is sent */
async function windowData(t, title, details, fields) {
  const w = world(t);
  const id = w.add(title, { details });
  if (fields) w.patch(id, fields);
  const answer = await ask(await w.server(), `/api/state/story/${id}`);
  assert.equal(answer.status, 200, answer.body);
  return json(answer);
}

test("real description: repeatsTitle is true for the title, its first sentence, its whole text and a '…' cut of it", { timeout: 120000 }, () => {
  const item = { title: TITLE, details: "" };
  const two = { title: "The total is wrong. Tax is added twice", details: "" };
  const cut = { title: Text.titleFromText(LONG).title, details: LONG };
  const repeats = [[TITLE, item], [`${TITLE}.`, item], ["  Checks   page look ! ", item], ["Checks page…", item],
    ["The total is wrong.", two], [two.title, two], [LONG, cut], [cut.title, cut]];
  for (const [text, of] of repeats) assert.equal(Text.repeatsTitle(text, of), true, JSON.stringify(text));
});

test("real description: repeatsTitle is false for an empty text and for a text that says more", { timeout: 120000 }, () => {
  const item = { title: TITLE, details: "" };
  for (const text of ["", ABOUT, `${TITLE} hides red checks`]) assert.equal(Text.repeatsTitle(text, item), false, JSON.stringify(text));
});

test("real description: a story filed with its title only shows no description and no notes", { timeout: 120000 }, async (t) => {
  const data = await windowData(t, TITLE, TITLE);
  assert.deepEqual([data.own, data.notes], ["", undefined]);
});

test("real description: a long text filed once, its title cut with '…', shows no description and no notes", { timeout: 120000 }, async (t) => {
  const cut = Text.titleFromText(LONG).title;
  assert.ok(cut.endsWith("…"), `fixture: the title is cut: ${cut}`);
  const data = await windowData(t, cut, LONG);
  assert.deepEqual([data.own, data.notes], ["", undefined]);
});

test("real description (guard): a title plus a why shows the why, the whole text as notes", { timeout: 120000 }, async (t) => {
  const details = `${TITLE}: Why: red checks hide behind grey rows.`;
  const data = await windowData(t, TITLE, details);
  assert.deepEqual([data.own, data.notes], ["Red checks hide behind grey rows.", details]);
});

test("real description: a real about is shown, and details that only repeat the title are no notes", { timeout: 120000 }, async (t) => {
  const data = await windowData(t, TITLE, TITLE, { about: ABOUT });
  assert.deepEqual([data.own, data.notes], [ABOUT, undefined]);
});

test("real description: an about that repeats the title gives way to the filed text that says more", { timeout: 120000 }, async (t) => {
  const data = await windowData(t, TITLE, `${TITLE}: Why: red checks hide behind grey rows.`, { about: `${TITLE}.` });
  assert.equal(data.own, "Red checks hide behind grey rows.");
});

test("real description: an about that repeats the title, with nothing else, shows no description", { timeout: 120000 }, async (t) => {
  const data = await windowData(t, TITLE, TITLE, { about: `${TITLE}.` });
  assert.deepEqual([data.own, data.notes], ["", undefined]);
});

test("real description: sentences splits at a sentence end, never inside a number", { timeout: 120000 }, () => {
  assert.deepEqual(Text.sentences("Version 0.1.4 is out. Is it green? Yes!"), ["Version 0.1.4 is out.", "Is it green?", "Yes!"]);
  assert.deepEqual(Text.sentences("No end mark here"), ["No end mark here"]);
  assert.deepEqual(Text.sentences(""), []);
});

test("real description: the spec's yes writes Feature and Goal over an about that repeats the title", { timeout: 120000 }, (t) => {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })]);
  const ran = (done) => assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  ran(p.cli(["set", "1", "--about", "Story 1 é."])); // the helper's title is "Story 1 é"
  const text = (more) => specText(1, more).replace("Not included: a dashboard view", (line) => `Feature: a cart that keeps its items é.\nGoal: nothing is lost.\n\n${line}`);
  const draft = readySpec(p, 1, { branch: "feature/x", text: text({ critique: false }) });
  ran(critic(p, draft, { id: 1, findings: 1 }));
  readySpec(p, 1, { branch: "feature/x", text: text({ at: draft.sha.slice(0, 9), owner: null }) });
  ran(p.cli(["spec-ready", "1", "--agreed"]));
  assert.equal(p.item(1).about, "A cart that keeps its items é. Nothing is lost.");
});

const WHY = "Red checks hide behind grey rows.";
const CHANGES = "You see the red ones first.";
const passed = (done) => assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);

/** Story #1 with a spec whose head has Feature, Goal, Why and What changes; `agree(why)` commits that spec and gives the yes */
function agreeing(t) {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })]);
  const text = (why, more) => specText(1, more).replace("Not included: a dashboard view", (line) => `Feature: a cart that keeps its items.\nGoal: nothing is lost.\nWhy: ${why}\nWhat changes: ${CHANGES}\n\n${line}`);
  const draft = readySpec(p, 1, { branch: "feature/x", text: text(WHY, { critique: false }) });
  passed(critic(p, draft, { id: 1, findings: 1 }));
  p.agree = (why = WHY) => {
    readySpec(p, 1, { branch: "feature/x", text: text(why, { at: draft.sha.slice(0, 9), owner: null }) });
    passed(p.cli(["spec-ready", "1", "--agreed"]));
  };
  return p;
}

test("real description: the spec's yes writes Why and What changes over an about that is the title", { timeout: 120000 }, (t) => {
  const p = agreeing(t);
  passed(p.cli(["set", "1", "--about", "Story 1 é"]));
  p.agree();
  assert.equal(p.item(1).about, `${WHY} ${CHANGES}`);
});

test("real description: a later yes with a new Why writes over what the earlier agreed version said", { timeout: 120000 }, (t) => {
  const p = agreeing(t);
  p.agree();
  assert.equal(p.item(1).about, `${WHY} ${CHANGES}`, "the first yes, on a story without an about");
  p.agree("Nobody sees a red check.");
  assert.equal(p.item(1).about, `Nobody sees a red check. ${CHANGES}`);
});

test("real description (guard): an about set by hand stays at the spec's yes", { timeout: 120000 }, (t) => {
  const p = agreeing(t);
  passed(p.cli(["set", "1", "--about", ABOUT]));
  p.agree();
  assert.equal(p.item(1).about, ABOUT);
});

test("real description: the changed Spec values message ends with the four head lines", { timeout: 120000 }, (t) => {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })]);
  readySpec(p, 1, { branch: "feature/x", hash: "00000000" }); // the Owner line is over other values
  const done = p.cli(["spec-ready", "1"]);
  assert.equal(done.status, 1, done.stderr);
  assert.match(done.stdout.trim(), /"## Spec values" changed since the owner agreed .*check the four head lines too$/m);
});
