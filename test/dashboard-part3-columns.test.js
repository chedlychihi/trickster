// Dashboard part 3 fix round #85 (docs/specs/dashboard-part3-routes.md, "Fix round (#85)", V1 and V2): lane cells
// without a panel and the empty column read horizontally, pinned on the rendered Board and the served style sheets
// through the cascade of helpers/cascade.js, over the fixture of helpers/board3.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, first, attr, text } = require("./helpers/board3");
const { PAGE, classes, look, nodes, isBare } = require("./helpers/cascade");

const get = async (dashboard, query = "") => { const answer = await ask(dashboard, `/${query}`); assert.equal(answer.status, 200, query); return answer.body; };
const colhead = (page, id) => first(page, `<div\\b(?=[^>]*\\bclass="[^"]*\\bch\\b)(?=[^>]*\\bdata-column="${id}")`, "div");

test("lane cells and the empty column (#85): V1, V2 on the Board and its style sheets", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);

  await t.test("V1 lane cells: no panel behind a column, no background and no radius", () => {
    const lane = first(page, '<section\\b[^>]*\\bdata-lane="', "section");
    const cells = nodes(lane).filter((node) => classes(node.start).includes("lane-cell"));
    assert.ok(cells.length >= 6, `lane cells found: ${cells.length}`);
    for (const cell of cells) {
      const d = look(cell.chain);
      assert.ok(isBare(d.background) && isBare(d["background-color"]), `${attr(cell.start, "data-column")}: background ${d.background || d["background-color"]}`);
      assert.ok(isBare(d["border-radius"]), `${attr(cell.start, "data-column")}: radius ${d["border-radius"]}`);
    }
  });

  await t.test("V2 empty column: narrow, dashed --line2, no panel, no stage top edge; glyph and count on one line, label in title and aria-label", async () => {
    const head = colhead(await get(dashboard, "?main=3"), "todo"), chain = [PAGE, '<div class="colheads">', head.slice(0, head.indexOf(">") + 1)];
    assert.ok(classes(head).includes("folded"), "the empty column is folded");
    const box = look(chain);
    assert.ok(isBare(box.background) && isBare(box["background-color"]), `no panel: ${box.background || box["background-color"]}`);
    assert.match(String(box.border || box["border-style"]), /dashed/);
    assert.match(String(box.border || box["border-color"]), /var\(--line2\)/);
    assert.doesNotMatch(String(box["border-top"] ?? ""), /var\(--c\)|3px/, "no stage-coloured top edge");
    assert.match(String(box.width), /^\d+(\.\d+)?px$/, "a set narrow width");
    assert.ok(parseFloat(box.width) <= 40, `narrow: ${box.width}`);
    for (const node of [{ chain }, ...nodes(head, chain.slice(0, -1))]) {
      const d = look(node.chain);
      assert.ok(!d["writing-mode"] || /^horizontal/.test(d["writing-mode"]), `no vertical text: ${d["writing-mode"]} on ${node.chain.at(-1)}`);
      assert.doesNotMatch(String(d.transform ?? "") + String(d.rotate ?? ""), /rotate|deg|turn/, `not rotated: ${node.chain.at(-1)}`);
    }
    assert.match(head, /class="stage-glyph"/, "the glyph");
    assert.equal(text(head), "0", "only the count shows; the label is not on the head");
    assert.match(String(attr(head, "title")), /Next/, "the label in title");
    assert.match(String(attr(head, "title")), /Waiting for its spec, in your order\./, "with the stage hint");
    assert.match(String(attr(head, "aria-label")), /Next/, "the label in aria-label");
    // A role-less div's aria-label is not announced: the count link itself names its stage
    assert.match(String(attr(first(head, "<a\\b[^>]*\\bdata-column-filter", "a"), "aria-label")), /^Next\b/, "the count link names its stage");
  });

  await t.test("V2 empty column strip: the open heads' height (24px); the head row does not stretch to a taller child", async () => {
    const head = colhead(await get(dashboard, "?main=3"), "todo"), box = look([PAGE, '<div class="colheads">', head.slice(0, head.indexOf(">") + 1)]);
    const px = (value) => /^\d+(\.\d+)?px$/.test(String(value)) ? parseFloat(value) : null;
    assert.ok(box.height === "24px" || ((box.height === undefined || box.height === "auto") && px(box["max-height"]) !== null && px(box["max-height"]) <= 24), `strip height: ${box.height}`);
    for (const key of ["min-height", "max-height"]) assert.ok(isBare(box[key]) || box[key] === "auto" || (px(box[key]) !== null && px(box[key]) <= 24), `${key}: ${box[key]}`);
    const row = look([PAGE, '<div class="colheads">']);
    assert.match(String(row["align-items"]), /^(start|flex-start|center|end|flex-end)$/, `the head row does not stretch: ${row["align-items"]}`);
    for (const key of ["height", "min-height", "grid-auto-rows", "grid-template-rows"]) assert.ok(row[key] === undefined || row[key] === "auto" || (px(row[key]) !== null && px(row[key]) <= 24), `head row ${key}: ${row[key]}`);
  });
});
