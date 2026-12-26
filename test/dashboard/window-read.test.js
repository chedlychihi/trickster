// Journey window-read (docs/specs/story-window-checks-tests.md, "window-read" and "A finished story's spec"; values 4, 5, 8 and 9, #1186).
// Parts B and D. Hooks: test/helpers/story-window-checks.js.
const H = require("../helpers/story-window-checks");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { world, github, ago, words, windowOf, part, parts, text, shown, tab, ask, json, open, keyed } = H;
const DETAILS = "The <b>bold</b> raw.\n\n<!-- a template comment -->\n\n| Name | Value |\n|---|---|\n| cart | `12` |\n\n- first\n- **second**\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1)) and [good](https://example.com/spec)";

/** Formatted text in `box`: a table and a list; HTML stays text; only an https link is a link */
function formatted(box, page) {
  assert.ok(box.querySelector("table th") && box.querySelector("table td code"), "a table");
  assert.ok(box.querySelector("ul li") && box.querySelector("strong, b"), "a list and bold");
  assert.ok(!box.querySelector("script"));
  assert.ok(box.textContent.includes("<script>alert(1)</script>"), "HTML stays text");
  assert.ok(!box.textContent.includes("template comment"), "a template comment is left out");
  assert.deepEqual([...box.querySelectorAll("a")].map((a) => a.getAttribute("href")), ["https://example.com/spec"]);
}

test("part B: the builders' notes are formatted: a table and a list, HTML as text, no javascript link", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Formatted", { details: DETAILS });
  const page = await windowOf(t, await w.server(), id);
  const box = await shown(page, "[data-win-details]", "the rows [data-win-details]");
  const notes = () => [...box.querySelectorAll("[role=button]")].find((el) => words(el) === "Notes for the builders");
  await page.until(notes, 6000, "the line 'Notes for the builders'");
  assert.ok(!box.querySelector("table"), "tables and lists stand under the notes, not in the rows");
  notes().click();
  await page.until(() => box.querySelector("table"), 6000, "the table");
  formatted(box, page);
});

test("part B: the stories put into one are rows that open in place, an old 'Merged from' block too, which leaves the details", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Host", { details: "Own words.\n\nMerged from #90: Old wish\nThe old wish text" });
  const put = ["First put", "Second put"].map((title) => {
    const one = w.add(title, { details: `Text of ${title}` });
    w.patch(one, { doneAt: ago(30), resolution: { kind: "put into", to: id, by: "you", at: ago(30) } });
    return one;
  });
  const page = await windowOf(t, await w.server(), id);
  await shown(page, "[data-other]", "From other stories [data-other]");
  assert.deepEqual(parts(page, "[data-other]").map((el) => el.getAttribute("data-other")).sort(), [...put, 90].map(String).sort());
  assert.doesNotMatch(text(page, "[data-win-details]"), /Old wish/);
  assert.match(text(page, "[data-win-details]"), /Own words/);
  const row = part(page, `[data-other="${put[0]}"]`);
  row.querySelector("[aria-expanded]").click();
  await page.until(() => words(part(page, `[data-other="${put[0]}"]`)).includes("Text of First put"), 6000, "its text in place");
});

test("part B: the Story tab has one large picture, then the other stories, the last check as one row that opens it, and the note", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("All sections");
  const other = w.add("Put here");
  w.patch(other, { doneAt: ago(30), resolution: { kind: "put into", to: id, by: "you", at: ago(30) } });
  w.move(id, "building", { branch: "feature/all" });
  w.write("pictures/a.png", "x");
  w.write("pictures/b.png", "x");
  w.patch(id, { note: { text: "Keep the tax apart", by: "you", at: ago(1) }, pictures: [{ path: "a.png", label: "old", at: ago(60) }, { path: "b.png", label: "new", at: ago(5) }] });
  w.check("9000-last", { branch: "feature/all", story: id, sha: w.branch("feature/all"), lanes: [{ name: "unit", status: "green", seconds: 3 }] });
  const page = await windowOf(t, await w.server(), id);
  await shown(page, "[data-win-last-check]", "the last check row [data-win-last-check]");
  const names = ["data-win-details", "data-picture", "data-other", "data-win-last-check", "data-win-notes"];
  const sections = parts(page, names.map((name) => `[${name}]`).join(", "));
  const found = names.map((name) => sections.findIndex((el) => el.hasAttribute(name)));
  assert.ok(found.every((at) => at >= 0), `all sections: ${found}`);
  assert.deepEqual(found, [...found].sort((a, b) => a - b), "in the order of the spec");
  assert.equal(parts(page, "[data-picture] img").filter((el) => !el.closest("[data-off]")).length, 1, "one large picture in view");
  const check = part(page, "[data-win-last-check]");
  assert.ok(check.querySelector('a[href="/checks?run=9000-last"], a[href="/runs/9000-last"]'), "it opens the check");
});

/** A story in Building whose facts name the spec */
function specced(w, title, branch, name, fact = "spec-agreed") {
  const id = w.add(title);
  w.move(id, "building", { branch });
  if (fact) w.fact(id, fact, { spec: `docs/specs/${name}` });
  return id;
}
/** Commits `body` as docs/specs/<name> on a new or the named branch, then back to main */
function onBranch(w, branch, name, body) {
  const exists = String(w.git("branch", "--list", branch)).trim();
  w.git("checkout", "-q", ...(exists ? [branch] : ["-b", branch]));
  fs.mkdirSync(path.join(w.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(w.main, "docs", "specs", name), body);
  w.git("add", "docs/specs");
  w.git("commit", "-qm", "spec");
  w.git("checkout", "-q", "main");
}
const specRead = (dashboard, name, id) => ask(dashboard, `/api/reports/spec/${encodeURIComponent(name)}?text&story=${id}`);

test("part D: a spec is read from the story's branch, also after it changed there; a name outside docs/specs or a branch with '..' is 404", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = specced(w, "Branch spec", "feature/spec", "branch-only.md");
  const bad = specced(w, "Bad branch", "feature/../main", "branch-only.md");
  onBranch(w, "feature/spec", "branch-only.md", "# First text\n");
  const dashboard = await w.server();
  const first = await specRead(dashboard, "branch-only.md", id);
  assert.equal(first.status, 200, "the spec of the branch");
  assert.match(json(first).text, /First text/);
  onBranch(w, "feature/spec", "branch-only.md", "# Second text\n");
  assert.match(json(await specRead(dashboard, "branch-only.md", id)).text, /Second text/);
  for (const name of ["../../README.md", "..\\x.md", "sub/x.md"]) assert.equal((await specRead(dashboard, name, id)).status, 404, name);
  assert.equal((await specRead(dashboard, "branch-only.md", bad)).status, 404, "another branch name with ..");
  assert.equal((await ask(dashboard, `/api/reports/spec/branch-only.md?text&story=${id}&branch=main`)).status, 200, "the branch comes from the story");
});

test("part D: a spec on no branch says 'not on main yet' with 'Open on GitHub'", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = specced(w, "Nowhere", "feature/nowhere", "nowhere.md");
  github(t, w, []);
  const page = await windowOf(t, await w.server(), id);
  await tab(page, "docs");
  (await shown(page, '[data-doc-row][data-kind="spec"] [data-doc-open]', "the spec row")).click();
  await page.until(() => /not on main yet/i.test(words(page.$("[data-reader]"))), 6000, "not on main yet");
  assert.match(words(page.$("[data-reader]")), /Open on GitHub/);
});

test("part D: the documents list titles with state and time, counts them, shows branch and pull request, and the reader takes the window", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = specced(w, "Documented", "feature/docs", "documented.md");
  w.patch(id, { link: { branch: "feature/docs", pr: 77 } });
  w.doc("docs/specs/documented.md");
  fs.writeFileSync(path.join(w.main, "docs", "specs", "documented.md"), `# The spec\n\nFeature: one thing.\nGoal: another.\n\n| Name | Value |\n|---|---|\n| a | b |\n`);
  w.doc(`.trickster/handoffs/${id}-card-reviewer.md`);
  w.doc(`.trickster/handoffs/${id}-builder.md`);
  fs.writeFileSync(path.join(w.main, ".trickster", "handoffs", `${id}-builder.md`), "# Built\n\nBuilt the panel. Nothing else.\n");
  w.doc(`.trickster/handoffs/${id}-test-writer.md`);
  fs.writeFileSync(path.join(w.main, ".trickster", "handoffs", `${id}-test-writer.md`), "");
  w.fact(id, "verdict", { role: "card-reviewer", verdict: "CHANGES", sha: "a".repeat(40) });
  const page = await windowOf(t, await w.server(), id);
  await tab(page, "docs");
  await shown(page, "[data-doc-row]", "document rows [data-doc-row]");
  const rows = parts(page, "[data-doc-row]");
  assert.equal(rows.length, 4);
  assert.match(words(part(page, '[data-tab="docs"]')), /4/);
  const of = (word) => words(rows.find((el) => el.getAttribute("data-kind") === word || words(el).includes(word)));
  assert.match(of("review"), /changes/i);
  assert.match(words(rows.find((el) => /built/i.test(words(el)))), /Built the panel\./);
  assert.doesNotMatch(words(rows.find((el) => /test-writer/i.test(words(el)))), /approved|changes|agreed/i);
  assert.match(of("spec"), /agreed/i);
  assert.match(of("spec"), /today, \d\d:\d\d/);
  assert.match(text(page), /feature\/docs/);
  assert.match(text(page), /#77/);
  rows.find((el) => el.getAttribute("data-kind") === "spec").querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-reader] [data-doc-text] table"), 6000, "the formatted spec in the reader");
  assert.deepEqual(page.$$("[data-reader] [data-doc-text] p > strong").map(words), ["Feature:", "Goal:"]);
  page.$("[data-reader] [data-doc-close]").click();
  await page.until(() => !page.$("[data-reader]") && part(page, "[data-doc-row]"), 6000, "back to the list");
});

test("part D: a finished story without a spec fact shows the spec its text names; one that names none shows none", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const named = w.add("Named", { details: "See docs/specs/old-one.md" }), bare = w.add("Bare");
  w.doc("docs/specs/old-one.md");
  for (const id of [named, bare]) w.finish(id);
  const dashboard = await w.server();
  const page = await windowOf(t, dashboard, named);
  await tab(page, "docs");
  await shown(page, '[data-doc-row][data-kind="spec"]', "the spec row of a finished story");
  page.close();
  const other = await windowOf(t, dashboard, bare);
  await tab(other, "docs");
  await other.until(() => part(other, '[role="tabpanel"]'), 6000, "the tab");
  assert.ok(!part(other, '[data-doc-row][data-kind="spec"]'));
  assert.equal(json(await ask(dashboard, `/api/state/story/${named}`)).documents?.length, 1);
});

test("part D: a report opened from the board is the reader without a story head; #<id> opens a known story, an unknown one is text; the arrow closes it", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Known story");
  w.doc("session-reports/night-report.md");
  fs.writeFileSync(path.join(w.main, "session-reports", "night-report.md"), `# Night\n\nDone: #${id} and #999.\n`);
  const page = await open(t, await w.server(), { storage: keyed() });
  const section = () => page.$('[data-section="agents"]');
  await page.until(section, 6000, "Reports");
  if (!section().hasAttribute("open")) section().querySelector("summary").click();
  await page.until(() => page.$("[data-doc-open]"), 6000, "the report row");
  page.$("[data-doc-open]").click();
  await page.until(() => page.$("[data-reader] [data-doc-text]")?.textContent.includes("Done:"), 6000, "the reader [data-reader]");
  assert.ok(!page.$("[data-reader] [data-win-title]"), "no story head");
  assert.ok(page.$(`[data-reader] a[href="/story/${id}"]`), "a known story is a link");
  assert.ok(!page.$('[data-reader] a[href="/story/999"]'));
  assert.ok(page.$("[data-reader] [data-doc-text]").textContent.includes("#999"));
  page.$("[data-reader] [data-doc-close]").click();
  await page.until(() => !page.$("[data-reader]"), 6000, "closed");
});

/** A pointer event under both spellings: a page registers one of them, the one its element knows */
function pointer(page, el, type, clientX, timeStamp) {
  for (const name of [type, type.replace(/^pointer(.)/, (_, c) => `Pointer${c.toUpperCase()}`)]) {
    el.dispatchEvent(Object.assign(new page.doc.defaultView.Event(name, { bubbles: true, cancelable: true }), { clientX, button: 0, pointerId: 1, timeStamp }));
  }
}
const press = (page, el, key) => el.dispatchEvent(Object.assign(new page.doc.defaultView.Event("keydown", { bubbles: true, cancelable: true }), { key }));

test("part G: three pictures move by arrow keys and a swipe; a click opens the picture window, Esc closes it and the story stays", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Three pictures");
  for (const name of ["a", "b", "c"]) w.write(`pictures/${name}.png`, "x");
  w.patch(id, { pictures: [["a", 60], ["b", 30], ["c", 5]].map(([name, age]) => ({ path: `${name}.png`, label: `${name} drawing`, at: ago(age) })) });
  const page = await windowOf(t, await w.server(), id);
  await shown(page, "[data-picture] img", "the picture");
  const img = () => parts(page, "[data-picture] img").find((el) => !el.closest("[data-off]"));
  const at = (n) => page.until(() => new RegExp(`${n} of 3`).test(text(page)), 6000, `picture ${n} of 3`);
  await at(1);
  press(page, img(), "ArrowRight");
  await at(2);
  const swiped = img();
  for (let el = swiped; el?.nodeType === 1; el = el.parentNode) el.offsetWidth = 600;
  pointer(page, swiped, "pointerdown", 500, 0);
  pointer(page, swiped, "pointermove", 100, 100);
  pointer(page, swiped, "pointerup", 100, 200);
  await at(3);
  pointer(page, img(), "pointerdown", 100, 300); // a fresh press: the swipe's end is not the click
  img().click();
  const over = () => page.$("[data-picture-window]");
  await page.until(over, 6000, "the picture window");
  assert.match(words(over()), /3 of 3/);
  press(page, over(), "Escape");
  await page.until(() => !over(), 6000, "the picture window closed");
  assert.ok(page.$(`[data-story-window="${id}"]`), "the story stays open");
});
