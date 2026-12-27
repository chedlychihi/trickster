// Ready check (docs/specs/faster-changes.md values 3 and 4, story #987), journey ready-check: the spec-ready command lists
// everything that would stop a build at once (the `## Parts` sheet against `partItems`, a screen spec's confirmed Targets), the
// owner fixes it in the same round; a spec agreed before passes; `specReady: warn` lets the failures through.
// Story #1 is a Feature on feature/x, checked out in the project's worktree. Real CLI and hook.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { BRANCH, PIC, scene, names, refused } = require("../helpers/ready-check");
const { readySpec, start } = require("../helpers/spec-ready");

// #1208: over 3 build items a spec names what goes or changes
const NONE = "**Gone or changed**: none: these samples only add to the cart";
const SCREEN = `- \`src/cart.html\`\n\n${NONE}`;
const CODE = `- \`src/cart.js\`\n\n${NONE}`;
const sheet = (...items) => ["| Part | One concern | Build items |", "|---|---|---|", ...items.map((count, at) => `| ${"ABCD"[at]} | Concern ${"ABCD"[at]} | ${count} |`)].join("\n");

test("ready-check: every failure is listed at once and stops the yes; fixed in the same round, the spec is agreed", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ parts: { Touches: SCREEN, Parts: sheet(5, 4, 6) } });
  const first = p.ready();
  assert.equal(first.status, 1, first.text);
  for (const done of [first, refused(p, /Targets/)]) {
    names(done.text, /\bA\b/, /\b5\b/, /\b4\b/);
    names(done.text, /\bC\b/, /\b6\b/, /\b4\b/);
    names(done.text, /Targets/);
  }
  names(first.text, /Owner: agreed/);
  names(first.text, /^warning: /, /Codex/); // a screen job: named now, never a stop

  p.spec({ targets: "unconfirmed", parts: { Touches: SCREEN, Parts: sheet(4, 4) } });
  refused(p, /Targets/);

  p.spec({ targets: "confirmed", parts: { Touches: SCREEN, Parts: sheet(4, 4) } });
  const agreed = p.ready("--agreed");
  assert.equal(agreed.status, 0, agreed.text);
  assert.match(fs.readFileSync(p.file, "utf8"), /^Owner: agreed /m);
});

test("ready-check: a spec agreed before passes without a sheet; a new one with no or an unreadable ## Parts table is refused", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ owner: "agreed", parts: { Touches: SCREEN, Parts: null } }); // no sheet, a screen file, no Targets line
  const old = p.ready();
  assert.equal(old.status, 0, old.text);
  assert.equal(start(p, "test-writer", 1, BRANCH).blocked, false, "old agreed specs go on");
  p.spec({ owner: "agreed", parts: { Parts: "- A: the change, 2 items" } });
  assert.equal(p.ready().status, 0, "an old prose list passes");

  for (const bad of [null, "- A: the change, 2 items", sheet("three"), sheet(1.5), "| Part | One concern |\n|---|---|\n| A | The change |"]) {
    p.spec({ parts: { Parts: bad } });
    const listed = p.ready();
    assert.equal(listed.status, 1, `${bad}: ${listed.text}`);
    names(listed.text, /## Parts/);
    refused(p, /## Parts/);
  }
});

test("ready-check: only the first table of ## Parts is read, and a row that does not fit is named", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ parts: { Touches: CODE, Parts: `${sheet(2)}\n| Zeta | The other | two |` } });
  refused(p, /## Parts/, /Zeta/);
  p.spec({ parts: { Touches: CODE, Parts: `${sheet(2)}\n\nWho calls it:\n\n| File | Callers |\n|---|---|\n| a.js | b.js |` } });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("ready-check: a Parts row outside the first table is named and stops, never dropped", { timeout: 300000 }, (t) => {
  const p = scene(t);
  for (const gap of ["\n\n", "\nand then:\n", "\n\n| Part | One concern | Build items |\n|---|---|---|\n"]) {
    p.spec({ parts: { Touches: CODE, Parts: `${sheet(1)}${gap}| Zeta | The other | 30 |` } });
    refused(p, /## Parts/, /Zeta/, /first table/);
  }
  // not a whole number, or a fourth cell: a digit in the last cell is enough
  for (const row of ["| Zeta | x | 30 items |", "| Zeta | x | **30** |", "| Zeta | x | y | 30 |"]) {
    p.spec({ parts: { Touches: CODE, Parts: `${sheet(1)}\n\n${row}` } });
    refused(p, /## Parts/, /Zeta/, /first table/);
  }
});

test("ready-check: specReady warn prints every failure and lets the yes through", { timeout: 300000 }, (t) => {
  const p = scene(t, { specReady: "warn" });
  p.spec({ parts: { Touches: SCREEN, Parts: sheet(5) } });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
  names(done.text, /warning:/, /\bA\b/, /\b5\b/, /\b4\b/);
  names(done.text, /warning:/, /Targets/);
  assert.match(fs.readFileSync(p.file, "utf8"), /^Owner: agreed /m);
});

test("ready-check: the clone's partItems is the limit", { timeout: 300000 }, (t) => {
  const p = scene(t, { partItems: 2 });
  p.spec({ parts: { Touches: CODE, Parts: sheet(2, 3) } });
  refused(p, /\bB\b/, /\b3\b/, /\b2\b/);
});

test("ready-check: partItems 0 sets no limit", { timeout: 300000 }, (t) => {
  const p = scene(t, { partItems: 0 });
  p.spec({ parts: { Touches: CODE, Parts: sheet(9) } });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

// #1181 (docs/specs/design-polish.md, Spec values 8 and 15, journey target-states)
const CART = { Touches: SCREEN, Parts: sheet(4) };

test("ready-check: a screen spec without a whole States line, or one naming a picture not in Targets, is a stop", { timeout: 300000 }, (t) => {
  const p = scene(t);
  for (const states of ["", "States: full none: no rows; empty none: x; narrow none: y", "States: full docs/specs/pictures/other.png; empty none: x; narrow none: y", `States: full ${PIC}`]) {
    p.spec({ targets: "confirmed", parts: CART, states });
    refused(p, /States:/);
  }
  p.spec({ targets: "confirmed", parts: CART });
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("ready-check: a spec agreed before passes without a States line, a new one does not", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ targets: "confirmed", parts: CART, states: "", owner: "agreed" });
  assert.equal(p.ready().status, 0, "agreed before");
  p.spec({ targets: "confirmed", parts: CART, states: "" });
  names(p.ready().text, /States:/);
});

test("ready-check: Way: long asks for the screen brief, the content and Components, naming the missing one", { timeout: 300000 }, (t) => {
  const p = scene(t, undefined, { uxReviewer: true });
  const BRIEF = "## Screen brief\n\nOpened to pay.\n", CONTENT = "## Content\n\nName, price.\n";
  for (const [missing, sections, components] of [[/Screen brief/, CONTENT, true], [/## Content/, BRIEF, true], [/Components:/, BRIEF + CONTENT, false]]) {
    p.spec({ targets: "confirmed", parts: CART, sections, way: ["Way: long", ...(components ? [p.component] : [])] });
    p.read();
    refused(p, missing);
  }
  p.spec({ targets: "confirmed", parts: CART, sections: `${BRIEF + CONTENT}\n## Layout note\nheader, list\n`, way: ["Way: long", p.component] });
  p.read();
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

test("ready-check: Way: short asks only for Components (none: with a reason passes)", { timeout: 300000 }, (t) => {
  const p = scene(t, undefined, { uxReviewer: true });
  p.spec({ targets: "confirmed", parts: CART, way: ["Way: short"] });
  p.read();
  refused(p, /Components:/);
  p.spec({ targets: "confirmed", parts: CART, way: ["Way: short", "Components: none: no data and no control changes"] });
  p.read();
  const done = p.ready("--agreed");
  assert.equal(done.status, 0, done.text);
});

// #1345 value 1 (docs/specs/trial-finds-2.md, journey spec-ready)
test("ready-check: a spec missing several sections is told all of them at once; added, it is agreed", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ parts: { Touches: CODE, "Design probe": null, Rollout: null, Contract: null } });
  const listed = p.ready();
  assert.equal(listed.status, 1, listed.text);
  for (const name of ["Design probe", "Rollout", "Contract"]) names(listed.text, /#1\)?: the spec is not ready: /, new RegExp(`section "## ${name}" is missing`));
  refused(p, /## Contract/);

  p.spec({ parts: { Touches: CODE } });
  const agreed = p.ready("--agreed");
  assert.equal(agreed.status, 0, agreed.text);
});

test("ready-check: no Way: line, or ui.uxReviewer off, asks for none of the way's parts", { timeout: 300000 }, (t) => {
  for (const [ui, way] of [[{ uxReviewer: true }, []], [{}, ["Way: long"]]]) {
    const p = scene(t, undefined, ui);
    p.spec({ targets: "confirmed", parts: CART, way });
    p.read();
    const done = p.ready("--agreed");
    assert.equal(done.status, 0, done.text);
  }
});

// #1427 (docs/specs/big-story-in-parts.md, Size notice): a big estimate with under two part rows is told before the yes
const sized = (lines) => ({ Touches: `${CODE}\n\n**Build items**: 3, about ${lines} code lines (estimate)`, Parts: sheet(3) });

test("ready-check: an estimate over partLines with one part row warns, also with partItems 0, and never stops", { timeout: 120000 }, (t) => {
  for (const knobs of [undefined, { partItems: 0 }]) {
    const p = scene(t, knobs);
    p.spec({ parts: sized(151) });
    const done = p.ready("--agreed");
    assert.equal(done.status, 0, done.text);
    names(done.text, /^warning: /, /about 151 code lines, over 150: propose parts, one "## Parts" row per part/);
  }
});

test("ready-check: 150 lines, two part rows, no estimate or one off the Build items line get no size notice", { timeout: 120000 }, (t) => {
  const p = scene(t);
  const offLine = { Touches: `${CODE}\n\nThe old module has about 900 code lines.\n\n**Build items**: 3`, Parts: sheet(3) };
  for (const parts of [sized(150), { ...sized(151), Parts: sheet(2, 1) }, { Touches: CODE, Parts: sheet(3) }, offLine]) {
    p.spec({ parts });
    const done = p.ready("--agreed");
    assert.equal(done.status, 0, done.text);
    assert.doesNotMatch(done.text, /propose parts/);
  }
});

test("ready-check: the clone's partLines is the limit, and 0 sets none", { timeout: 120000 }, (t) => {
  const low = scene(t, { partLines: 40 });
  low.spec({ parts: sized(41) });
  const warned = low.ready("--agreed");
  assert.equal(warned.status, 0, warned.text);
  names(warned.text, /^warning: /, /about 41 code lines, over 40: propose parts/);
  const off = scene(t, { partLines: 0 });
  off.spec({ parts: sized(900) });
  const done = off.ready("--agreed");
  assert.equal(done.status, 0, done.text);
  assert.doesNotMatch(done.text, /propose parts/);
});
