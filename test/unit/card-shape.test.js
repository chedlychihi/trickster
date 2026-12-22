// The card parser (#895, "Card shape"), through cards.js check(): it must fail closed (the spec's threat model).
const test = require("node:test");
const assert = require("node:assert/strict");
const { check } = require("../../scripts/story/cards");
const { BRIEF, STEPS, KNOW, RISK, stepsTable, knowTable, riskTable, cardText, cardFor, knowWith } = require("../helpers/card");

const T = { timeout: 120000 };
const GUARDED = { runtime: { protected: ["src/core/"] } };
const FULL = cardText();
const PROTECTED = cardFor(["src/core/store.js"], { risk: RISK.slice(5) });

const passes = (text, config) => assert.deepEqual(check(text, config), { ok: true, missing: [] });
/** refused, after the control: the full card passes, so the refusal is this gap's own */
function refused(text, config, named) {
  passes(FULL);
  const result = check(text, config);
  assert.equal(result.ok, false);
  if (named) assert.match(result.missing.join(", "), named);
  return result;
}

test("parser: the spec's full card is complete", T, () => passes(FULL));

test("parser: a card with no table is refused", T, () => { refused(cardText({ steps: [], know: [], risk: [] })); });

test("parser: a steps table with no row is refused", T, () => {
  refused(FULL.replace(stepsTable(), stepsTable().split("\n").slice(0, 2).join("\n")));
});

for (const [name, again] of [["steps", stepsTable()], ["Know this", knowTable()], ["risk", riskTable()]]) {
  test(`parser: a second ${name} table is refused`, T, () => { refused(`${FULL}\n${again}\n`); });
}

test("parser: an unknown table is refused", T, () => { refused(`${FULL}\n| Extra | Why |\n|---|---|\n| a | b |\n`, undefined, /Extra/); });

test("parser: an unknown Know this row is refused by name", T, () => { refused(cardText({ know: knowWith("Notes", "x") }), undefined, /Notes/); });

test("parser: a brief line placed after the tables does not count", T, () => {
  const after = `${cardText({ brief: BRIEF.slice(1) })}\nGoal       placed too late\n`;
  refused(after, undefined, /Goal/);
});

test("parser: CRLF line ends read the same", T, () => {
  passes(FULL.replace(/\n/g, "\r\n"));
  refused(PROTECTED.replace(/\n/g, "\r\n"), GUARDED, /crash halfway/);
});

test("parser: a BOM reads the same", T, () => {
  passes(`﻿${FULL}`);
  refused(`﻿${PROTECTED.replace(/\n/g, "\r\n")}`, GUARDED, /crash halfway/);
});

test("parser: a step row with an extra cell is refused, never read shifted", T, () => {
  refused(FULL.replace("| `src/cart.js` |", "| and more | `src/cart.js` |"));
});

test("parser: an escaped pipe stays inside its cell, so the File column is still read", T, () => {
  const piped = (text) => text.replace("rounds once", "rounds `a \\| b` once");
  passes(piped(FULL));
  refused(piped(PROTECTED), GUARDED, /crash halfway/);
});

test("parser: a fenced table is not read", T, () => {
  const fence = (text) => `\n\`\`\`\n${text}\n\`\`\`\n`;
  passes(`${FULL}${fence(stepsTable([["x", "`src/core/x.js`", "none: fenced"]]))}`, GUARDED);
  passes(`${FULL}${fence(knowTable())}`);
  refused(`${cardText({ steps: [] })}${fence(stepsTable())}`);
});

for (const [name, cell] of [["a bare path", "src/core/store.js"], ["only (new)", "(new)"], ["prose", "the store"]]) {
  test(`parser: a File cell with ${name} and no backticks is refused`, T, () => {
    refused(cardText({ steps: [["x", cell, "`test/a.test.js`"]] }), GUARDED, /File/);
  });
}

test("parser: a protected path as a folder, a glob, a second path or with (new) still asks the five modes", T, () => {
  passes(cardFor(["src/core/store.js"]), GUARDED);
  for (const cell of ["`src/core/`", "`src/core/*.js`", "`src/a.js`, `src/core/b.js`", "`src/core/new.js` (new)"]) {
    refused(cardText({ steps: [["x", cell, "`test/a.test.js`"]], risk: RISK.slice(5) }), GUARDED, /a resumed agent/);
  }
});

test("parser: each missing risk mode is named", T, () => {
  for (const [mode] of RISK.slice(0, 5)) refused(cardFor(["src/core/store.js"], { risk: RISK.filter(([one]) => one !== mode) }), GUARDED, new RegExp(mode));
});

test("parser: a row with no Test or `none` with no reason is refused", T, () => {
  for (const value of ["", "none", "none:"]) refused(cardText({ steps: [[STEPS[0][0], STEPS[0][1], value]] }), undefined, /Test/);
});

test("parser: an absent risk table is fine on a card that is not risky", T, () => {
  passes(cardText({ risk: [] }), GUARDED);
  passes(cardText({ know: KNOW.filter(([name]) => name === "Work in"), risk: [] }));
});
