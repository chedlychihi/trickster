// The card parser (#895, "Card shape"), through cards.js check(): it must fail closed (the spec's threat model).
const test = require("node:test");
const assert = require("node:assert/strict");
const { check, filesOf, review } = require("../../scripts/story/cards");
const { routeOf } = require("../../scripts/story/route");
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

// Fix round on PR 602: what the parser cannot read is named, and a path in it still counts for route, overlap and review.
const HOOK = "scripts/hooks/a.js";
const fileCard = (cell) => cardText({ steps: [["x", cell, "`test/cart.test.js`"]] });
/** the outcome of a risky card: route risky, its files claimed, its step listed when the diff misses it */
function risky(text, file, config = {}) {
  assert.equal(routeOf(text, config).path, "risky");
  assert.ok(filesOf(text).includes(file), `${file} in ${filesOf(text)}`);
  assert.match(review(text, " other.js | 1 +").unmet.join(", "), /step \d/);
}

for (const [name, cell, file] of [
  ["a comma list in one span", "`trickster.config.json, docs/a.md`", "trickster.config.json"],
  ["a list without a space", "`docs/a.md,scripts/hooks/a.js`", HOOK],
  ["a semicolon list", "`scripts/hooks/a.js; docs/a.md`", HOOK],
  ["a bracketed, quoted path", '`["scripts/hooks/a.js"]`', HOOK],
  ["a path that walks up with ..", "`docs/../scripts/hooks/a.js`", HOOK],
  ["a doubled slash", "`scripts//hooks/a.js`", HOOK],
  ["a sentence dot", "`scripts/hooks/a.js.`", HOOK],
]) {
  test(`parser: ${name} is read as its paths`, T, () => { passes(fileCard(cell)); risky(fileCard(cell), file); });
}

for (const [name, cell, file, named] of [
  ["a brace", "`scripts/hooks/{a,b}.js`", "scripts/hooks/*.js", /brace.*\{a,b\}/],
  ["a path outside backticks", `\`docs/a.md\`, ${HOOK}`, HOOK, /outside backticks.*scripts\/hooks\/a\.js/],
  ["an unclosed backtick", `\`docs/a.md\`, \`${HOOK}`, HOOK, /outside backticks/],
  ["a dot file outside backticks", "`docs/a.md`, .githooks", ".githooks", /outside backticks/],
  ["an invisible character", "`scripts/ho\u200Boks/a.js`", HOOK, /invisible/],
  ["an absolute path", `\`/${HOOK}\``, HOOK, /leaves the repository/],
  ["a path above the repository", "`../x/scripts/hooks/a.js`", "../x/scripts/hooks/a.js", /leaves the repository/],
]) {
  test(`parser: ${name} is a named problem`, T, () => {
    refused(fileCard(cell), undefined, named);
    if (!file.startsWith("..")) assert.ok(filesOf(fileCard(cell)).includes(file), `${file} in ${filesOf(fileCard(cell))}`);
    if (file.startsWith("scripts/hooks/")) risky(fileCard(cell), file);
  });
}

test("parser: a step row without its leading | is named, and its files still count", T, () => {
  const text = cardText({ steps: [["x", "`docs/a.md`", "none: docs"]], know: [], risk: [] }).trimEnd() + `\n2 | fix hook | \`${HOOK}\` | \`test/a.test.js\` |\n`;
  refused(text, undefined, /not a table row.*fix hook/);
  risky(text, HOOK);
});

for (const [name, extra] of [["a bullet", `- also \`${HOOK}\``], ["a quoted row", `> | 3 | x | \`${HOOK}\` | t |`], ["a sentence", "Also fix the hook."], ["a heading", "## Failure modes"]]) {
  test(`parser: ${name} after the first table is a named problem`, T, () => { refused(`${FULL}\n${extra}\n`, undefined, /not a table row/); });
}

test("parser: a fence that never closes is a named problem", T, () => { refused(`${FULL}\n\`\`\`\n| 3 | x | \`${HOOK}\` | t |\n`, undefined, /never closed/); });
test("parser: a closed fence after the tables is not read", T, () => passes(`${FULL}\n\`\`\`\nsome example\n\`\`\`\n`));

test("parser: a File cell holds only backticked paths, `(new)` and list words: a bare name without a slash is named too", T, () => {
  for (const word of ["Makefile", "**db.js**", "db.js."]) refused(fileCard(`\`docs/a.md\`, ${word}`), undefined, /outside backticks/);
  passes(fileCard("`src/a.js` (new) and `src/b.js`, `src/c.js` + `src/d.js`"));
});

test("parser: a bracketed note without a path beside a File path is read past; a path in one is named (#393)", T, () => {
  passes(fileCard("`scripts/x.js` (new, if needed)"));
  refused(fileCard("`docs/a.md` (and scripts/hooks/a.js)"), undefined, /outside backticks/);
});

test("parser: a path in a Test cell that is no test file is named: it belongs in File", T, () => {
  const tested = (cell) => cardText({ steps: [["x", "`docs/a.md`", cell]] });
  refused(tested(`\`${HOOK}\``), undefined, /scripts\/hooks\/a\.js.*belongs in File/);
  passes(tested("`test/cart.test.js`: the total"));
});

const SOURCE_LANE = { lanes: [{ name: "u", command: "node", files: ["src/**"] }] };
test("parser: a lane's file patterns make no source a test: named in a Test cell, outside the card in review", T, () => {
  const text = cardText({ steps: [["x", "`docs/a.md`", "`src/auth/login.js`"]] });
  refused(text, SOURCE_LANE, /belongs in File/);
  assert.deepEqual(review(text, " docs/a.md | 1\n src/auth/login.js | 1", SOURCE_LANE).outside, ["src/auth/login.js"]);
});

test("parser: a File word that is no plain path or glob is named, and the path before the mark still counts", T, () => {
  const route = "scripts/story/route.js";
  for (const tail of [":12", ":12-40", "#L12", ":routeOf()", "()", "?v=1"]) {
    const text = fileCard(`\`${route}${tail}\``);
    refused(text, undefined, /not a plain path/);
    if (tail !== "()") risky(text, route);
  }
  refused(fileCard("`scripts/hook?/a.js`"), undefined, /not a plain path/);
  for (const name of ["src/Café/ü_1.js", "app/(auth)/[id]/+page.svelte", "routes/$id.tsx", "packages/@acme/x/**", "src\\a.js", "test/*.test.js"]) passes(fileCard(`\`${name}\``));
});

test("parser: a line before the first table that is no heading or brief line is named", T, () => {
  refused(FULL.replace("\nGoal", `\nFiles: ${HOOK}\nGoal`), undefined, /before the first table/);
});

test("parser: a protected folder named without its slash still asks for the failure modes", T, () => {
  refused(cardFor(["src/core"], { risk: [] }), GUARDED, /crash halfway/);
});

test("parser: honest Test cells and File notes pass; a hidden path stays refused", T, () => {
  const tested = (cell) => cardText({ steps: [["x", "`docs/a.md`", cell]] });
  for (const cell of ["none: docs and/or notes", "none: version 1.2/1.3 only", "none: read/write unchanged", "none: `scripts/hooks/a.js` unchanged", "test/a.test.js: 1.2 and/or 1.3"]) passes(tested(cell));
  for (const note of ["(see 1.2)", "(e.g. new)", "(1.2/1.3, and/or later)"]) passes(fileCard(`\`src/a.js\` ${note}`));
  for (const cell of [`\`${HOOK}\``, `\`test/a.test.js\`, \`${HOOK}\``]) refused(tested(cell), undefined, /belongs in File/);
  for (const note of [`(also ${HOOK})`, "(also a.js)", "(see 1.2 and db.js)"]) refused(fileCard(`\`docs/a.md\` ${note}`), undefined, /outside backticks/);
});
