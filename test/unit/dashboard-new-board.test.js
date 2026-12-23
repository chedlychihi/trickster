// Rules of the new Board (docs/specs/new-dashboard.md, part 3 #939: values 11, 12 and "no old text as HTML" of the Test plan's Rules): every
// control of the table has a result; the loading look has the three strips and its empty stages as rails, never two side by side; text from
// a story never becomes an element. The page is the built file in a page without a browser (test/helpers/new-page.js); the hooks are listed in
// test/helpers/new-board-sample.js. The controls of the Board that stand in dashboard-src/shared/controls.json are named here: a new control
// needs its row in ARRANGE (how a page reaches it) or the test fails and says so.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, board, words, patch, add, serve, openRow, answerQuestion, type, openPage, ago, EVIL } = require("../helpers/new-board-sample");
const { seeDone } = require("../helpers/light");
const { controls } = require("../helpers/new-sources");
const storyControls = require("../helpers/story-controls");

const T = { timeout: 120000 };
const REQUIRED = { retry: ["GET", "/api/state", false], answer: ["POST", "/api/stories/<id>/answer", true], "look-ok": ["POST", "/api/story/<id>/look", true], "look-changes": ["POST", "/api/story/<id>/look", true], "round-cap": ["POST", "/api/stories/<id>/answer", true], "stop-check": ["POST", "/api/checks/<id>/stop", true] };
const sent = (page, row) => page.requests.filter((one) => one.method === row.method && new RegExp(`^${row.address.replace(/<[a-z]+>/g, "[^/?]+")}$`).test(one.path));
const ARRANGE = {
  ...storyControls,
  async idea(t) {
    const page = await board(t, await serve(t, sample(t).where.main));
    page.$('[data-control="idea"]').click();
    type(page, page.$('[data-idea-window] [data-field="text"]'), "A new idea from the control");
    return { page, click: () => page.$("[data-idea-window] [data-submit]").click() };
  },
  ...require("../helpers/checks-controls"),
  async retry(t) { // the connection is gone: "Try now" asks for the state again
    const { where } = sample(t);
    const first = await serve(t, where.main);
    const page = await board(t, first);
    await first.close();
    await page.until(() => page.es[0].readyState === 0, 6000, "the connection gone");
    await page.advance(16000);
    return { page, click: () => page.$('[data-control="retry"]').click() };
  },
  async answer(t) { const page = await board(t, await serve(t, sample(t).where.main)); return { page, click: () => answerQuestion(page, 2, "Use the red one") }; },
  async "look-ok"(t) { const page = await board(t, await serve(t, sample(t).where.main)); return { page, click: () => openRow(page, 5).querySelector('[data-control="look-ok"]').click() }; },
  async "look-changes"(t) {
    const page = await board(t, await serve(t, sample(t).where.main));
    return { page, click: () => { const el = openRow(page, 5); type(page, el.querySelector("[data-answer-text]"), "Make it bigger"); el.querySelector('[data-control="look-changes"]').click(); } };
  },
  async "round-cap"(t) {
    const { where } = sample(t);
    const cap = add(where, { title: "Capped thing", kind: "feature" });
    patch(where, cap.id, { needs: "Answer step 1: Round cap: still CHANGES after 2 fix rounds", steps: [{ id: 1, type: "question", text: `Round cap: #${cap.id} still CHANGES after 2 fix rounds. Open findings: a`, done: false, answer: null, by: "hook", at: ago(30 * 60000) }], nextStep: 2 });
    const page = await board(t, await serve(t, where.main));
    return { page, click: () => openRow(page, cap.id).querySelector('[data-control="round-cap"][data-answer="more"]').click() };
  },
  async "stop-check"(t) {
    const { where } = sample(t);
    fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true });
    fs.writeFileSync(path.join(where.dir, "checks", "5000-live.json"), JSON.stringify({ at: ago(2 * 60000), branch: "feature/a-3-search", story: 3, lanes: [{ name: "dashboard", status: "running", seconds: 0 }] }));
    const page = await board(t, await serve(t, where.main));
    return { page, click: () => { page.$('[data-strip="checks"] summary').click(); page.$('[data-check] summary').click(); page.$('[data-control="stop-check"]').click(); page.$("[data-dialog] [data-confirm]").click(); } };
  },
};

test("the table of controls lists the Board's controls with the addresses they use", T, () => {
  const rows = controls();
  for (const [id, [method, address, key]] of Object.entries(REQUIRED)) {
    const row = rows.find((one) => one.id === id);
    assert.ok(row, `dashboard-src/shared/controls.json has no row "${id}": the Board's control is not listed`);
    assert.deepEqual([row.method, row.address, row.key], [method, address, key], `${id}: method, address and key`);
  }
});

test("every control of the table has a result in a page with sample data", T, async (t) => {
  const rows = controls();
  const unknown = rows.filter((one) => !ARRANGE[one.id]).map((one) => one.id);
  assert.deepEqual(unknown, [], "a control with no way here to reach it: add its row to ARRANGE of this test");
  for (const row of rows) {
    const { page, click, result } = await ARRANGE[row.id](t);
    if (row.method === "LOCAL") {
      click();
      await page.until(result, 6000, `the local result of "${row.id}"`);
      assert.deepEqual(page.writes(), [], "a local control writes nothing to the server");
      continue;
    }
    const before = sent(page, row).length;
    click();
    await page.advance(8500); // an answer is sent after its 8 seconds; a read or a confirmed stop at once
    await page.until(() => sent(page, row).length > before, 6000, `the request of "${row.id}" (${row.method} ${row.address})`);
  }
});

test("the loading look is the three strips and the columns, with each run of empty stages as one rail", T, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const page = await openPage(t, dashboard, "/new", { hold: { "/api/state": gate } });
  await page.until(() => page.$("[data-skeleton]"), 6000, "the loading look of the Board ([data-skeleton])");
  assert.deepEqual(page.$$("[data-skeleton-strip]").map((one) => words(one)), ["Plan", "Checks", "Agents"], "three strips, as the corrected drawing has them");
  assert.match(words(page.$("[data-skeleton]")), /Needs you/);
  const parts = page.$$("[data-skeleton-column], [data-skeleton-rail]").map((one) => (one.hasAttribute("data-skeleton-rail") ? "rail" : "column"));
  assert.ok(parts.includes("rail") && parts.filter((one) => one === "column").length >= 2, `columns and a rail (${parts})`);
  assert.equal(parts.some((one, at) => one === "rail" && parts[at + 1] === "rail"), false, `empty stages next to each other are one rail (${parts})`);
  assert.equal(page.$("[data-needs]"), null, "no real row while it loads");
  release();
  await page.until(() => page.$("[data-needs]") && !page.$("[data-skeleton]"), 6000, "the Board in place of the loading look");
});

test("text from a story, an agent or an answer never becomes an element anywhere on the Board", T, async (t) => {
  const { where } = sample(t);
  patch(where, 1, { short: EVIL, details: `${EVIL} is the first sentence.` });
  patch(where, 3, { title: EVIL });
  fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify([{ role: "builder", job: `#3 ${EVIL}`, since: ago(10 * 60000) }]));
  patch(where, 4, { title: EVIL, doneAt: ago(60000) });
  const page = await board(t, await serve(t, where.main));
  for (const strip of ["plan", "checks", "agents"]) page.$(`[data-strip="${strip}"] summary`).click();
  page.$('[data-done-range="7d"]').click();
  await seeDone(page); // the finished rows come when Done is seen (#1175)
  type(page, page.$("input[data-search]"), "img");
  answerQuestion(page, 2, EVIL);
  await page.advance(1000);
  assert.ok(page.$$("[data-card]").length > 0 && page.$$("[data-done-item]").length > 0, "the Board is drawn");
  assert.deepEqual(page.$$("img, iframe, [onload], [onerror]"), [], "no element was made from the text");
  assert.match(words(page.$('[data-card="1"] [data-card-title]')), /<img src=x onerror=alert\(1\)>/, "it stands there as the words it is");
  assert.deepEqual(page.errors, []);
});

test("the table of controls lists the story window's controls with the addresses they use (#940)", T, () => {
  const rows = controls();
  const wanted = { "add-note": "/api/stories/<id>/note", "add-step": "/api/stories/<id>/steps", "add-picture": "/api/stories/<id>/pictures", "step-tick": "/api/stories/<id>/steps/<n>",
    edit: "/api/stories/<id>/edit", move: "/api/stories/<id>/stage", "codex-retry": "/api/state/story/<id>" };
  for (const [id, address] of Object.entries(wanted)) assert.equal(rows.find((one) => one.id === id)?.address, address, `controls.json: "${id}"`);
});
