// Dashboard part 4 (docs/specs/dashboard-part4.md, "Test plan", journey 1-13 and Abuse, story #75): the story panel drawn
// by a server on port 0 (stopped by its test) over the fixture of helpers/panel4.js (its header lists the stories). The
// look is not tested here (the real run, side by side with the pictures). Rules: dashboard-part4-rules.test.js; the
// POST routes: dashboard-part4-actions.test.js; the page script: dashboard-part4-client.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const h = require("./helpers/panel4");

const { panel4, serve, ask, panelOf, storyPage, section, chipTexts, elements, first, attr, text, PANEL, CODEX, BARE, BRANCH, dayLabel } = h;
const pad = (n) => String(n).padStart(2, "0");
const ddmm = (iso) => { const d = new Date(iso); return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}`; };
const hhmm = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
async function opened(t, id = PANEL, options) {
  const where = panel4(t, options);
  const dashboard = await serve(t, where.main);
  const answer = await ask(dashboard, `/story/${id}`);
  assert.equal(answer.status, 200, `/story/${id}`);
  return { where, dashboard, page: answer.body, panel: panelOf(answer.body, id) };
}
const panelFor = async (dashboard, id) => panelOf(await storyPage(dashboard, id), id);
const MARKS = [["head", 'class="panel-head'], ["title", "<h2"], ["chips", 'data-ui="chip" data-tone'], ["stepper", "data-stepper"], ["since", "data-panel-since"], ["next", "data-panel-next"],
  ["answer", "data-asking"], ["details", "data-details"], ["done when", "data-done-when"], ["steps", "data-steps"], ["move", "data-stage-form"],
  ["pictures", "data-pictures"], ["pr", "data-pr-check"], ["hand-off", "data-handoff="], ["note", "data-note"],
  ["history", "data-history"], ["move log", "data-move-log"], ["log", "data-log"], ["technical", "data-technical"], ["estimate", "data-estimate"]];

test("1. /story/<id> draws every section in the spec's order, Estimate and Technical details folded", async (t) => {
  const { panel } = await opened(t);
  const at = MARKS.map(([, mark]) => panel.indexOf(mark));
  assert.deepEqual(MARKS.filter((_, i) => at[i] < 0).map(([name]) => name), [], "every section is drawn");
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in the spec's order");
  for (const name of ["data-estimate", "data-technical"]) assert.doesNotMatch(first(panel, `<details\\b[^>]*${name}`, "details").slice(0, 200), /^<details\b[^>]*\bopen\b/, `${name} is folded`);
  const technical = JSON.parse(text(first(first(panel, "<details\\b[^>]*data-technical", "details"), "<pre\\b", "pre")));
  assert.deepEqual(Object.keys(technical).sort(), ["link", "resolution", "touchedAt"]);
  assert.match(text(first(panel, "<details\\b[^>]*data-estimate", "details")), /^Estimate · \d+ min\b[\s\S]*\d+ min \(\d+-\d+\)/);
});

test("2. Head: the id pill in its stage's colours, kind and size, Edit, Copy link, the Close link; changed by you; the aside holds data-updated", async (t) => {
  const { where, dashboard, panel, page } = await opened(t);
  const head = first(panel, '<div\\b[^>]*class="panel-head', "div");
  assert.match(head, /#27/);
  assert.match(head, /--stage-building-soft/);
  assert.match(head, /--stage-building-ink/);
  assert.match(text(first(panel, "<p\\b[^>]*data-panel-kind", "p")), /^feature · M/i);
  assert.match(head, /<[^>]*\bdata-story-edit\b[^>]*>\s*Edit/);
  assert.match(head, /<[^>]*\bdata-copy-link\b[^>]*>\s*Copy link/);
  assert.equal(attr(first(head, '<a\\b[^>]*data-panel-close', "a"), "href"), "/");
  assert.match(text(first(panel, "<h2\\b", "h2")), /^Panel story changed by you$/);
  assert.equal(attr(first(page, "<aside\\b[^>]*data-story-panel", "aside"), "data-updated"), where.item(PANEL).updatedAt);
  assert.doesNotMatch(text(first(await panelFor(dashboard, 4), "<h2\\b", "h2")), /changed by you/);
});

test("3. Chips: estimate first with its title, branch, PR, milestone, tag, agent, Sub-story link, the stalled chip; a missing value is no chip", async (t) => {
  const { dashboard, panel } = await opened(t);
  const chips = chipTexts(panel);
  assert.ok(chips.length, "the chips row: data-ui chip elements");
  assert.match(chips[0], /title="Estimate \d+-\d+ min/);
  assert.match(text(chips[0]), /^~\d+ min$/);
  assert.deepEqual(chips.slice(1).map(text), [BRANCH, "PR #41", "v1", "ui", "tester · Read panel.js", "#2 Search", "Over its estimate"]);
  assert.equal(attr(chips.at(-2), "href"), "/story/2");
  const bare = chipTexts(await panelFor(dashboard, 4)).map(text);
  assert.ok(bare.every((chip) => !/PR #|feature\//.test(chip)), `no branch or PR chip: ${bare}`);
  assert.deepEqual(bare.slice(1), ["v1", "ui", "#1 Checkout"]);
});

test("4. Stepper: every configured stage with the extension in place, done / now / to-come, times, and the hold line", async (t) => {
  const { dashboard, panel } = await opened(t);
  const stepper = first(panel, "<ol\\b[^>]*data-stepper", "ol");
  const cells = elements(stepper, "<li\\b", "li");
  assert.deepEqual(cells.map((cell) => attr(cell, "data-step")), ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge", "ext-sign-off", "done"]);
  assert.deepEqual(cells.map((cell) => attr(cell, "data-state")), ["done", "done", "done", "done", "now", "todo", "todo", "todo", "todo", "todo"]);
  assert.match(text(cells[4]), /\d\d:\d\d$/, "the current step shows when it was reached");
  assert.match(text(cells[3]), /\d\d:\d\d$/, "a reached step shows its time");
  assert.match(attr(cells[3], "title"), /took \d+ d/, "how long it took stays on hover");
  const held = await panelFor(dashboard, 15);
  assert.match(text(held), /On hold · since \d/);
  assert.doesNotMatch(first(held, "<ol\\b[^>]*data-stepper", "ol"), /data-state="now"/);
});

// #874 (docs/specs/workflow-map.md value 2): the Next line says what `trickster next` says (the workflow map), no longer the needs text, the agent or the stage hint
test("5. Next line per case: the workflow map's line (needs you, an agent, a stage), Done with its trail; the Answer box only with needs text", async (t) => {
  const { where, dashboard, panel } = await opened(t);
  const W = require("./helpers/workflow-map");
  const next = async (id) => text(first(await panelFor(dashboard, id), "<p\\b[^>]*data-panel-next", "p"));
  const said = (id) => { const line = W.lineOf(where, id); return line.charAt(0).toUpperCase() + line.slice(1); };
  assert.equal(text(first(panel, "<p\\b[^>]*data-panel-next", "p")), said(PANEL));
  assert.equal(await next(6), said(6));
  assert.equal(await next(4), said(4));
  assert.match(await next(16), /^Done \d[\s\S]*PR #33/);
  const asking = first(panel, "<div\\b[^>]*data-asking", "div");
  assert.match(text(asking), /Which colour for the pill\? The second line/);
  assert.match(asking, /<textarea\b[^>]*maxlength="2000"/);
  assert.match(asking, /placeholder="Your answer"/);
  assert.match(text(asking), /Send answer/);
  assert.doesNotMatch(await panelFor(dashboard, 4), /data-asking/);
});

test("6. Done when: its lines unticked; a To-do story without one: the amber line and Add; none drawn elsewhere", async (t) => {
  const { dashboard, panel } = await opened(t);
  const done = section(panel, "<section\\b[^>]*data-done-when");
  assert.match(text(done), /^Done when\b/);
  for (const line of ["The panel draws every section", "Each action has its toast", "Nothing typed is lost"]) assert.match(text(done), new RegExp(`□ ${line}`));
  const bare = section(await panelFor(dashboard, BARE), "<section\\b[^>]*data-done-when");
  assert.match(text(bare), /No Done when yet: it can't leave To do without one\./);
  assert.match(bare, /<button\b[^>]*>\s*Add\s*<\/button>/);
  assert.doesNotMatch(await panelFor(dashboard, CODEX), /data-done-when/);
});

test("7. Steps: 2/3, resolved steps without a box and their trail, done by, the add input; 10 open steps disable it (#313)", { timeout: 120000 }, async (t) => {
  const { where, dashboard, panel } = await opened(t);
  const steps = section(panel, "<section\\b[^>]*data-steps");
  assert.match(text(first(steps, "<h3\\b", "h3")), /^Steps · 2\/3$/);
  const row = (n) => first(steps, `<label\\b[^>]*data-step="${n}"`, "label");
  for (const n of [1, 2, 5]) assert.match(row(n), /data-step-tick/, `step ${n} has its box`);
  for (const n of [3, 4]) assert.doesNotMatch(row(n), /data-step-tick/, `step ${n} is resolved: no box`);
  assert.match(text(row(3)), /won't do/);
  assert.match(text(row(4)), /parked until 2099-02-03/);
  assert.match(text(row(2)), new RegExp(`done by you · ${ddmm(where.item(PANEL).steps[1].doneAt)}`));
  assert.match(text(row(5)), /more/, "details folded under more");
  assert.match(steps, /<input\b[^>]*placeholder="Add a step"[^>]*>/);
  assert.match(steps, /maxlength="2000"/);
  where.patch(BARE, { steps: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, text: `Step ${i + 1}`, done: false })), nextStep: 11 });
  const full = section(await panelFor(dashboard, BARE), "<section\\b[^>]*data-steps");
  assert.match(full, /<input\b(?=[^>]*placeholder="Add a step")(?=[^>]*\bdisabled\b)(?=[^>]*title="[^"]*(?:split|park)[^"]*")[^>]*>/);
});

test("8. Move log: Created → To do first, From → To labels, by, the fact that moved it; the Move form stays (Spec is no stage; no fixture can hold a Spec row)", async (t) => {
  const { where, dashboard, panel } = await opened(t);
  const log = section(panel, "<section\\b[^>]*data-move-log");
  const words = text(log);
  const order = ["Created → To do", "To do → Tests", "tests-written", "Tests → Building", "Building → Checks", "Checks → Building"];
  const at = order.map((one) => words.indexOf(one));
  assert.ok(at.every((i) => i >= 0), `rows: ${words}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  const last = where.item(PANEL).history.at(-1);
  assert.match(words, new RegExp(`Checks → Building\\W+you\\W+${dayLabel(Date.parse(last.at))}, ${hhmm(last.at)}`));
  assert.doesNotMatch(log, /data-stage-undo/, "the last-move button is gone (#438 Fix 7)");
  assert.match(panel, /data-stage-form/, "the Move form stays");
  for (const id of [4, 5, 13, CODEX, BARE]) assert.doesNotMatch(await panelFor(dashboard, id), /data-stage-undo/, `#${id}: no Undo last move`);
});

test("9. Log: grouped by stage, newest group first, the current open; the tie; each kind's badge; the folded rest; text chips", async (t) => {
  const { panel } = await opened(t);
  const log = section(panel, "<section\\b[^>]*data-log");
  assert.match(text(first(log, "<h3\\b", "h3")), /^Log · 7$/);
  const groups = elements(log, '<details\\b[^>]*class="[^"]*\\blog-group', "details");
  assert.deepEqual(groups.map((group) => /(Building|Checks|Tests|Spec)/.exec(text(first(group, "<summary\\b", "summary")))?.[1]), ["Building", "Checks", "Tests"]);
  assert.match(text(first(groups[0], "<summary\\b", "summary")), /Building · 2 entries · \d\d-\d\d · now/);
  assert.match(groups[0].slice(0, groups[0].indexOf(">")), /\bopen\b/);
  assert.doesNotMatch(groups[1].slice(0, groups[1].indexOf(">")), /\bopen\b/);
  assert.match(text(groups[2]), /Tests at the stage's own time/, "an entry at a stage's own at is that stage's");
  assert.match(text(first(groups[2], "<summary\\b", "summary")), /Tests · 3 entries/);
  for (const kind of ["decision", "report", "note", "later", "moved-in"]) assert.match(text(log), new RegExp(`\\b${kind}\\b`), kind);
  const inner = elements(groups[2].slice(groups[2].indexOf(">")), "<details\\b", "details");
  assert.ok(inner.some((one) => /the folded rest/.test(one)), "the rest of an entry folded");
  assert.match(log, /<a\b[^>]*href="https:\/\/example\.com\/x"/);
  assert.match(log, /<(a|code)\b[^>]*>PR #41<\/(a|code)>/);
  assert.match(log, /<a\b[^>]*href="\/story\/6"[^>]*>#6<\/a>/);
  assert.match(log, new RegExp(`<code\\b[^>]*>${BRANCH}</code>`));
});

test("10. Hand-off: Submitted with the DONE line and no Start; the Codex card With Codex with Start; Show prompt holds the card", async (t) => {
  const { dashboard, panel } = await opened(t);
  const card = first(panel, `<section\\b[^>]*data-handoff="${PANEL}"`, "section");
  assert.match(text(card), /Hand-off card · for a builder/);
  assert.match(text(card), /Submitted/);
  assert.match(text(card), new RegExp(`DONE · ${BRANCH} · tests 163/163 · \\d\\d-\\d\\d \\d\\d:\\d\\d`));
  assert.match(first(card, "<details\\b", "details"), /Show prompt[\s\S]*<pre\b[^>]*>[\s\S]*The panel card text/);
  assert.match(text(card), /\bCopy\b/);
  assert.doesNotMatch(text(card), /\bStart\b/);
  const codex = first(await panelFor(dashboard, CODEX), `<section\\b[^>]*data-handoff="${CODEX}"`, "section");
  assert.match(text(codex), /for Codex/);
  assert.match(text(codex), /With Codex/);
  assert.match(text(codex), /\bStart\b/);
  assert.match(text(codex), /No result yet: copy the card to start it/);
});

test("11. PR + last check: the PR's state, the lane cells, the Log link; No check yet; neither: not drawn", async (t) => {
  const { dashboard, panel } = await opened(t);
  const pr = section(panel, "<section\\b[^>]*data-pr-check");
  assert.match(text(pr), /PR #41\b[\s\S]*\bopen\b/);
  assert.match(text(pr), /Last check · running now/);
  for (const lane of ["unit", "docs"]) assert.match(text(pr), new RegExp(`\\b${lane}\\b`));
  assert.match(pr, /<a\b[^>]*href="\/runs\/5000-panel[^"]*"[^>]*>\s*Log\s*<\/a>/);
  assert.match(text(section(await panelFor(dashboard, 9), "<section\\b[^>]*data-pr-check")), /PR #40[\s\S]*No check yet/);
  assert.doesNotMatch(await panelFor(dashboard, 4), /data-pr-check/);
});

test("12. Pictures: Before, the label, the picture route, the dialog; none: No pictures yet. Note: saved and empty", async (t) => {
  const { where, dashboard, panel } = await opened(t);
  const pictures = section(panel, "<section\\b[^>]*data-pictures");
  assert.match(text(first(pictures, "<h3\\b", "h3")), /^Pictures · 2$/);
  assert.match(text(pictures), /Before[\s\S]*Mockup/);
  for (const file of where.pictures) assert.match(pictures, new RegExp(`src="/api/pictures/${path.basename(file).replace(".", "\\.")}"`));
  assert.doesNotMatch(pictures, /src="[^"]*[\\:]/, "never a file path");
  assert.match(await storyPage(dashboard, PANEL), /<dialog\b[^>]*data-picture-dialog/);
  const bare = await panelFor(dashboard, 4);
  assert.match(text(section(bare, "<section\\b[^>]*data-pictures")), /No pictures yet/);
  const note = section(panel, "<section\\b[^>]*data-note");
  assert.match(text(note), /Your note · saved \d+ \w{3}, \d\d:\d\d[\s\S]*Check the colours[\s\S]*Edit[\s\S]*Clear/);
  const empty = section(bare, "<section\\b[^>]*data-note");
  assert.match(empty, /<textarea\b(?=[^>]*placeholder="A note for the agent on this story")(?=[^>]*maxlength="2000")[^>]*>/);
  assert.match(text(empty), /Save note/);
});

test("13. Edit dialog: each field with its value, the PR disabled by its fact, the main-story menu's in-flight counts and no disabled option", async (t) => {
  const { page } = await opened(t);
  const dialog = first(page, "<dialog\\b[^>]*data-edit", "dialog");
  const words = text(dialog);
  const labels = ["Edit #27", "Title", "Details", "Done when", "Needs", "Kind", "Size", "Milestone", "Main story", "PR", "Branch"];
  const at = labels.map((one) => words.indexOf(one));
  assert.ok(at.every((i) => i >= 0), `labels: ${words.slice(0, 300)}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.match(dialog, /value="Panel story"/);
  assert.match(dialog, /<textarea\b[^>]*>The panel draws every section\nEach action has its toast\nNothing typed is lost<\/textarea>/);
  assert.match(dialog, /<textarea\b(?=[^>]*name="needs")(?=[^>]*rows="2")[^>]*>Which colour for the pill\?\nThe second line<\/textarea>/, "Needs you keeps its lines");
  assert.match(dialog, /<option\b[^>]*value="feature"[^>]*selected|<option\b[^>]*selected[^>]*value="feature"/);
  assert.match(dialog, /<option\b[^>]*value="M"[^>]*selected|<option\b[^>]*selected[^>]*value="M"/);
  assert.match(dialog, /<datalist\b[\s\S]*value="v1"/);
  assert.match(dialog, /<input\b(?=[^>]*name="pr")(?=[^>]*value="41")(?![^>]*\bdisabled\b)[^>]*>/, "the PR field shows its number; no fact gate any more (#438 Fix 7)");
  assert.match(dialog, new RegExp(`value="${BRANCH}"`));
  assert.match(dialog, /<option\b(?![^>]*\bdisabled\b)[^>]*>#1 Checkout[^<]*\d+\/\d+ in flight/, "planned stories are uncapped (#313 part 5): no main is disabled");
  assert.match(dialog, /<option\b(?=[^>]*value="2")(?=[^>]*\bselected\b)[^>]*>#2 Search/);
  assert.match(words, /Cancel[\s\S]*Save/, "Cancel left, Save right (dashboard-components.md part 10)");
  assert.doesNotMatch(dialog, /name="stage"|Delete/);
});

test("Abuse: hostile title, needs, step, log, note, card, branch and picture label come back escaped; javascript: is never a link", async (t) => {
  const where = panel4(t);
  const bad = '"><b>x</b><script>alert(1)</script>';
  const item = where.item(PANEL);
  where.patch(PANEL, { title: `T ${bad}`, needs: `N ${bad}`, note: { text: `Note ${bad}`, at: item.note.at }, link: { ...item.link, branch: `feature/a-27-${bad}` },
    steps: item.steps.map((step) => (step.id === 5 ? { ...step, text: `S ${bad}` } : step)), log: [...item.log, { at: new Date().toISOString(), by: "you", kind: "note", text: `L ${bad}` }],
    pictures: [item.pictures[0], { ...item.pictures[1], label: `P ${bad}` }] });
  h.lib("story", "cards.js").saveCard(where.dir, PANEL, `## Problem\nC ${bad}`, { for: "builder" });
  const dashboard = await serve(t, where.main);
  const page = await storyPage(dashboard, PANEL);
  assert.doesNotMatch(page, /<script>alert/);
  assert.doesNotMatch(page, /"><b>x/);
  for (const word of ["T ", "N ", "Note ", "S ", "L ", "P ", "C "]) assert.ok(page.includes(`${word}&quot;&gt;&lt;b&gt;x`), `${word.trim()} shown as text`);
  assert.match(first(page, "<dialog\\b[^>]*data-edit", "dialog"), /<input\b(?=[^>]*name="title")(?=[^>]*value="T &quot;&gt;&lt;b&gt;x&lt;\/b&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;")[^>]*>/);
  assert.doesNotMatch(page, /href="\s*javascript:/i);
});
