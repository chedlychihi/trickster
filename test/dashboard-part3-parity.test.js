// Dashboard part 3 fix round #85 (docs/specs/dashboard-part3-routes.md, "Fix round (#85): visual parity with GNG",
// B1-B10 and N1-N3): each line pinned on the rendered Board and the served style sheets (look.css, then board.css),
// over the fixture of helpers/board3.js. A small cascade below reads the rules that reach an element.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, part, elements, first, attr, text, ROOT } = require("./helpers/board3");

const CSS = ["look.css", "board.css"].map((name) => fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", name), "utf8")).join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
const declsOf = (body) => Object.fromEntries(body.split(";").map((one) => one.split(/:(.*)/s)).filter(([key, value]) => key && value).map(([key, value]) => [key.trim().toLowerCase(), value.replace(/!important/, "").trim()]));
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((hit, order) => ({ selectors: hit[1].trim().split(","), decls: declsOf(hit[2]), order }));
const PAGE = '<div class="board-page">';
const tagOf = (start) => /^<(\w+)/.exec(start)[1].toLowerCase();
const classes = (start) => (attr(start, "class") || "").split(/\s+/).filter(Boolean);
/** Does one compound selector (`a.x[data-y=z]`) match the start tag */
function compound(sel, start) {
  const tag = /^[a-z][\w-]*/i.exec(sel)?.[0], id = /#([\w-]+)/.exec(sel)?.[1];
  if (!/^[a-z*]|[.[#]/i.test(sel) || (tag && tag.toLowerCase() !== tagOf(start)) || (id && attr(start, "id") !== id)) return false;
  if (![...sel.matchAll(/\.([\w-]+)/g)].every(([, name]) => classes(start).includes(name))) return false;
  return [...sel.matchAll(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g)].every(([, name, value]) => value === undefined ? new RegExp(`\\s${name}(?=[\\s=>])`).test(start) : attr(start, name) === value);
}
const specificity = (sel) => 10000 * (sel.match(/#/g) || []).length + 100 * (sel.match(/[.[]/g) || []).length + (sel.match(/(?:^|[\s>])[a-z]/gi) || []).length;
/** The element's own declarations: matching rules by specificity then order, its inline style last */
function own(chain) {
  const start = chain.at(-1), above = chain.slice(0, -1), hits = [];
  for (const rule of RULES) {
    const scores = rule.selectors.map((sel) => sel.trim()).filter((sel) => sel && !/:/.test(sel)).filter((sel) => {
      const parts = sel.split(/\s*>\s*|\s+/).filter(Boolean);
      return compound(parts.pop(), start) && parts.every((one) => above.some((up) => compound(one, up)));
    }).map(specificity);
    if (scores.length) hits.push({ rule, score: Math.max(...scores) });
  }
  const merged = Object.assign(tagOf(start) === "b" ? { "font-weight": "700" } : {}, ...hits.sort((a, b) => a.score - b.score || a.rule.order - b.rule.order).map((hit) => hit.rule.decls), declsOf(attr(start, "style") || ""));
  if (merged.font) { merged["font-size"] = /(\d+(?:\.\d+)?px)/.exec(merged.font)?.[1]; merged["font-weight"] = /\b([1-9]00)\b/.exec(merged.font)?.[1] || "400"; }
  return merged;
}
/** The element's look: its own declarations over colour and font inherited down the chain (outer to inner start tags) */
// shortcut: a cascade of class, tag and attribute selectors only (no pseudo classes, no sibling combinators); upgrade if a rule needs them.
function look(chain) {
  const inherited = {};
  chain.forEach((_, index) => { const mine = own(chain.slice(0, index + 1)); for (const key of ["color", "font-size", "font-weight"]) if (mine[key]) inherited[key] = mine[key]; });
  return { ...own(chain), ...inherited };
}
/** Every element of `html` with its chain of enclosing start tags (outer first) */
function nodes(html, prefix = [PAGE]) {
  const found = [];
  for (const hit of html.matchAll(/<(\w+)\b[^>]*>/g)) {
    const whole = elements(html.slice(hit.index), `^<${hit[1]}\\b`, hit[1])[0];
    if (whole) found.push({ at: hit.index, end: hit.index + whole.length, start: hit[0], html: whole });
  }
  return found.map((node) => ({ ...node, chain: [...prefix, ...found.filter((up) => up.at < node.at && up.end >= node.end).map((up) => up.start), node.start] }));
}
/** The smallest element whose text matches `re`; none: the test fails naming it */
const find = (html, re, prefix) => { const hit = nodes(html, prefix).filter((node) => re.test(text(node.html))).sort((a, b) => a.html.length - b.html.length)[0]; assert.ok(hit, `no element with text ${re}`); return hit; };
const height = (d) => d.height || d["min-height"];
const isBare = (value) => value === undefined || /^(none|0|0px|transparent)$/.test(value);
const get = async (dashboard, query = "") => { const answer = await ask(dashboard, `/${query}`); assert.equal(answer.status, 200, query); return answer.body; };
const card = (page, id) => first(page, `<a\\b[^>]*\\bdata-story="${id}"`, "a");
const colhead = (page, id) => first(page, `<div\\b(?=[^>]*\\bclass="[^"]*\\bch\\b)(?=[^>]*\\bdata-column="${id}")`, "div");
const inCard = (page, id) => [PAGE, card(page, id).slice(0, card(page, id).indexOf(">") + 1)];
const strip = (page) => first(page, "<section\\b[^>]*\\bdata-running-now", "section");
const lastRun = (page, id) => elements(strip(page), '<div\\b[^>]*class="[^"]*\\blast-run\\b', "div").find((row) => row.includes(`href="/story/${id}"`));
const PALETTE = ["blue", "green", "violet", "amber", "stage-merge", "red-ink"];

test("visual parity with GNG (#85): B1-B10, N1-N3 on the Board and its style sheets", async (t) => {
  const where = board3(t);
  where.patch(13, { kind: "other" }); where.patch(17, { kind: "fix" });
  const tags = { 4: "api", 5: "db", 6: "ui", 7: "ui", 8: "auth", 9: "perf", 12: "search", 13: "billing", 14: "infra" };
  for (const [id, tag] of Object.entries(tags)) where.patch(Number(id), { tag });
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);

  await t.test("B1 column heads: unboxed 24px line, label 13px/600 #b4bac4, the faint count right after it; heads not stretched", async () => {
    const head = colhead(page, "todo"), chain = [PAGE, '<div class="colheads">', head.slice(0, head.indexOf(">") + 1)];
    const box = look(chain);
    assert.ok(isBare(box.background) && isBare(box["background-color"]), `no background: ${box.background}`);
    assert.doesNotMatch(String(box["border-top"]), /3px/, "no top edge");
    assert.ok(isBare(box.border), `no box: ${box.border}`);
    assert.equal(height(box), "24px");
    const label = look(find(head, /^Next$/, chain.slice(0, -1)).chain);
    assert.deepEqual([label["font-size"], label["font-weight"], String(label.color).toLowerCase()], ["13px", "600", "#b4bac4"]);
    const count = look(find(head, /^4$/, chain.slice(0, -1)).chain);
    assert.equal(count.color, "var(--faint)");
    assert.notEqual(count["margin-left"], "auto", "the count is not pushed right");
    assert.match(String(look([PAGE, '<div class="colheads">'])["align-items"]), /^(start|flex-start|center|end|flex-end)$/, "open heads do not stretch to the strips");
    const folded = colhead(await get(dashboard, "?main=3"), "todo");
    assert.ok(classes(folded).includes("folded"), "an empty column keeps its folded strip");
  });

  await t.test("B2 check dots: 16px filled circles, the mark 10px in --bg (card, Last runs, Running now)", () => {
    const dots = (html, prefix) => nodes(html, prefix).filter((node) => classes(node.start).includes("lane-dot"));
    const running = first(strip(page), '<article\\b[^>]*data-check-running="2000-running"', "article");
    const all = [...dots(card(page, 6), [PAGE]), ...dots(card(page, 7), [PAGE]), ...dots(lastRun(page, 7), [PAGE]), ...dots(running, [PAGE])];
    assert.ok(all.length >= 8, `lane dots found: ${all.length}`);
    const fill = { green: "green", red: "red", running: "amber" };
    for (const dot of all) {
      const status = classes(dot.start).find((name) => fill[name]);
      if (!status) continue;
      const d = look(dot.chain);
      assert.deepEqual([d.width, d.height, d["font-size"], d.color], ["16px", "16px", "10px", "var(--bg)"], dot.start);
      assert.match(String(d.background || d["background-color"]), new RegExp(`var\\(--${fill[status]}\\)`), dot.start);
      assert.match(String(d["border-radius"]), /50%|999px/);
    }
  });

  await t.test("B3 kind: capitalised on cards and Done cards, stored lowercase", () => {
    for (const [id, label] of [[6, "Feature"], [7, "Fix"], [12, "Chore"], [9, "Docs"], [13, "Other"]]) {
      assert.match(text(card(page, id)), new RegExp(`\\b${label}\\b`), `#${id}`);
      assert.doesNotMatch(text(card(page, id)), new RegExp(`\\b${label.toLowerCase()}\\b`), `#${id}`);
    }
    const done = (id) => text(first(page, `<article\\b[^>]*\\bdata-done-story="${id}"`, "article"));
    assert.match(done(16), /\bFeature\b/); assert.doesNotMatch(done(16), /\bfeature\b/);
    assert.match(done(17), /\bFix\b/); assert.doesNotMatch(done(17), /\bfix\b/);
    const stored = where.store.read().items;
    assert.deepEqual([6, 7, 13].map((id) => stored.find((one) => one.id === id).kind), ["feature", "fix", "other"]);
  });

  await t.test("B4 Last runs story pill: round, the story's stage colours, its glyph, 12.5px/600", () => {
    const row = lastRun(page, 7), pill = first(row, '<a\\b[^>]*href="/story/7"', "a");
    const d = look([PAGE, '<section class="running-strip">', row.slice(0, row.indexOf(">") + 1), pill.slice(0, pill.indexOf(">") + 1)]);
    assert.equal(d["border-radius"], "999px");
    assert.match(String(d.background || d["background-color"]), /--stage-checks-soft/);
    assert.match(String(d.color), /--stage-checks-ink/);
    assert.ok(!isBare(d.border) || d["border-color"], "a tinted border");
    assert.deepEqual([d["font-size"], d["font-weight"]], ["12.5px", "600"]);
    assert.match(pill, /class="stage-glyph"/);
  });

  await t.test("B5 Inbox strip id pill: the Inbox glyph before #id", () => {
    const pill = first(first(part(page, "inbox"), '<div\\b[^>]*data-inbox-item="22"', "div"), '<a\\b[^>]*href="/story/22"', "a");
    assert.match(pill, /<svg class="stage-glyph"[\s\S]*stroke-dasharray[\s\S]*#22/);
  });

  await t.test("B6 Done heading: the Done glyph, 13px/600 --text, the count in a round pill", () => {
    const after = first(page, '<section\\b[^>]*class="[^"]*\\bafter-merge\\b', "section");
    const section = first(after, '<section\\b[^>]*class="[^"]*\\bdone-section\\b', "section");
    const heading = find(section, /^Done · last 7 days/, [PAGE, '<section class="after-merge">', '<div class="after-lanes">']);
    assert.match(heading.html, /class="stage-glyph"[\s\S]*--stage-done-soft/, "the Done glyph");
    const h = look(heading.chain);
    assert.deepEqual([h["font-size"], h["font-weight"], h.color], ["13px", "600", "var(--text)"]);
    const pill = look(find(heading.html, /^5$/, heading.chain.slice(0, -1)).chain);
    assert.deepEqual([pill.background || pill["background-color"], pill["border-radius"], pill["font-size"], pill.color], ["var(--card)", "999px", "12px", "var(--muted)"]);
    assert.match(String(pill.border || pill["border-color"]), /var\(--line2\)/);
  });

  await t.test("B7 Done days stacked in the Done lane, not side-by-side columns", () => {
    const d = look([PAGE, '<div class="done-days">']);
    assert.ok(!(d.display === "flex" && (d["flex-direction"] || "row") !== "column"), `done days: ${d.display} ${d["flex-direction"]}`);
  });

  await t.test("B8 Last runs row: a grid with minutes 64px and age 80px, the status pill, Log 24px", () => {
    const red = lastRun(page, 7), green = lastRun(page, 6), chain = [PAGE, '<section class="running-strip">', red.slice(0, red.indexOf(">") + 1)];
    const row = look(chain);
    assert.equal(row.display, "grid");
    const columns = String(row["grid-template-columns"]).match(/[\w.%-]+\([^)]*\)|[^\s()]+/g) || [];
    assert.equal(columns.length, 7, "pill, title, dots, status, minutes, age, Log");
    assert.deepEqual([columns[4], columns[5]], ["64px", "80px"]);
    assert.match(text(red), /^#7 Filters [✓✕● ]+ ✕ failed \d+ min .+ Log$/);
    for (const [html, re, tint] of [[red, /^✕ failed$/, "red-soft"], [green, /^✓ passed$/, "green-soft"]]) {
      const status = look(find(html, re, chain.slice(0, -1)).chain);
      assert.deepEqual([status["font-size"], status["font-weight"]], ["12px", "600"]);
      assert.match(String(status.background || status["background-color"]), new RegExp(tint));
      assert.ok(isBare(status.border), `no border: ${status.border}`);
    }
    assert.equal(height(look(find(red, /^Log$/, chain.slice(0, -1)).chain)), "24px");
  });

  await t.test("B9 Needs you and Inbox rows: links and buttons one height", () => {
    const need = first(part(page, "needs-you"), '<div\\b[^>]*data-need="11"', "div"), inbox = first(part(page, "inbox"), '<div\\b[^>]*data-inbox-item="22"', "div");
    // Each lookup stays in the row's own div.row: the hidden forms below it hold buttons with the same words
    const own = (row, strip, re) => find(first(row, '<div class="row"'), re, [PAGE, strip, row.slice(0, row.indexOf(">") + 1)]);
    const heights = [[need, '<section class="needs-strip">', /^Open$/], [need, '<section class="needs-strip">', /^Answer$/], [inbox, '<section class="inbox-strip">', /^Accept$/]]
      .map(([html, strip, re]) => height(look(own(html, strip, re).chain)));
    assert.ok(heights[0], "the link has a set height");
    assert.deepEqual(heights, [heights[0], heights[0], heights[0]]);
  });

  await t.test("B10 work tag chip: radius 4px, 11px, the tag's colour from the palette, its border at 40%; stable per name", async () => {
    const chip = (html, id, tag) => look(find(card(html, id), new RegExp(`^${tag}$`), inCard(html, id)).chain);
    const colour = (d) => /^var\(--([\w-]+)\)$/.exec(String(d.color))?.[1];
    const seen = Object.entries(tags).map(([id, tag]) => [tag, chip(page, id, tag)]);
    for (const [tag, d] of seen) {
      assert.deepEqual([d["border-radius"], d["font-size"]], ["4px", "11px"], tag);
      assert.ok(PALETTE.includes(colour(d)), `${tag}: ${d.color}`);
      assert.match(String(d.border || d["border-color"]), new RegExp(`var\\(--${colour(d)}\\)[^;]*40%|40%[^;]*var\\(--${colour(d)}\\)`), tag);
    }
    assert.equal(colour(chip(page, 6, "ui")), colour(chip(page, 7, "ui")), "one name, one colour");
    assert.ok(new Set(seen.map(([, d]) => colour(d))).size > 1, "the hash spreads names over the palette");
    for (const id of [4, 5, 6, 8, 9, 12, 13, 14]) where.patch(id, { tag: null });
    assert.equal(colour(chip(await get(dashboard), 7, "ui")), colour(chip(page, 7, "ui")), "the colour does not depend on the other tags");
  });

  await t.test("N1 card title 13px; the card's other text 11px", () => {
    const at = inCard(page, 6);
    assert.equal(look(at)["font-size"], "11px");
    assert.equal(look(find(card(page, 6), /^Search box$/, at.slice(0, -1)).chain)["font-size"], "13px");
  });

  await t.test("N2 card PR line: a 7px status dot, PR #n 12px --muted", () => {
    for (const [id, pr, fill] of [[6, 31, "amber"], [7, 12, "red"], [9, 40, "faint"]]) {
      const html = card(page, id), at = inCard(page, id).slice(0, -1);
      assert.doesNotMatch(text(html), /● PR #/, "no text bullet");
      const label = look(find(html, new RegExp(`^PR #${pr}$`), at).chain);
      assert.deepEqual([label["font-size"], label.color], ["12px", "var(--muted)"], `#${id}`);
      const dot = nodes(html, at).map((node) => look(node.chain)).find((d) => d.width === "7px" && d.height === "7px");
      assert.ok(dot, `#${id}: a 7px dot`);
      assert.match(String(dot.background || dot["background-color"]), new RegExp(`var\\(--${fill}\\)`), `#${id}`);
    }
  });

  await t.test("review regression: the Done trail PR pill is --green-ink on --green-soft, border --green-line; the card PR line stays N2", () => {
    const article = first(page, '<article\\b[^>]*\\bdata-done-story="16"', "article");
    const at = [PAGE, '<section class="after-merge">', '<div class="after-lanes">', '<section class="done-section">', '<div class="done-days">', '<div class="done-day">'];
    const hits = nodes(article, at).filter((node) => /^PR #33$/.test(text(node.html))).sort((a, b) => a.html.length - b.html.length);
    assert.ok(hits.length, "the Done trail shows PR #33");
    const pill = hits.map((node) => look(node.chain)).find((d) => !isBare(d.background || d["background-color"]));
    assert.ok(pill, "the Done PR is a pill with a background");
    assert.match(String(pill.background || pill["background-color"]), /var\(--green-soft\)/);
    assert.match(String(pill.border || pill["border-color"]), /var\(--green-line\)/);
    assert.equal(look(hits[0].chain).color, "var(--green-ink)", "the PR text");
    const at6 = inCard(page, 6).slice(0, -1), label = look(find(card(page, 6), /^PR #31$/, at6).chain);
    assert.deepEqual([label["font-size"], label.color], ["12px", "var(--muted)"], "the board card PR line");
    assert.ok(nodes(card(page, 6), at6).map((node) => look(node.chain)).some((d) => d.width === "7px" && d.height === "7px"), "its 7px dot");
  });

  await t.test("review regression: the B9 height stays on the row; buttons in an opened Answer or triage form keep their size", () => {
    const need = first(part(page, "needs-you"), '<div\\b[^>]*data-need="11"', "div"), inbox = first(part(page, "inbox"), '<div\\b[^>]*data-inbox-item="22"', "div");
    const needAt = [PAGE, '<section class="needs-strip">'], inboxAt = [PAGE, '<section class="inbox-strip">'];
    const needRow = (re) => find(first(need, '<div class="row"'), re, [...needAt, need.slice(0, need.indexOf(">") + 1)]);
    const rowHeight = height(look(needRow(/^Open$/).chain));
    assert.equal(height(look(needRow(/^Answer$/).chain)), rowHeight, "Answer");
    for (const re of [/^Accept$/, /^Duplicate$/, /^Decline$/, /^Snooze$/]) assert.equal(height(look(find(first(inbox, '<div class="row"'), re, [...inboxAt, inbox.slice(0, inbox.indexOf(">") + 1)]).chain)), rowHeight, String(re));
    let seen = 0;
    for (const [row, at, open] of [[need, needAt, "<form\\b[^>]*data-answer-form"], [inbox, inboxAt, "<form\\b[^>]*data-triage-form"]]) {
      const forms = elements(row, open, "form"), rowStart = row.slice(0, row.indexOf(">") + 1);
      assert.ok(forms.length, open);
      for (const form of forms) for (const button of nodes(row, at).filter((node) => tagOf(node.start) === "button" && form.includes(node.html) && node.chain.some((start) => form.startsWith(start)))) {
        // The size the button has outside the row: the same chain with the row's own start tag made plain
        const plain = look(button.chain.map((start) => start === rowStart ? "<div>" : start)), mine = look(button.chain);
        for (const key of ["height", "min-height", "padding"]) assert.equal(mine[key], plain[key], `${text(button.html)} in ${attr(form, "data-exit") || "Answer"}: ${key}`);
        seen++;
      }
    }
    assert.ok(seen >= 4, `form buttons checked: ${seen}`);
  });

  await t.test("N3 id pill radius 4px, padding 0 5px, 13px tall; you badge radius 4px, padding 0 5px", () => {
    const pill = look(find(card(page, 6), /^#6$/, inCard(page, 6).slice(0, -1)).chain);
    assert.deepEqual([pill["border-radius"], pill.padding], ["4px", "0 5px"]);
    assert.ok(pill.height === "13px" || pill["line-height"] === "13px", `13px tall: ${pill.height} ${pill["line-height"]}`);
    const you = look(find(card(page, 11), /^you$/, inCard(page, 11).slice(0, -1)).chain);
    assert.deepEqual([you["border-radius"], you.padding], ["4px", "0 5px"]);
  });
});
