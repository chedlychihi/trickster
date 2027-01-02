// Screens from the same parts (docs/features/screen-work.md, story #1187, journey same-parts): the ready check asks for the
// word before each part, the layout note of a long way and takes several sheets in `States:`; the trial goes at the yes;
// a project's own file overrides rule `screen-look`. Real CLI, temp projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { PIC, scene: base, names, refused } = require("../helpers/ready-check");

const PARTS = { Touches: "- `src/cart.html`" };
const SHEET = "docs/specs/pictures/ready-part-row.png";
const BRIEF = "## Screen brief\nOpened at noon.\n\n## Content\nRows: name, sum.\n";
const NOTE = "## Layout note\n| Row | |\n|---|---|\n| Order of the sections | header, list |\n";
const STATES = (full) => `States: full ${full}; empty none: never empty; narrow none: layout note`;

/** the ready-check scene with the design way on, and p.add(file) for one more committed picture → "<file>@<sha7>" */
function scene(t) {
  const p = base(t, undefined, { uxReviewer: true });
  assert.equal(p.cli(require("../helpers/spec-ready").firstRoundLog()).status, 0);
  p.add = (file) => {
    fs.writeFileSync(path.join(p.wt, ...file.split("/")), `${file} é`);
    p.git("-C", p.wt, "add", "--", file);
    p.git("-C", p.wt, "commit", "-q", "-m", "one more picture");
    return `${file}@${p.git("-C", p.wt, "hash-object", file).trim().slice(0, 7)}`;
  };
  p.agreedOk = (mode = "--agreed") => { const done = p.ready(mode); assert.equal(done.status, 0, done.text); };
  return p;
}
const short = (p, components) => p.spec({ targets: "confirmed", parts: PARTS, way: ["Way: short", `Components: ${components}`] });

test("same-parts 1: a part without same, variant or new is named; with the words it is agreed", { timeout: 300000 }, (t) => {
  const p = scene(t);
  const sheet = p.add(SHEET);
  short(p, `same header; row ${sheet}`);
  p.read();
  refused(p, /\brow\b/, /\bsame\b/, /\bvariant\b/);

  short(p, `same header; variant chip ${sheet} (a dot, shows the state); new sum-row ${sheet} (nearest row: no part shows a total)`);
  p.read();
  p.agreedOk();
});

test("same-parts 1a: the draft read's gate still finds the sheet behind the word", { timeout: 300000 }, (t) => {
  const p = scene(t);
  short(p, `new sum-row ${p.add(SHEET)} (nearest row: no total)`);
  const done = p.ready("--agreed");
  assert.notEqual(done.status, 0, done.text);
  names(done.text, /ready-part-row\.png/, /draft read/i);
});

test("same-parts 1b: none: with its reason, and a same without a picture, are agreed", { timeout: 300000 }, (t) => {
  for (const components of ["none: no data changes", "same header; same row"]) {
    const p = scene(t);
    short(p, components);
    p.read();
    p.agreedOk();
  }
});

test("same-parts 2: Way: long without a layout note, or with an empty one, is named; with it, or the accepted page, it is agreed", { timeout: 300000 }, (t) => {
  const p = scene(t);
  const long = (note) => { p.spec({ targets: "confirmed", parts: PARTS, way: ["Way: long", "Components: same row"], sections: `${BRIEF}\n${note}` }); p.read(); };
  for (const note of ["", "## Layout note\n\n"]) {
    long(note);
    refused(p, /Layout note/i);
  }
  long("## Layout note\nthe accepted page\n");
  assert.doesNotMatch(p.ready().text, /Layout note/i);
  long(NOTE);
  p.agreedOk();
});

test("same-parts 2b: Way: short and a spec without a Way line are asked for no layout note", { timeout: 300000 }, (t) => {
  for (const way of [["Way: short", "Components: same row"], []]) {
    const p = scene(t);
    p.spec({ targets: "confirmed", parts: PARTS, way });
    p.read();
    p.agreedOk();
  }
});

test("same-parts 2c: full takes two sheets of Targets; a sheet that is not in Targets is named", { timeout: 300000 }, (t) => {
  const p = scene(t);
  const second = p.add("docs/specs/pictures/ready-2.png");
  const name = second.split("@")[0];
  const spec = (full) => { p.spec({ targets: "confirmed", also: [second], parts: PARTS, states: STATES(full) }); p.read(); };
  spec(`${PIC}, docs/specs/pictures/ready-9.png`);
  refused(p, /States/);
  spec(`${PIC}, ${name}`);
  p.agreedOk();
});

test("same-parts 3: a spec agreed before, with no words and no layout note, passes", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ owner: "agreed", targets: "confirmed", parts: PARTS, way: ["Way: long", `Components: row ${PIC}@${p.hash}`], sections: BRIEF });
  const done = p.ready();
  assert.equal(done.status, 0, done.text);
});

for (const mode of ["--agreed", "--unattended"]) {
  test(`same-parts 4: the trial file is gone at the yes (${mode}); other files and another story's trial stay`, { timeout: 300000 }, (t) => {
    const p = scene(t);
    const file = (...parts) => path.join(p.main, ".trickster", "handoffs", ...parts);
    const trial = file("1-drafts", "trial-cart.html"), own = path.join(p.wt, ".trickster", "handoffs", "1-drafts", "trial-cart.html"), kept = [file("1-drafts", "crop-1.png"), file("2-drafts", "trial-cart.html")];
    for (const one of [trial, own, ...kept]) { fs.mkdirSync(path.dirname(one), { recursive: true }); fs.writeFileSync(one, "real rows é"); }
    short(p, "same row");
    p.read();
    p.agreedOk(mode);
    for (const one of [trial, own]) assert.equal(fs.existsSync(one), false, `the trial is gone: ${one}`);
    for (const one of kept) assert.ok(fs.existsSync(one), one);
  });
}

test("same-parts 5: rule screen-look prints the core form, or the project's own file when it overrides it", { timeout: 120000 }, (t) => {
  const rule = (config) => {
    const { main } = project(t, { config });
    fs.mkdirSync(path.join(main, "docs"), { recursive: true });
    fs.writeFileSync(path.join(main, "docs", "look.md"), "# Our look é\n\nParts: the board row.\n");
    return spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", "rule:screen-look"], { cwd: main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  };
  const core = rule(minimalConfig());
  assert.equal(core.status, 0, core.stderr);
  for (const section of ["Look", "Parts", "Patterns"]) assert.match(core.stdout, new RegExp(`^(#+\\s*|\\|\\s*)${section}\\b`, "m"), section);
  const ours = rule(minimalConfig({ extensions: [{ kind: "override", replaces: "rule:screen-look", file: "docs/look.md" }] }));
  assert.equal(ours.status, 0, ours.stderr);
  assert.match(ours.stdout, /Our look é/);
});
