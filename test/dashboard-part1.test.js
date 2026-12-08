// Dashboard part 1 (docs/specs/dashboard.md, "Spec values", Part 1, story #59): the colour tokens, the stage marks and
// glyphs, the icon set, the shell (two sidebar groups, the head line; desktop only since #365) and the project theme
// (`dashboard.theme`). Dark only. Modules are required inside each test: a module not built yet fails its own tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { ROOT, project, minimalConfig } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
const squash = (text) => text.replace(/\s+/g, "");
const css = () => read("scripts", "dashboard", "assets", "look.css");
const TOKEN = "start-token-for-tests"; // trickster: allow-secret (a fixed test value)

const VALUES = {
  bg: "#0f1011", panel: "#151617", card: "#1b1c1e", "card-h": "#222326", line: "#26272a", line2: "#2e3034",
  text: "#e6e6e8", muted: "#8a8f98", faint: "#5c616b",
  accent: "#7b8cff", you: "#f2994a", green: "#4cb782", red: "#eb5757", amber: "#f2c94c", blue: "#5e9bf5", violet: "#a78bfa",
  "green-soft": "#13261c", "green-line": "#1f4a30", "green-ink": "#a7e3c4",
  "yellow-soft": "#2a2412", "yellow-line": "#5b4b19", "yellow-ink": "#f5dc8f",
  "red-soft": "#33191a", "red-line": "#5e2629", "red-ink": "#f6b4b4",
  "accent-soft": "#1e2236", "accent-line": "#3a4270", "accent-ink": "#d6dbff",
  s1: "4px", s2: "8px", s3: "12px", s4: "16px", s5: "24px", s6: "32px", radius: "10px",
};
const MARKS = { // colour, glyph, soft, ink
  inbox: ["#8a8f98", "◌", "#232427", "#a3a8b0"], todo: ["#b4bac4", "○", "#2a2c31", "#c9ced6"], spec: ["#a78bfa", "◔", "#2b2545", "#c4b5fd"],
  tests: ["#5e9bf5", "◑", "#1d2b40", "#9cc2ff"], building: ["#5e9bf5", "◑", "#1d2b40", "#9cc2ff"], checks: ["#e5b84a", "◕", "#3a3220", "#f2d98c"],
  look: ["#f2994a", "◉", "#3d2a1a", "#f8b67a"], merge: ["#2dd4bf", "●", "#173532", "#7ee8d9"], hold: ["#5c616b", "Ⅱ", "#1f2022", "#7d828b"],
  done: ["#8a8f98", "✔", "#1f2022", "#7d828b"],
};
const ICONS = ("board list sun shield clock play file alert user pr branch search plus check x layers "
  + "flag book route refresh stop down right arrow out merge spark question repeat undo copy cal up dn eye eyeoff pencil terminal pointer menu square checked moon stopc bulb agent wrench dots risk").split(" ");

// ---------- tokens

test("TOKENS holds every colour, space and shape value of the reference palette, plus the mono font", () => {
  const { TOKENS } = lib("dashboard", "tokens.js");
  for (const [name, value] of Object.entries(VALUES)) assert.equal(TOKENS[name], value, `--${name}`);
  assert.match(TOKENS.mono, /JetBrains Mono.*ui-monospace.*Cascadia Mono/);
});

// rewritten for #365 part 2 (docs/specs/dashboard-components.md, Test plan: "the mirror test becomes rootCss() equals
// TOKENS"): the :root is generated from TOKENS, a theme's overrides follow it
test("rootCss() is a :root with every TOKENS entry, then the theme's overrides", () => {
  const { TOKENS, rootCss, themeCss } = lib("dashboard", "tokens.js");
  const root = squash(rootCss());
  assert.match(root, /^:root\{/);
  for (const [name, value] of Object.entries(TOKENS)) assert.ok(root.includes(`--${name}:${squash(value)}`), `:root lacks --${name}`);
  const theme = { accent: "#ff0000" };
  assert.equal(squash(rootCss(theme)), squash(rootCss() + themeCss(theme)));
});

test("look.css carries no palette copy (no custom property defined); dark only", () => {
  const { rootCss } = lib("dashboard", "tokens.js");
  assert.deepEqual(squash(css().replace(/\/\*[\s\S]*?\*\//g, "")).match(/--[\w-]+:/g) ?? [], [], "look.css defines custom properties");
  assert.match(squash(rootCss() + css()), /color-scheme:dark/);
  assert.doesNotMatch(css(), /data-theme\s*=\s*["']?light|prefers-color-scheme\s*:\s*light/);
});

// ---------- stages

test("every core stage has a mark with its colour, one glyph, soft and ink values; the tokens follow the marks", () => {
  const { STAGE_IDS } = lib("story", "stages.js");
  const { STAGE_MARKS, stageMark } = lib("dashboard", "stages.js");
  const { TOKENS } = lib("dashboard", "tokens.js");
  assert.deepEqual(Object.keys(MARKS).sort(), [...STAGE_IDS].sort(), "the table covers each core stage");
  for (const id of STAGE_IDS) {
    const [colour, glyph, soft, ink] = MARKS[id];
    assert.deepEqual(STAGE_MARKS[id], { colour, glyph, soft, ink }, id);
    assert.equal([...glyph].length, 1);
    assert.equal(TOKENS[`stage-${id}`], colour);
    assert.equal(TOKENS[`stage-${id}-soft`], soft);
    assert.equal(TOKENS[`stage-${id}-ink`], ink);
    assert.ok(squash(lib("dashboard", "tokens.js").rootCss()).includes(`--stage-${id}:${colour}`), `rootCss lacks --stage-${id}`); // #365 part 2: was look.css
  }
  assert.deepEqual(stageMark("a-project-stage"), { colour: "#38bdf8", glyph: "◍", soft: "#16303d", ink: "#8fd3f5" });
});

test("stageGlyph is a 16 px stage-glyph SVG per stage and writes nothing user-given; colourOf reads the marks", () => {
  const { STAGE_IDS } = lib("story", "stages.js");
  const { stageGlyph } = lib("dashboard", "stages.js");
  const { colourOf } = lib("dashboard", "html.js");
  for (const id of STAGE_IDS) {
    const svg = stageGlyph(id);
    assert.match(svg, /^<svg class="stage-glyph" width="16" height="16"[^>]*aria-hidden="true">/, id);
    assert.equal(colourOf(id), MARKS[id][0], `colourOf(${id})`);
  }
  assert.equal(colourOf("a-project-stage"), "#38bdf8");
  const hostile = stageGlyph('"><script>alert(1)</script>');
  assert.doesNotMatch(hostile, /script|alert|"><|onerror/);
});

// ---------- icons

test("ICON_NAMES lists the 49 names and each draws an SVG with shapes", { timeout: 120000 }, () => {
  const { ICON_NAMES, icon } = lib("dashboard", "html.js");
  assert.deepEqual([...ICON_NAMES].sort(), [...ICONS].sort());
  for (const name of ICONS) {
    const svg = icon(name);
    assert.match(svg, /^<svg class="ico" width="16" height="16" viewBox="0 0 24 24"/, name);
    assert.match(svg, /<(path|circle|rect|polygon|line|polyline)\b/, `${name} draws nothing`);
  }
  assert.match(icon("undo", 24), /width="24" height="24"/);
});

test("icon writes nothing user-given: an unknown or inherited name draws an empty box, a bad size becomes 16", () => {
  const { icon } = lib("dashboard", "html.js");
  for (const name of ["constructor", "__proto__", "toString", "hasOwnProperty", '"><script>alert(1)</script>', 'x" onload="alert(1)']) {
    assert.match(icon(name), /^<svg [^>]*><\/svg>$/, `icon(${name})`);
    assert.doesNotMatch(icon(name), /script|alert|onload|function|native code/);
  }
  for (const size of ['"><b>hi</b>', "99999", "-3", NaN, undefined, {}, "16\" onload=\"x"]) {
    const svg = icon("x", size);
    assert.match(svg, /width="16" height="16"/, `size ${String(size)}`);
    assert.doesNotMatch(svg, /<b>|onload/);
  }
});

// ---------- the shell, through the server

async function page(t, extra, route = "/", prepare, status = 200) {
  const where = project(t, { config: minimalConfig(extra) });
  prepare?.(where);
  const dashboard = lib("dashboard", "server.js").createDashboard({ root: where.main, port: 0, token: TOKEN, user: "alice" });
  await dashboard.listen();
  t.after(() => dashboard.close());
  const port = dashboard.address().port;
  return new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: route, headers: { host: `127.0.0.1:${port}` } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => { assert.equal(res.statusCode, status, body.slice(0, 200)); resolve(body); });
    }).on("error", reject);
  });
}
const groups = (html) => {
  const side = /<aside class="side">[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
  const more = /<details class="more" open><summary>More<\/summary>([\s\S]*?)<\/details>/.exec(side);
  return { main: more ? side.slice(0, more.index) : side, more: more?.[1] ?? null };
};

// rewritten for #342 (final-board.html, its sidebar): one flat list, Board, Inbox, To-do list, Checks, Runs, What changed;
// no More fold; the pages that hide on a phone are marked `wide`
test("the sidebar is one list (Board, Inbox, To-do list, Codex, Checks, Runs, What changed), no More fold; the shown page is lit", async (t) => {
  // Codex on by config, not by a `codex` found on this machine's PATH ("auto")
  const { main, more } = groups(await page(t, { codex: { enabled: true } }, "/checks"));
  assert.equal(more, null, "no More fold");
  const hrefs = [...main.matchAll(/<a class="nav[^"]*" href="([^"]+)"/g)].map((hit) => hit[1]);
  assert.deepEqual(hrefs, ["/", "/#inbox", "/todo", "/codex", "/checks", "/runs", "/changes"], "Codex inbox when Codex is on");
  assert.match(main, /class="nav on wide" href="\/checks"/, "the shown page is lit");
  assert.equal((main.match(/class="nav on/g) || []).length, 1);
});

test("there is no Today page: /today is 404", async (t) => {
  await page(t, {}, "/today", undefined, 404);
});

test("the head shows 'N agents · M checks running'", async (t) => {
  const agents = (where) => fs.writeFileSync(path.join(where.main, ".trickster", "agents-active.json"), JSON.stringify([
    { role: "builder", job: "#3 Search", since: new Date(Date.now() - 600000).toISOString() },
    { role: "test-writer", job: "#1 Cart", since: new Date(Date.now() - 300000).toISOString() },
  ]));
  const html = await page(t, {}, "/", (where) => { fs.mkdirSync(path.join(where.main, ".trickster"), { recursive: true }); agents(where); });
  // rewritten for #342 (docs/specs/board-redesign.md, Header): the live facts `[data-live-facts]` in the middle zone
  const facts = (one) => /<(\w+)\b[^>]*\sdata-live-facts\b[^>]*>([^<]*)<\/\1>/.exec(one)?.[2] ?? "";
  assert.match(facts(html), /^2 agents · 0 checks running$/);
  const quiet = await page(t, {});
  assert.match(facts(quiet), /^0 agents · 0 checks running$/);
});

// ---------- the project theme

// rewritten for #365 part 2 (Spec values, `:root`): the style tag always carries rootCss(theme), the overrides last
test("a project theme overrides any token (a core one, a stage one) in a style tag after the stylesheets", async (t) => {
  const { rootCss } = lib("dashboard", "tokens.js");
  const theme = { accent: "#ff0000", "stage-building": "#00ff00" };
  const html = await page(t, { dashboard: { theme } });
  const link = html.lastIndexOf('rel="stylesheet"');
  const style = /<style data-theme>([^<]*)<\/style>/.exec(html);
  assert.ok(style && link >= 0 && style.index > link, "theme style missing or before the stylesheets");
  assert.equal(squash(style[1]), squash(rootCss(theme)));
  assert.match(squash(style[1]), /:root\{--accent:#ff0000;--stage-building:#00ff00;?\}$/);
  assert.equal(squash(/<style data-theme>([^<]*)<\/style>/.exec(await page(t, {}))?.[1] ?? ""), squash(rootCss()), "no theme: the generated :root alone");
});

test("the page links the SHEETS list in order and the server serves each sheet (#365 part 2)", async (t) => {
  const { SHEETS } = lib("dashboard", "shell.js");
  const linked = [...(await page(t, {})).matchAll(/<link rel="stylesheet" href="\/assets\/([\w.-]+)">/g)].map((hit) => hit[1]);
  assert.deepEqual(linked, SHEETS);
  for (const name of SHEETS) assert.equal(typeof await page(t, {}, `/assets/${name}`), "string", name);
});

test("themeCss keeps only known tokens with safe values", () => {
  const { themeCss } = lib("dashboard", "tokens.js");
  assert.equal(squash(themeCss({ accent: "#f00", bogus: "#fff", bg: "red;}body{display:none", text: "</style><script>", panel: "url(//x)", mono: '"Fira Code", monospace' })),
    squash(':root{--accent:#f00;--mono:"Fira Code", monospace}'));
  assert.equal(themeCss({}), "");
  assert.equal(themeCss(undefined), "");
});

test("the config check refuses an unknown theme token or an unsafe value, naming the key", () => {
  const { validateConfig } = lib("lib", "config.js");
  const errors = (theme) => validateConfig({ version: 1, trickster: require("./helpers/project").PIN, dashboard: { theme } });
  assert.deepEqual(errors({ accent: "#ff0000", "stage-spec": "#123456" }), []);
  assert.ok(errors({ bogus: "#fff" }).some((line) => /dashboard\.theme\.bogus/.test(line)));
  for (const bad of ["red;}", "a{b}", "</style>", "url(//x)", "x".repeat(201), ""]) {
    assert.ok(errors({ accent: bad }).some((line) => /dashboard\.theme\.accent/.test(line)), JSON.stringify(bad));
  }
});

// ---------- neutrality

test("the files part 1 adds or changes carry no first-project word and no personal path", () => {
  const words = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"], ["\\bb", "ot\\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");
  const personal = /[A-Za-z]:[\\/]+Users[\\/]+\w|\/home\/\w|\bDesk[t]op\b|tools[\\/]dashboard/;
  const files = ["docs/specs/dashboard.md", "test/dashboard-part1.test.js", "scripts/dashboard/tokens.js", "scripts/dashboard/stages.js",
    "scripts/dashboard/html.js", "scripts/dashboard/shell.js", "scripts/dashboard/assets/look.css", "scripts/lib/config.js"];
  for (const file of files) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} is missing`);
    assert.doesNotMatch(read(...file.split("/")), words, file);
    assert.doesNotMatch(read(...file.split("/")), personal, file);
  }
});
