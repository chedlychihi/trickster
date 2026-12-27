// Journey board-wheel, parts D1 and D2 (docs/specs/one-list-behaviour-parts.md, #1413): which box has the wheel, what marks it carries.
// The fake page draws no layout and no style sheet: heights are stubbed, and only the marks and values the code sets are read.
// early: the last tests read the style sheets of dashboard-src
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { drawn, boxOf, capOf } = require("../helpers/drawn-heights");
const { press, menuKey, live } = require("../helpers/board-sections-sample");

const { world, open, need, section, ago, S } = h;

const rows = (page, sel) => [...page.$$(sel)];
const fire = (page, el, type, more = {}) => el.dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), { button: 0, ...more }));
/** A person's press and click, as a browser sends them */
function tap(page, el) { fire(page, el, "pointerdown"); fire(page, el, "pointerup"); el.click(); }
/** Tab from where the focus is to `to` */
function tab(page, to) {
  const from = page.doc.activeElement;
  press(page, from, "Tab");
  fire(page, from, "focusout", { relatedTarget: to });
  to.focus();
  fire(page, to, "focusin", { relatedTarget: from });
  fire(page, to, "keyup", { key: "Tab" });
}
/** Waits for `check`; the page's size observers are told on every look */
const when = (page, check, what) => page.until(() => { page.resize(); return check(); }, 6000, what);
const settled = async (page) => { page.resize(); await page.until(() => true); };
const owns = (el) => el.hasAttribute("data-wheel-own");
const owners = (page) => rows(page, "[data-wheel-own]");
const bar = (el) => String(el.style["--bar-size"] || "");
const flip = (row) => row.querySelector("summary, [aria-expanded]");

/** `looks` stories under Needs you (five rows shown) and, with `agents`, that many under Agents (seven shown) */
async function lists(t, { looks = 7, agents = 0 } = {}) {
  const layout = drawn(t), w = world(t);
  for (let i = 0; i < looks; i += 1) w.move(w.add(`look ${i}`), "look", { branch: `feature/l${i}`, pr: 40 + i });
  const jobs = Array.from({ length: agents }, (_, i) => w.add(`Job ${i}`));
  w.agents(jobs.map((id, i) => ({ role: "builder", job: `#${id} x`, since: ago(i + 5), doingAt: ago(0), agentId: `a${id}` })));
  const page = await open(t, await w.server());
  await section(page, "needs", "[data-need]");
  const row = (at = 0) => rows(page, '[data-section="needs"] [data-need]')[at];
  const needs = () => boxOf(row());
  if (agents) await section(page, "agents", "[data-agent]");
  const agent = () => need(page, `[data-agent="${jobs[0]}"]`), others = () => boxOf(agent());
  await when(page, () => needs() && (!agents || others()), "the lists' heights");
  return { layout, page, row, needs, agent, others };
}
const resting = (page, box) => when(page, () => box().hasAttribute("data-wheel") && !owns(box()), "a resting wheel box (data-wheel)");

test("D2: a click on a row of a resting cut list opens it and gives the list the wheel; a press outside gives it back", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await resting(page, needs);
  assert.match(bar(needs()), /^[\d.]+%$/, "the painted bar of a resting list");
  const opener = flip(row()), was = opener.getAttribute("aria-expanded") ?? opener.parentElement.hasAttribute("open");
  tap(page, opener);
  await when(page, () => owns(needs()), "data-wheel-own on the clicked list");
  assert.notEqual(opener.getAttribute("aria-expanded") ?? opener.parentElement.hasAttribute("open"), was, "the click still opens the row");
  assert.equal(bar(needs()), "", "no painted bar under the real one");
  tap(page, page.doc.body);
  await when(page, () => !owns(needs()) && bar(needs()) !== "", "the wheel given back");
});

test("D2: one list has the wheel at a time; the one left gets its quiet bar again", { timeout: 120000 }, async (t) => {
  const { page, row, needs, agent, others } = await lists(t, { agents: 9 });
  await resting(page, needs);
  await resting(page, others);
  tap(page, flip(row()));
  await when(page, () => owns(needs()), "the first list marked");
  fire(page, agent(), "pointerdown");
  await when(page, () => owns(others()), "the second list marked");
  assert.equal(owners(page).length, 1);
  await when(page, () => bar(needs()) !== "", "the first list's quiet bar");
});

test("D2: in a box in a box, a press gives the inner one the wheel", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  layout.size.job = 26;
  for (let i = 0; i < 7; i += 1) {
    w.move(w.add(`check ${i}`), "building", { branch: `feature/r${i}` });
    w.check(`run-${i}`, { branch: `feature/r${i}`, lanes: Array.from({ length: 12 }, (_, n) => ({ name: `lane${n}`, status: "red", seconds: 3 })) });
  }
  const page = await open(t, await w.server());
  await section(page, "checks", "[data-check][data-open] li");
  const outer = () => boxOf(need(page, "[data-check]")), inner = () => need(page, "[data-check][data-open] .pn ul");
  await resting(page, outer);
  await resting(page, inner);
  fire(page, need(page, "[data-check][data-open] .pn li button"), "pointerdown");
  await when(page, () => owns(inner()), "the jobs' list marked");
  assert.equal(owns(outer()), false, "not the list around it");
  assert.equal(owners(page).length, 1);
});

test("D2: a script that puts the focus into a list gives it no wheel", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await resting(page, needs);
  const link = flip(row());
  link.focus();
  fire(page, link, "focusin");
  await settled(page);
  assert.equal(owns(needs()), false);
});

test("D2: Esc gives the wheel back, Tab into a list takes it and Tab out returns it; the scroll place stays", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await resting(page, needs);
  tap(page, flip(row()));
  await when(page, () => owns(needs()), "the list marked");
  needs().scrollTop = 90;
  fire(page, needs(), "scroll");
  press(page, flip(row()), "Escape");
  await when(page, () => !owns(needs()), "Esc to give the wheel back");
  assert.equal(needs().scrollTop, 90);
  page.doc.body.focus();
  page.doc.activeElement = page.doc.body;
  tab(page, flip(row(1)));
  await when(page, () => owns(needs()), "Tab into the list to take the wheel");
  tab(page, need(page, '[data-section="needs"] summary'));
  await when(page, () => !owns(needs()), "Tab out to give it back");
  assert.equal(needs().scrollTop, 90);
});

test("D2: a list that shows all it holds opens its row and takes no wheel and no bar", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t, { looks: 3 });
  tap(page, flip(row()));
  await settled(page);
  assert.equal(needs().hasAttribute("data-wheel"), false);
  assert.equal(owners(page).length, 0);
  assert.equal(bar(needs()), "");
});

test("D2: over the quick look, clicks and Esc are its own; the next Esc gives the wheel back", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await resting(page, needs);
  tap(page, flip(row()));
  await when(page, () => owns(needs()), "the list marked");
  const line = need(page, '[data-card] a[href^="/story/"]'); // a board card: outside every list
  line.focus();
  menuKey(page, line, "F10", true); // the keyboard: a right click would be a press on the list
  await page.until(() => live(page, "[data-look]"), 6000, "the quick look");
  fire(page, live(page, "[data-look]"), "pointerdown");
  await settled(page);
  assert.equal(owns(needs()), true, "a press in the quick look");
  press(page, live(page, "[data-look]"), "Escape");
  await page.until(() => !live(page, "[data-look]"), 6000, "the quick look closed");
  await settled(page);
  assert.equal(owns(needs()), true, "the Esc that closed it");
  press(page, page.doc.body, "Escape");
  await when(page, () => !owns(needs()), "the next Esc to give the wheel back");
});

test("D1: the fade's mark stays while more lies below and goes at the end of the list", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await when(page, () => needs().hasAttribute("data-more-below"), "data-more-below at rest");
  tap(page, flip(row(6))); // the wheel, without opening a row in view
  await when(page, () => needs().hasAttribute("data-more-below"), "data-more-below with the wheel");
  needs().scrollTop = needs().scrollHeight - needs().clientHeight;
  fire(page, needs(), "scroll");
  await when(page, () => !needs().hasAttribute("data-more-below"), "the mark to go at the end");
});

test("D1: a box with a fixed height ends after its last whole row that fits: a check's jobs, its lines, the stories not finished", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  Object.assign(layout.size, { job: 26, line: 20, went: 80 });
  const output = ["not ok 1 - breaks", ...Array.from({ length: 20 }, (_, n) => `  line ${n}`)].join("\n");
  w.move(w.add("check"), "building", { branch: "feature/r" });
  w.check("run", { branch: "feature/r", lanes: Array.from({ length: 12 }, (_, n) => ({ name: `lane${n}`, status: "red", seconds: 3, output })) });
  h.merged(w, "Result", 5); // without a finished story the section does not open
  for (let i = 0; i < 4; i += 1) h.unfinished(w, `Half ${i}`);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - h.HOUR) });
  page.doc.defaultView.getComputedStyle = (el) => ({ getPropertyValue: () => "", display: "block", maxHeight: capOf(el) ? `${capOf(el)}px` : "none", overflowY: capOf(el) ? "auto" : "visible" });
  await section(page, "checks", "[data-check][data-open] .lns");
  await h.openDone(page, "[data-went-open]");
  need(page, `${S} [data-went-open] [data-done-open]`).click();
  const boxes = { jobs: ["[data-check][data-open] .pn ul", 208], lines: ["[data-check][data-open] .lns", 160], "not finished": [`${S} .went-list`, 160] };
  for (const [what, [sel, height]] of Object.entries(boxes)) {
    let last;
    await when(page, () => (last = layout.heightOf(need(page, sel))) === height, `${what} to be ${height} px high`)
      .catch((error) => { throw new Error(`${error.message}; it is ${last} px`); });
  }
});

const src = path.join(ROOT, "dashboard-src");
/** [file, selector, body] of every rule of the page's style sheets */
const rules = () => fs.readdirSync(src, { recursive: true }).map((name) => String(name).replaceAll("\\", "/")).filter((name) => name.endsWith(".css") && !name.startsWith("node_modules/"))
  .flatMap((name) => [...fs.readFileSync(path.join(src, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((found) => [name, found[1].trim(), found[2]]));

test("D2: an outline is drawn only for :focus-visible, so a click never shows one", { timeout: 120000 }, () => {
  const found = rules().filter(([, selector, body]) => /(^|;)\s*outline\s*:(?!\s*(?:0|none)\b)/.test(body) && !selector.split(",").every((one) => one.includes(":focus-visible")));
  assert.deepEqual(found.map(([name, selector]) => `${name} ${selector}`), []);
});

test("D2: the painted bar's copied colour is the theme's --faint", { timeout: 120000 }, () => {
  const { faint } = /faint:\s*"#(?<faint>[0-9a-f]{6})"/i.exec(fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "tokens.js"), "utf8")).groups;
  const painted = rules().filter(([, , body]) => body.includes("var(--bar-size"));
  assert.ok(painted.length, "a rule that paints the bar with --bar-size");
  assert.ok(painted.some(([, , body]) => new RegExp(`(#|%23)${faint}`, "i").test(body)), `the painted bar in #${faint}`);
});

test("low 1413.1: the Agents list keeps its bars off the open arrow and off the last row", { timeout: 120000 }, () => {
  const own = rules().filter(([name, selector]) => name === "board/agents/agents.css" && /\.scroll|\[data-wheel/.test(selector)).map(([, , body]) => body).join(";");
  assert.deepEqual({ sideBar: /(padding(-right|-inline-end)?|margin(-right|-inline-end)|scrollbar-gutter)\s*:/.test(own), bottomBar: /(overflow-x|padding-bottom|padding|margin-bottom)\s*:/.test(own) },
    { sideBar: true, bottomBar: true });
});
