// Board redesign, #342 fix round (docs/specs/board-redesign.md "Cards", "Board" header): the served Board's cards and header over the
// board3 fixture. Contract: card chips `[data-agent-chip]`, `.kind-chip`, `[data-main-label]`, `[data-route-chip]`; the title
// `.card-title` is the short title with the full one in its `title`; the header's `[data-last-run]` link to /runs; the Board has no
// rail (`[data-rail]`); an agent's last file or command is cut by `briefOf` (html.js), never a raw command or path; a card's PR
// chip shows only while its PR is in the open-PR read.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tagsOf } = require("./helpers/ui-tags");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, stamp, lib } = require("./helpers/board3");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
// #406 part 5: the kind chip is a ui chip whose data-tone is kind-<feature|fix|docs|other>
const kindChipOf = (card) => { const chip = byAttr(card, "data-ui", "chip").find((one) => /^kind-/.test(attr(one, "data-tone") || "")); assert.ok(chip, "the card has a kind chip"); return chip; };
const cardOf = (page, id) => oneByAttr(page, "data-story", id);
const writeAgents = (where, agents) => fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify(agents));

test("card labels: Feature accent, Fix and Chore neutral (never red), an extension kind its own neutral chip, kind other shown as Docs; the main story's label is its short title, the full name in title", async (t) => {
  const where = board3(t, { config: { extensions: [{ kind: "kind", name: "screens", like: "fix" }] } });
  where.patch(13, { kind: "screens" });
  const main = where.store.change((list) => lib("story", "mains.js").mainStory(list, "add", ["B. Dashboard parity"], { config: where.store.config, by: "you" })).item.id;
  const child = where.add({ title: "Board header", kind: "feature", parent: main });
  const part = where.add({ title: "Board header part", kind: "other" });
  where.patch(part, { parent: child }); // raw: the CLI refuses two levels, a list a part came from may hold one
  const page = await get(await serve(t, where.main));
  const chip = (id) => kindChipOf(cardOf(page, id));
  const style = (one) => attr(one, "data-tone");
  assert.equal(text(chip(13)), "Screens", "an extension kind shows its name");
  assert.equal(style(chip(13)), style(chip(7)), "and looks like Fix and Chore");
  assert.equal(text(chip(part)), "Docs", "kind other shows as Docs");
  assert.doesNotMatch(page, />Other</);
  assert.equal(style(chip(7)), style(chip(12)), "Fix and Chore share the neutral look");
  assert.doesNotMatch(style(chip(7)), /red|kind-fix/);
  assert.deepEqual([4, 7, part].map((id) => style(chip(id))), ["kind-feature", "kind-other", "kind-docs"], "Feature has the accent, Fix neutral, Docs its own");
  const label = oneByAttr(cardOf(page, child), "data-main-label");
  assert.equal(text(label), "Dashboard parity", "the main story's short title: no letter, no id");
  assert.equal(attr(label, "title"), "B. Dashboard parity");
  assert.equal(text(oneByAttr(cardOf(page, part), "data-main-label")), "Dashboard parity", "a part shows its top main story too");
});

test("chips: a Next card carries the kind, the main story and the route chip, and the agent chip while an agent runs on it", async (t) => {
  const where = board3(t);
  where.patch(4, { route: { path: "risky", by: "auto", why: "risky: x" } });
  writeAgents(where, [{ role: "builder", job: "#4 Cart total", since: stamp(5 * 60000), doing: "Edit scripts/cart.js" }]);
  const card = cardOf(await get(await serve(t, where.main)), 4);
  assert.doesNotMatch(card, /sr-only/, "the kind chip is drawn, not hidden for screen readers");
  assert.equal(text(kindChipOf(card)), "Feature");
  assert.equal(text(oneByAttr(card, "data-main-label")), "Checkout");
  assert.equal(text(oneByAttr(card, "data-route-chip")), "risky");
  assert.equal(text(oneByAttr(card, "data-agent-chip")), "builder");
});

test("chips: a Checks card has the main story chip first, then the kind; its running agent is in the foot, not among the chips; no route chip when the story has no route", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const card = cardOf(page, 7);
  assert.equal(text(oneByAttr(card, "data-agent-chip")), "reviewer", "the agent running on #7");
  assert.equal(text(kindChipOf(card)), "Fix");
  assert.equal(text(oneByAttr(card, "data-main-label")), "Search");
  assert.equal(byAttr(card, "data-route-chip").length, 0);
  // rewritten for #355 (docs/specs/board-redesign-part2.md "Cards"): main chip, kind, route; the agent chip is in [data-card-foot]
  assert.ok(card.indexOf("data-main-label") < card.indexOf('data-tone="kind-'), "main story, then kind");
  assert.ok(oneByAttr(card, "data-card-foot").includes("data-agent-chip"), "the agent chip is in the foot");
  assert.equal(byAttr(cardOf(page, 5), "data-agent-chip").length, 0, "no agent on #5: no chip");
});

test("short title: the text before the first colon, else the first ~40 characters on a word boundary; the full title in the tooltip, on Next rows and rich cards", async (t) => {
  const where = board3(t);
  const colon = "Dashboard shows dead checks as running: a run counts as running only while its pid is alive";
  const plain = "Make the Board columns take the freed width when the rail is gone for good now";
  where.patch(4, { title: colon });
  where.patch(7, { title: colon });
  where.patch(5, { title: plain });
  const page = await get(await serve(t, where.main));
  const title = (id) => oneByAttr(cardOf(page, id), "class", "card-title");
  for (const id of [4, 7]) {
    assert.equal(text(title(id)), "Dashboard shows dead checks as running", `#${id} up to the colon`);
    assert.equal(attr(title(id), "title"), colon, `#${id} full title in the tooltip`);
  }
  const shown = text(title(5));
  assert.ok(shown.endsWith("…") && shown.length <= 41, `cut with an ellipsis: ${shown}`);
  assert.ok(plain.startsWith(shown.slice(0, -1)) && plain[shown.length - 1] === " ", `on a word boundary: ${shown}`);
  assert.equal(attr(title(5), "title"), plain);
  assert.equal(text(title(6)), "Search box", "a short title is shown whole");
});

test("header: the Last run line names the newest finished run's story, its result and age, and links to Runs; none without a finished run", async (t) => {
  const middle = oneByAttr(await get(await serve(t, board3(t).main)), "data-zone", "middle");
  const line = oneByAttr(middle, "data-last-run");
  assert.match(text(line), /^Last run: #7 Filters unit failed 1 min ago/);
  assert.equal(attr(line, "href"), "/runs");
  assert.equal(attr(tagsOf(oneByAttr(line, "data-last-result"), "pill")[0] || "", "data-status"), "red", "a failure is the one red cue");
  const quiet = oneByAttr(await get(await serve(t, board3(t, { withRuns: false }).main)), "data-zone", "middle");
  assert.equal(byAttr(quiet, "data-last-run").length, 0);
});

test("no rail: Agents and last runs are gone from the Board; the columns take the width", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const grid = oneByAttr(page, "data-board-grid");
  assert.equal(byAttr(page, "data-rail").length, 0, "no rail");
  assert.equal(byAttr(page, "data-panel", "agents").length, 0);
  assert.doesNotMatch(page, /Agents and last runs|class="tl-row"|class="agent-line"/);
  assert.equal(byAttr(grid, "data-part").filter((one) => /data-part="(?:rail-agents|first-use)"/.test(one)).length, 0, "nothing sits beside the columns");
  assert.ok(byAttr(grid, "data-board-cols").length, "the columns are in the grid");
});

test("brief: a command shows its verb or its last file name, a path only its file name, never the raw command or a path", () => {
  const { briefOf } = lib("dashboard", "html.js");
  assert.equal(briefOf("Bash: cd C:/Users/x/shop && node --test test/a.test.js"), "node --test a.test.js");
  assert.equal(briefOf("Bash: cd C:/Users/x/shop && npm test"), "npm test");
  assert.equal(briefOf("Bash: git status"), "git status");
  assert.equal(briefOf("PowerShell: Get-ChildItem C:\\Users\\x\\shop"), "Get-ChildItem shop");
  assert.equal(briefOf("Edit scripts/search.js"), "Edit search.js");
  assert.equal(briefOf("Read: C:\\Users\\x\\shop\\src\\cart.js"), "Read cart.js");
  assert.equal(briefOf("C:\\Users\\x\\shop\\src\\cart.js"), "cart.js");
  assert.equal(briefOf(null), "");
});

test("brief: the card and the band show an agent's command as its last file name, never the raw command or a path", async (t) => {
  const where = board3(t);
  writeAgents(where, [{ role: "builder", job: "#6 Search box", since: stamp(10 * 60000), doing: "Bash: cd C:/Users/x/shop && node --test test/a.test.js" }]);
  const page = await get(await serve(t, where.main));
  assert.match(text(cardOf(page, 6)), /node --test a\.test\.js · 10 min/);
  assert.match(text(oneByAttr(page, "data-agent-row", "builder")), /node --test a\.test\.js/);
  assert.doesNotMatch(page, /C:\/Users\/x\/|test\/a\.test/, "no raw command or path on the page");
});

test("card PR chip: shown while its PR is in the open read, none for a merged PR, left as it was when the read is unknown", async (t) => {
  const where = board3(t);
  const state = lib("dashboard", "data.js").readState(where.main);
  const registry = lib("dashboard", "registry.js").loadRegistry(where.main, state.config);
  const drawn = (prs) => lib("dashboard", "board.js").boardPage({ ...state, prs }, registry);
  const open = drawn([{ number: 31, ci: "success" }]);
  assert.match(text(cardOf(open, 6)), /PR #31/, "#6's PR is open");
  assert.doesNotMatch(text(cardOf(open, 7)), /PR #12/, "#7's PR is not in the open read: merged");
  assert.match(text(cardOf(drawn(null), 7)), /PR #12/, "an unknown read hides nothing");
});

// #385 (docs/specs/board-redesign-part2.md "Card description"): a rich card shows the story's details under its title in
// `[data-card-desc]`, the whole text in its title, clamped to 2 lines by the dashboard CSS; no details: no element.
const DETAILS = "Search must rank exact matches first, then prefix matches, then the rest by how recently the item was sold; ties keep the catalogue order";
const descOf = (page, id) => oneByAttr(cardOf(page, id), "data-card-desc");

test("card description: a card with details shows them whole under the title, the full text in its title", async (t) => {
  const where = board3(t);
  where.patch(6, { details: DETAILS });
  const card = cardOf(await get(await serve(t, where.main)), 6);
  const desc = oneByAttr(card, "data-card-desc");
  assert.equal(text(desc), DETAILS);
  assert.equal(attr(desc, "title"), DETAILS);
  assert.ok(card.indexOf("card-title") < card.indexOf("data-card-desc"), "the title, then the description");
});

test("card description: a card without details has no description element", async (t) => {
  const where = board3(t);
  where.patch(7, { details: "" });
  const page = await get(await serve(t, where.main));
  assert.equal(byAttr(cardOf(page, 6), "data-card-desc").length, 0, "no details: no element");
  assert.equal(byAttr(cardOf(page, 7), "data-card-desc").length, 0, "empty details: no element");
});

test("card description: details of only whitespace draw no element, other details are trimmed", async (t) => {
  const where = board3(t);
  where.patch(6, { details: "  \n\t " });
  where.patch(7, { details: `  ${DETAILS}\n` });
  const page = await get(await serve(t, where.main));
  assert.equal(byAttr(cardOf(page, 6), "data-card-desc").length, 0, "whitespace only: no element");
  assert.equal(text(descOf(page, 7)), DETAILS, "the text is trimmed");
  assert.equal(attr(descOf(page, 7), "title"), DETAILS, "the title is trimmed");
});

test("card description: a Next row shows no description", async (t) => {
  const where = board3(t);
  where.patch(4, { details: DETAILS });
  const card = cardOf(await get(await serve(t, where.main)), 4);
  assert.match(card, /next-row/, "#4 is a Next row");
  assert.equal(byAttr(card, "data-card-desc").length, 0);
});

test("card description: HTML in the details is escaped in the text and in the title", async (t) => {
  const where = board3(t);
  const html = `Fix <img src=x onerror="alert(1)"> & 'quotes'`;
  where.patch(6, { details: html });
  const page = await get(await serve(t, where.main));
  const desc = descOf(page, 6);
  assert.doesNotMatch(page, /<img src=x/, "no raw tag on the page");
  assert.equal(text(desc), html, "the text reads as written");
  assert.equal(attr(desc, "title"), lib("dashboard", "html.js").esc(html), "the title is escaped");
});

test("card description: the dashboard CSS clamps it to 2 lines", async (t) => {
  const { nodes, PAGE, own } = require("./helpers/cascade");
  const where = board3(t);
  where.patch(6, { details: DETAILS });
  const node = nodes(cardOf(await get(await serve(t, where.main)), 6), [PAGE]).find((one) => /\sdata-card-desc[\s=>]/.test(one.start));
  assert.ok(node, "the description element");
  assert.equal(own(node.chain)["-webkit-line-clamp"], "2");
});
