// The dashboard's served style sheets (docs/specs/dashboard-components.md, story #365, Test plan): part 1's clean-up
// checks; later parts add each component's block in ui.css and ui-pages.css. Wide screens only: the media blocks left are
// the 1099 px stage tabs and reduced motion. Dead CSS = a class no dashboard script draws; duplicate CSS = a
// declaration a later rule with the same selector and property overrides (outside @-blocks, in served order).
// Pure reads of the repository's files, no server.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const T = { timeout: 30000 };
const DASH = path.join(ROOT, "scripts", "dashboard");
const shell = require(path.join(DASH, "shell.js"));
// The served order: shell.js's SHEETS once part 2 adds it, today the shell's stylesheet links
const NAMES = shell.SHEETS || [...fs.readFileSync(path.join(DASH, "shell.js"), "utf8").matchAll(/\/assets\/([\w-]+\.css)/g)].map((hit) => hit[1]);
const SHEETS = NAMES.map((name) => ({ name, css: fs.readFileSync(path.join(DASH, "assets", name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));
const AT_BLOCK = /@[\w-]+[^{;]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g;

function scripts(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? scripts(path.join(dir, entry.name))
    : entry.name.endsWith(".js") ? [fs.readFileSync(path.join(dir, entry.name), "utf8")] : []);
}
// Every dashboard script (server and client), comments dropped so a class named only in a comment is not "drawn"
const CODE = scripts(DASH).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const PREFIXES = [...new Set([...CODE.matchAll(/([a-z][\w-]*-)\$\{/g)].map((hit) => hit[1]))]; // `kind-${…}` draws kind-*

test("the sheets keep only the 1099 px, 1199 px (header search) and reduced-motion media blocks: no phone (640 px) or 900 px block", T, () => {
  assert.ok(SHEETS.length >= 4, `the served sheets: ${NAMES.join(", ")}`);
  const queries = SHEETS.flatMap(({ name, css }) => [...css.matchAll(/@media\s*([^{]+)\{/g)].map((hit) => [name, hit[1].replace(/\s+/g, "")]));
  const kept = new Set(["(max-width:1099px)", "(max-width:1199px)", "(prefers-reduced-motion:reduce)"]); // 1199: the header search icon (#890)
  assert.deepEqual(queries.filter(([, query]) => !kept.has(query)), [], "a media block other than 1099 px or reduced motion");
  for (const query of kept) assert.ok(queries.some(([, one]) => one === query), `the ${query} block stays`);
});

test("every class a served sheet styles is drawn by a dashboard script (no dead CSS)", T, () => {
  const dead = SHEETS.flatMap(({ name, css }) => [...new Set([...css.matchAll(/\.(-?[a-z_][\w-]*)/gi)].map((hit) => hit[1]))]
    .filter((cls) => !new RegExp(`(?<![\\w-])${cls}(?![\\w-])`).test(CODE) && !PREFIXES.some((prefix) => cls.startsWith(prefix)))
    .map((cls) => `${name} .${cls}`));
  assert.deepEqual(dead, [], "classes no script draws");
});

test("no declaration is overridden by a later rule with the same selector and property (no duplicate CSS)", T, () => {
  const seen = new Map();
  const overridden = [];
  SHEETS.forEach(({ name, css }) => {
    [...css.replace(AT_BLOCK, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].forEach((rule, index) => {
      const where = `${name} rule ${index + 1}`;
      const decls = rule[2].split(";").map((one) => one.split(/:(.*)/s)).filter(([prop, value]) => prop.trim() && value);
      for (const selector of rule[1].split(",").map((one) => one.replace(/\s*([>+~])\s*/g, "$1").replace(/\s+/g, " ").trim())) {
        for (const [prop, value] of decls) {
          const key = `${selector} { ${prop.trim()} }`;
          const before = seen.get(key);
          const important = /!important/.test(value);
          if (before && before.where !== where && (important || !before.important)) overridden.push(`${key}: ${before.where} -> ${where}`);
          seen.set(key, { where, important });
        }
      }
    });
  });
  assert.deepEqual(overridden, [], "declarations a later rule of the same selector overrides");
});

// ---------- part 2: tokens one source (Spec values: --fs-1..13, --r-1..7, --radius, --r-pill; one SHEETS list)
const FONT_PX = [8, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 14.5, 15, 16, 18];
const RADIUS_PX = [2, 3, 4, 5, 6, 7, 8];

test("the generated :root holds the font-size and radius tokens with the spec's values", T, () => {
  const root = require(path.join(DASH, "tokens.js")).rootCss().replace(/\s+/g, "");
  const want = [...FONT_PX.map((px, i) => `--fs-${i + 1}:${px}px`), ...RADIUS_PX.map((px, i) => `--r-${i + 1}:${px}px`), "--radius:10px", "--r-pill:999px"];
  assert.deepEqual(want.filter((one) => !root.includes(one)), [], "tokens missing from rootCss()");
});

test("no served sheet writes a font-size or radius literal equal to a token (each is its var())", T, () => {
  const tokenOf = { font: new Set(FONT_PX.map(String)), radius: new Set([...RADIUS_PX, 10, 999].map(String)) };
  const literals = SHEETS.flatMap(({ name, css }) => [...css.matchAll(/(?<![\w-])(font-size|font|[\w-]*radius)\s*:([^;{}]*)/g)]
    .filter(([, prop, value]) => [...value.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)].some(([, px]) => tokenOf[/radius/.test(prop) ? "radius" : "font"].has(px)))
    .map(([whole]) => `${name}: ${whole.trim()}`));
  assert.deepEqual(literals, [], "literals that equal a token");
});

test("SHEETS is the one list: the old sheets, then ui.css and ui-pages.css; the cascade helper reads look, board, ui, ui-pages from it", T, () => {
  assert.deepEqual(shell.SHEETS, ["look.css", "board.css", "board-truth.css", "panel.css", "ui.css", "ui-pages.css"]);
  for (const name of shell.SHEETS) assert.ok(fs.existsSync(path.join(DASH, "assets", name)), `${name} exists`);
  assert.deepEqual(require("./helpers/cascade").SHEETS, ["look.css", "board.css", "ui.css", "ui-pages.css"]);
});
