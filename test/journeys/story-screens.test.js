// #892 (docs/specs/ux-round.md, Spec values 10 and 11, Test plan "Journey story-screens"): a screen story holds its pictures in order
// (Before, each agreed drawing, After), each stored with its time; the dashboard names them from one function; a builder's `built`
// is refused without the After pictures a screen change needs. The hand-back is the PreToolUse event of SubagentHandback through the
// real agents-status hook, in story #1 on feature/x (test/helpers/review-gate.js), as test/unit/builder-end-check-hook.test.js does.
// Choices of these tests (the spec leaves them open):
//   - the dashboard's one naming function is `beforeAfter(pictures)` of scripts/dashboard/board-card.js (still [[picture, name]], the first and
//     the last when there are two or more), and the story panel's `pictures(item)` prints the names in its figcaptions;
//   - the screen file is `web/page.html` (`ui.files` of the fixture is **/*.html); the refusal text is the hand-back's stderr and holds, for
//     each missing picture, `After: <screen> <width>` and a `trickster story picture 1` command, and the line `no picture:`;
//   - the `no picture: <reason>` line is a line of the builder's report; the stop copies it into the story's log;
//   - the screens lane's pictures are written into stories.json as the lane does (`by: "screenshot-lane"`, label `after <name>`, an `at`);
//   - the tests-written fact is written with its own time: a minute before now (the pictures are newer) or a minute after (they are older).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const Facts = require(path.join(ROOT, "scripts", "story", "facts.js"));

const MINUTE = 60000;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]);
const BOARD = "Board 1440", NARROW = "Board 390";

// --- the names on the dashboard (pure) -----------------------------------------------------------------------------------

const names = (labels) => require(path.join(ROOT, "scripts", "dashboard", "board-card.js")).beforeAfter(labels.map((label, at) => ({ path: `pictures/p${at}.png`, ...(label ? { label } : {}) }))).map(([, name]) => name);

test("a card shows the first and the last picture, named Before and After by their labels, in any letter case", { timeout: 120000 }, () => {
  assert.deepEqual(names([`Before: ${BOARD}`, `${BOARD}: final`, `After: ${BOARD}`]), ["Before", "After"]);
  assert.deepEqual(names(["before home", "after home"]), ["Before", "After"]);
  assert.deepEqual(names(["BEFORE: x", "AFTER: x"]), ["Before", "After"]);
});

test("a card names a drawing Agreed: the last picture while the story is not built, the first when it is the only one", { timeout: 120000 }, () => {
  assert.deepEqual(names([`Before: ${BOARD}`, `${BOARD}: final`]), ["Before", "Agreed"]);
  assert.deepEqual(names([`${BOARD}: final`]), ["Agreed"]);
});

test("an extra picture at the end does not push the After out of the card: the first Before and the newest After show (owner 13-12)", { timeout: 120000 }, () => {
  const all = [`Before: ${BOARD}`, `${BOARD}: final`, `After: ${BOARD}`];
  assert.deepEqual(names([...all, "notes é"]), ["Before", "After"]);
  assert.deepEqual(names([...all, null]), ["Before", "After"]);
  assert.deepEqual(names([...all, `After: ${NARROW}`]), ["Before", "After"]);
  assert.deepEqual(names(["notes é", `Before: ${BOARD}`]), ["Before"]);
});

test("an unlabelled pair keeps today's names: first Before, last After; one alone is Before", { timeout: 120000 }, () => {
  assert.deepEqual(names([null, null]), ["Before", "After"]);
  assert.deepEqual(names([null]), ["Before"]);
});

test("the story panel lists every picture in order with its name: Before, Agreed, After; another label stays as it is", { timeout: 120000 }, () => {
  const { pictures } = require(path.join(ROOT, "scripts", "dashboard", "panel.js"));
  const list = (labels) => [...pictures({ pictures: labels.map((label, at) => ({ path: `pictures/p${at}.png`, label })) }).matchAll(/<figcaption>([^<]*)<\/figcaption>/g)].map((one) => one[1]);
  assert.deepEqual(list([`Before: ${BOARD}`, `${BOARD}: final`, `After: ${BOARD}`]), ["Before", "Agreed", "After"]);
  assert.deepEqual(list(["Board wide é"]), ["Board wide é"]);
});

// --- the story keeps its pictures with their time --------------------------------------------------------------------------

/** the gating fixture with ui.files, a profile and a base set in its config (uncommitted, as test/unit/builder-end-check-hook.test.js does) */
function screened(t, { work, base, ui = { files: ["**/*.html"] } } = {}) {
  const p = gating(t);
  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, ui, ...(work ? { work: { default: work } } : {}), ...(base ? { branches: { ...config.branches, base } } : {}) }, null, 2));
  p.png = (name = "shot é.png") => { const one = path.join(p.dir, name); fs.writeFileSync(one, PNG); return one; };
  p.pic = (label) => { const run = p.story(["picture", "1", p.png(), "--label", label]); assert.equal(run.status, 0, run.stderr); };
  p.pictures = () => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items.find((one) => one.id === 1).pictures || [];
  return p;
}

test("the story CLI stores each picture with its time, in the order they came", { timeout: 120000 }, (t) => {
  const p = screened(t);
  const before = Date.now() - 5000;
  for (const label of [`Before: ${BOARD}`, `${BOARD}: final`, `After: ${BOARD}`]) p.pic(label);
  const list = p.pictures();
  assert.deepEqual(list.map((one) => one.label), [`Before: ${BOARD}`, `${BOARD}: final`, `After: ${BOARD}`]);
  const times = list.map((one) => Date.parse(one.at));
  assert.ok(times.every((one) => Number.isFinite(one) && one >= before && one <= Date.now() + 5000), `an at on each picture: ${JSON.stringify(list.map((one) => one.at))}`);
  assert.deepEqual([...times].sort((a, b) => a - b), times, "the times follow the order");
});

// --- the built gate (Spec value 11) ----------------------------------------------------------------------------------------

const report = (p) => `DONE: built é\nProcesses left: none\nfact: built branch=feature/x commit=${p.head()}`;
const handBack = (p, message) => p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: "builder-hb", tool_input: { message } });
/** the story as a builder hands it back: a screen file committed (`screen: false`: a text file), the tests-written fact, the green end check at the head */
function built(p, { screen = true, testsAt = Date.now() - MINUTE } = {}) {
  assert.equal(p.start("builder").status, 0);
  p.commit(screen ? "web/page.html" : "notes/page.txt", "<p>é</p>");
  Facts.appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "tests-written", by: "test-writer", via: "tool", data: { branch: "feature/x", commit: p.head(), failing: 1 } }, testsAt);
  p.addRuns([p.checkRow()]);
}
/** the hand-back is refused with a text naming every missing After picture, its command and the line that passes instead */
function refused(p, missing, others = []) {
  const hand = handBack(p, report(p));
  assert.equal(hand.status, 2, `refused: ${hand.stdout}${hand.stderr}`);
  for (const one of missing) assert.ok(hand.stderr.includes(`After: ${one}`), `names After: ${one} in ${hand.stderr}`);
  for (const one of others) assert.ok(!hand.stderr.includes(`After: ${one}`), `does not name After: ${one}`);
  assert.ok(hand.stderr.includes("trickster story picture 1"), `carries the command: ${hand.stderr}`);
  assert.ok(hand.stderr.includes("no picture:"), `carries the line that passes instead: ${hand.stderr}`);
  return hand;
}
const accepted = (p, message = report(p)) => {
  const hand = handBack(p, message);
  assert.equal(hand.status, 0, `accepted: ${hand.stdout}${hand.stderr}`);
  const stop = p.stop("builder", message);
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.factsOf("built").length, 1, "built is recorded");
};

test("a screen change with an agreed drawing and no After picture: built is refused naming the picture, its command and `no picture:`", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`Before: ${BOARD}`); p.pic(`${BOARD}: final`);
  built(p);
  refused(p, [BOARD]);
  assert.equal(p.stop("builder", report(p)).status, 0);
  assert.equal(p.factsOf("built").length, 0, "no built fact");
});

test("the After picture of the agreed drawing, newer than the tests, lets built through", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`${BOARD}: final`);
  built(p);
  p.pic(`After: ${BOARD}`);
  accepted(p);
});

test("a `no picture: <reason>` line passes built instead, and the story's log keeps it", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`${BOARD}: final`);
  built(p);
  accepted(p, `${report(p)}\nno picture: the page needs a login é`);
  assert.ok(p.lines(/no picture: the page needs a login é/).length >= 1, "kept in the story's log");
});

test("two agreed drawings need two After pictures: one is refused naming the other, both pass", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`${BOARD}: final`); p.pic(`${NARROW}: final`);
  built(p);
  p.pic(`After: ${BOARD}`);
  refused(p, [NARROW], [BOARD]);
  p.pic(`After: ${NARROW}`);
  accepted(p);
});

test("an After picture older than the story's tests is not enough", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`${BOARD}: final`); p.pic(`After: ${BOARD}`);
  built(p, { testsAt: Date.now() + MINUTE }); // the tests-written fact is newer than both pictures
  refused(p, [BOARD]);
});

test("a screen change with no agreed drawing needs one After picture at all; the lane's `after` picture counts", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`Before: ${BOARD}`);
  built(p);
  const hand = handBack(p, report(p));
  assert.equal(hand.status, 2, `refused: ${hand.stdout}${hand.stderr}`);
  assert.ok(hand.stderr.includes("trickster story picture 1") && hand.stderr.includes("no picture:"), hand.stderr);
  const file = path.join(p.state, "stories.json");
  const stories = JSON.parse(fs.readFileSync(file, "utf8"));
  stories.items.find((one) => one.id === 1).pictures.push({ path: p.pictures()[0].path, by: "screenshot-lane", label: "after home", at: new Date().toISOString() });
  fs.writeFileSync(file, JSON.stringify(stories, null, 2));
  accepted(p);
});

test("a story with no screen file is not asked, even with an agreed drawing", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`${BOARD}: final`);
  built(p, { screen: false });
  accepted(p);
});

test("the light profile (builderCheck related) is not asked", { timeout: 120000 }, (t) => {
  const p = screened(t, { work: "light" });
  p.pic(`${BOARD}: final`);
  built(p);
  accepted(p);
});

test("a base that cannot be read never refuses", { timeout: 120000 }, (t) => {
  const p = screened(t, { base: "no-such-base" });
  p.pic(`${BOARD}: final`);
  built(p);
  accepted(p);
});

// --- fix round on PR 437 --------------------------------------------------------------------------------------------------

test("a label with markup is escaped on a Your look card and on a Done card", { timeout: 120000 }, () => {
  const { drawListCard } = require(path.join(ROOT, "scripts", "dashboard", "list-card.js"));
  const label = "<img src=x onerror=alert(1)>";
  for (const stage of ["look", "done"]) {
    const item = { id: "1", title: "T", stage, updatedAt: "2026-01-01T00:00:00Z", touchedAt: new Date().toISOString(), pictures: [{ path: "pictures/a.png", label }] };
    const html = drawListCard(item, { state: { list: { items: [item] }, agents: [], checks: [], now: Date.now() }, estimates: new Map([["1", { total: 60 }]]) });
    assert.ok(html.includes("&lt;img src=x"), `${stage}: escaped in ${html}`);
    assert.ok(!html.includes("<img src=x"), `${stage}: no raw markup`);
  }
});

test("a word that only starts with Before or After is not named Before or After", { timeout: 120000 }, () => {
  assert.deepEqual(names(["Aftermath notes", "Beforehand"]), ["Aftermath notes", "Beforehand"]);
  assert.deepEqual(names(["Beforehand", "Aftermath notes"]), ["Beforehand", "Aftermath notes"]);
});

test("the tiny route is not asked for pictures", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic(`${BOARD}: final`);
  built(p);
  const file = path.join(p.state, "stories.json");
  const stories = JSON.parse(fs.readFileSync(file, "utf8"));
  stories.items.find((one) => one.id === 1).route = { path: "tiny" };
  fs.writeFileSync(file, JSON.stringify(stories, null, 2));
  accepted(p);
});

test("a picture named Aftermath is not an After picture for the gate", { timeout: 120000 }, (t) => {
  const p = screened(t);
  p.pic("Aftermath notes");
  built(p);
  const hand = handBack(p, report(p));
  assert.equal(hand.status, 2, `refused: ${hand.stdout}${hand.stderr}`);
});

test("`no picture:` is logged only when the gate asked for a picture", { timeout: 120000 }, (t) => {
  const p = screened(t);
  built(p, { screen: false });
  accepted(p, `${report(p)}\nno picture: not needed é`);
  assert.equal(p.lines(/no picture: not needed é/).length, 0, "not logged: nothing was asked");
});
