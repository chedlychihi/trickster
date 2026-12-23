// #1172 value 10 and the three lows of #895's security review (card row 7): the File and Test cells of a job card.
const test = require("node:test");
const assert = require("node:assert/strict");
const { check } = require("../../scripts/story/cards");
const { cardText, cardFor } = require("../helpers/card");

const T = { timeout: 120000 };
const missing = (text, config) => check(text, config).missing.join(", ");
const tested = (cell) => cardText({ steps: [["x", "`docs/a.md`", cell]] });
const fileCell = (cell) => cardText({ steps: [["x", cell, "none: docs"]], know: [["Work in", "branch x"]], risk: [] });

for (const cell of ["`docs/a.md trickster.config.json:3`", "`docs/a.md` (and trickster.config.json:3)", "`docs/a.md` (and Dockerfile)", "`docs/a.md secrets`"]) {
  test(`a left-out word of the File cell ${cell} is named`, T, () => assert.match(missing(fileCell(cell)), /step 1 File .*(trickster\.config\.json|Dockerfile|secrets)/));
}

test("a Test cell takes a file of a lane's own test glob", T, () => {
  const lane = { lanes: [{ name: "u", command: "node", files: [], testGlob: "spec/**/*_spec.rb" }] };
  assert.equal(missing(tested("`spec/models/cart_spec.rb`")), "step 1 Test names spec/models/cart_spec.rb, no test file: it belongs in File", "without the glob");
  assert.equal(missing(tested("`spec/models/cart_spec.rb`"), lane), "");
});

for (const cell of ["`.`", "`scripts/story/[r]oute.js`"]) {
  test(`the File cell ${cell} is refused`, T, () => assert.match(missing(fileCell(cell)), /step 1 File holds/));
}

test("bracketed route folders and files still pass", T, () => {
  for (const name of ["app/[id]/page.tsx", "app/[...slug].tsx", "app/blog-[slug]/x.js", "app/[[lang]]/x.js"]) assert.equal(missing(cardFor([name])), "", name);
});
