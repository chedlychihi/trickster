// Journey palette-check (docs/features/screen-work.md, Test plan 1-5, story #1278): `trickster palette check <file.md> [--css <file>]`
// run as a user runs it, on files of its own temp folder. It only reads.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

/** writes `palette.md` (and `style.css`) into a temp folder and runs the check there */
function check(t, table, css) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* never throws */ } });
  fs.writeFileSync(path.join(dir, "palette.md"), `# Colours\n\n${table}\n`);
  if (css) fs.writeFileSync(path.join(dir, "style.css"), css);
  const args = [path.join(ROOT, "bin", "trickster.js"), "palette", "check", "palette.md", ...(css ? ["--css", "style.css"] : [])];
  const ran = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 60000 });
  return { status: ran.status, out: ran.stdout.replace(/\r\n/g, "\n").trim(), all: ran.stdout + ran.stderr };
}
/** → a palette table; a row is [role, cell, …] */
const table = (columns, rows) => [["Role", ...columns], ["---", ...columns.map(() => "---")], ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
const lastLine = (out) => out.split("\n").pop();
const breakLines = (out) => out.split("\n").filter((line) => line.startsWith("break:"));
const noteLines = (out) => out.split("\n").filter((line) => line.startsWith("note:"));

// role, light, dark: every pair of the spec's table holds in both
const GOOD = [
  ["page", "#ffffff", "#111111"], ["surface", "#f6f8fa", "#1a1a1a"], ["raised", "#ffffff", "#222222"],
  ["line", "#d0d7de", "#333333"], ["control line", "#6e7781", "#808080"], ["focus", "#0550ae", "#60a5fa"],
  ["text", "#1a1a1a", "#f0f0f0"], ["muted text", "#555555", "#b0b0b0"], ["text on accent", "#ffffff", "#111111"],
  ["accent", "#0550ae", "#60a5fa"], ["accent hover", "#033d8b", "#93c5fd"],
  ["good", "#116329", "#4ade80"], ["warning", "#7d4e00", "#fbbf24"], ["bad", "#a40e26", "#f87171"],
];

test("a readable table has no break and exits 0", { timeout: 120000 }, (t) => {
  const ran = check(t, table(["Light", "Dark"], GOOD));
  assert.equal(ran.status, 0, ran.all);
  assert.deepEqual(breakLines(ran.out), []);
  assert.match(lastLine(ran.out), /^breaks: 0, notes \d+, not measured 0$/);
});

test("names the pairs of a missing role and does not break on it", { timeout: 120000 }, (t) => {
  const ran = check(t, table(["Light", "Dark"], GOOD.filter(([role]) => role !== "muted text")));
  assert.equal(ran.status, 0, ran.all);
  for (const ground of ["page", "surface", "raised"]) assert.match(ran.out, new RegExp(`muted text on ${ground}`));
  assert.match(lastLine(ran.out), /^breaks: 0,/);
});

test("exits 2 without a table, on an unknown name and on a ring of var()", { timeout: 120000 }, (t) => {
  const none = check(t, "| Part | Use |\n|---|---|\n| List row | one thing |");
  assert.equal(none.status, 2, none.all);
  assert.match(none.all, /no palette table in .*palette\.md/);
  const unknown = check(t, table(["Light"], [["page", "#ffffff"], ["text", "--nope"]]), ":root { --other: #000000; }\n");
  assert.equal(unknown.status, 2, unknown.all);
  assert.match(unknown.all, /--nope/);
  const ring = check(t, table(["Light"], [["page", "#ffffff"], ["text", "--a"]]), ":root { --a: var(--b); --b: var(--a); }\n");
  assert.equal(ring.status, 2, ring.all);
  assert.match(ring.all, /--[ab]\b/);
});

// published values, measured 24-12: each just under what its pair needs
test("breaks a pair under its WCAG ratio, 4.49 too, and exits 1", { timeout: 120000 }, (t) => {
  const cases = [
    [[["page", "#f9f9fb"], ["good", "#218358"]], "good on page", 4.49, 4.5],
    [[["page", "#f9f9fb"], ["warning", "#ab6400"]], "warning on page", 4.38, 4.5],
    [[["accent", "#0090ff"], ["text on accent", "#ffffff"]], "text on accent on accent", 3.26, 4.5],
  ];
  for (const [rows, pair, ratio, needs] of cases) {
    const ran = check(t, table(["Light"], rows));
    assert.equal(ran.status, 1, `${pair}: ${ran.all}`);
    const found = new RegExp(`^break: light: ${pair} is ([\\d.]+), needs ${needs}$`, "m").exec(ran.out);
    assert.ok(found, `${pair}: ${ran.out}`);
    assert.ok(Math.abs(Number(found[1]) - ratio) < 0.07 && Number(found[1]) < needs, `${pair}: printed ${found[1]}, measured ${ratio}`);
    assert.match(lastLine(ran.out), /^breaks: 1,/);
  }
});

test("a weak control line is a note, not a break", { timeout: 120000 }, (t) => {
  const ran = check(t, table(["Light"], [["page", "#ffffff"], ["control line", "#d1d9e0"]]));
  assert.equal(ran.status, 0, ran.all);
  assert.match(ran.out, /^note:.*control line on page.*needs a word or an icon in it/m);
});

test("a break from a kept colour is a note that says what the colour is for", { timeout: 120000 }, (t) => {
  const ran = check(t, table(["Light"], [["page", "#ffffff"], ["accent", "#ffd400 kept"]]));
  assert.equal(ran.status, 0, ran.all);
  assert.ok(ran.out.includes("kept: accent #ffd400 on page is 1.4: use it for areas, not for words or thin lines"), ran.out);
  assert.deepEqual(breakLines(ran.out), []);
});

test("notes two signal colours that a colour-blind reader cannot tell apart", { timeout: 120000 }, (t) => {
  const cases = [
    ["bad", "#b5493a", "good", "#6f7a1f", 1], ["warning", "#9a6700", "bad", "#d1242f", 1],
    ["good", "#1a7f37", "warning", "#9a6700", 0], ["bad", "#d55e00", "good", "#009e73", 0],
  ];
  for (const [one, first, other, second, notes] of cases) {
    const ran = check(t, table(["Light"], [[one, first], [other, second]]));
    assert.equal(ran.status, 0, `${first} ${second}: ${ran.all}`);
    assert.match(lastLine(ran.out), new RegExp(`^breaks: 0, notes ${notes},`), `${first} ${second}`);
    if (notes) assert.ok(noteLines(ran.out).some((line) => line.includes(one) && line.includes(other)), ran.out);
  }
});

/** a table whose cells are the names --<role> */
const named = (columns) => table(columns, GOOD.map(([role]) => [role, ...columns.map(() => `--${role.replaceAll(" ", "-")}`)]));
const vars = (column) => GOOD.map((row) => `  --${row[0].replaceAll(" ", "-")}: ${row[column]};`).join("\n");

test("--css reads a dark-only project from plain :root, not from a theme rule", { timeout: 120000 }, (t) => {
  const ran = check(t, named(["Dark"]), `:root {\n${vars(2)}\n}\n.light { --page: #ffffff; }\n`);
  assert.equal(ran.status, 0, ran.all);
  assert.equal(lastLine(ran.out).replace(/notes \d+, /, ""), "breaks: 0, not measured 0");
});

test("--css gives .light the light column and reads oklch(), rgb(), hsl() and var(); a transparent colour is not measured", { timeout: 120000 }, (t) => {
  const css = `:root {\n${vars(2)}\n  --ink: #111111;\n  --page: var(--ink);\n  --text: oklch(0.95 0 0);\n}\n`
    + `.light {\n${vars(1)}\n  --page: hsl(0, 0%, 100%);\n  --surface: rgb(246, 248, 250);\n  --muted-text: oklch(0.7 0 0);\n  --accent-hover: rgb(3 61 139 / 50%);\n}\n`;
  const ran = check(t, named(["Light", "Dark"]), css);
  assert.equal(ran.status, 1, ran.all);
  // the one planted fault: a light grey in the light column (2.7 on white)
  assert.equal(breakLines(ran.out).length, 3, ran.out);
  for (const line of breakLines(ran.out)) assert.match(line, /^break: light: muted text on (page|surface|raised) is 2\.\d+, needs 4\.5$/);
  assert.match(lastLine(ran.out), /^breaks: 3, notes \d+, not measured 1$/);
});

test("--css reads :root:not([data-theme=light]) inside a dark @media as dark, not light", { timeout: 120000 }, (t) => {
  const css = `:root {\n${vars(1)}\n}\n@media (prefers-color-scheme: dark) {\n:root:not([data-theme="light"]) {\n${vars(2)}\n}\n}\n.btn-dark { --page: #ffffff; }\n`;
  const ran = check(t, named(["Light", "Dark"]), css);
  assert.equal(ran.status, 0, ran.all);
  assert.equal(lastLine(ran.out).replace(/notes \d+, /, ""), "breaks: 0, not measured 0");
});

test("--css reads a list with :root as plain too: a partial dark block inherits the rest", { timeout: 120000 }, (t) => {
  const css = `:root, [data-theme="light"] {\n${vars(1)}\n}\n[data-theme="dark"] { --page: #111111; }\n`;
  const ran = check(t, named(["Light", "Dark"]), css);
  assert.equal(ran.status, 1, ran.all);
  assert.match(ran.out, /^break: dark: text on page is /m);
  assert.doesNotMatch(ran.out, /^break: light:/m);
});
