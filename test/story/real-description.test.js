// Journey real description (docs/specs/real-descriptions.md, #1356), part A: what counts as a description, the window's
// text and the spec's yes. The window is read as the data it is sent: { own, notes? } of /api/state/story/<id>.
// A name the spec leaves open, pinned here: repeatsTitle(text, item) in scripts/story/text.js, item = { title, details }.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world } = require("../helpers/board-sections-sample");
const { ask, json } = require("../helpers/dashboard-live");
const { inbox, idea } = require("../helpers/inbox-work");
const { specText, readySpec, critic } = require("../helpers/spec-ready");
const Text = require("../../scripts/story/text");

const T = { timeout: 120000 };
const NONE = "No description yet.";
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

test("real description: repeatsTitle is true for the title, its first sentence, its whole text and a '…' cut of it", () => {
  const item = { title: TITLE, details: "" };
  const two = { title: "The total is wrong. Tax is added twice", details: "" };
  const cut = { title: Text.titleFromText(LONG).title, details: LONG };
  const repeats = [[TITLE, item], [`${TITLE}.`, item], ["  Checks   page look ! ", item], ["Checks page…", item],
    ["The total is wrong.", two], [two.title, two], [LONG, cut], [cut.title, cut]];
  for (const [text, of] of repeats) assert.equal(Text.repeatsTitle(text, of), true, JSON.stringify(text));
});

test("real description: repeatsTitle is false for an empty text and for a text that says more", () => {
  const item = { title: TITLE, details: "" };
  for (const text of ["", ABOUT, `${TITLE} hides red checks`]) assert.equal(Text.repeatsTitle(text, item), false, JSON.stringify(text));
});

test("real description: a story filed with its title only shows 'No description yet.' and no notes", T, async (t) => {
  const data = await windowData(t, TITLE, TITLE);
  assert.deepEqual([data.own, data.notes], [NONE, undefined]);
});

test("real description: a long text filed once, its title cut with '…', shows 'No description yet.' and no notes", T, async (t) => {
  const cut = Text.titleFromText(LONG).title;
  assert.ok(cut.endsWith("…"), `fixture: the title is cut: ${cut}`);
  const data = await windowData(t, cut, LONG);
  assert.deepEqual([data.own, data.notes], [NONE, undefined]);
});

test("real description (guard): a title plus a why shows the why, the whole text as notes", T, async (t) => {
  const details = `${TITLE}: Why: red checks hide behind grey rows.`;
  const data = await windowData(t, TITLE, details);
  assert.deepEqual([data.own, data.notes], ["Red checks hide behind grey rows.", details]);
});

test("real description: a real about is shown, and details that only repeat the title are no notes", T, async (t) => {
  const data = await windowData(t, TITLE, TITLE, { about: ABOUT });
  assert.deepEqual([data.own, data.notes], [ABOUT, undefined]);
});

test("real description: an about that repeats the title gives way to the filed text that says more", T, async (t) => {
  const data = await windowData(t, TITLE, `${TITLE}: Why: red checks hide behind grey rows.`, { about: `${TITLE}.` });
  assert.equal(data.own, "Red checks hide behind grey rows.");
});

test("real description: an about that repeats the title, with nothing else, shows 'No description yet.'", T, async (t) => {
  const data = await windowData(t, TITLE, TITLE, { about: `${TITLE}.` });
  assert.deepEqual([data.own, data.notes], [NONE, undefined]);
});

test("real description: the spec's yes writes Feature and Goal over an about that repeats the title", T, (t) => {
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
