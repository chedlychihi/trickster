// Dashboard theme rules (#59 part 1, kept by #943): themeCss keeps only known tokens with safe values, the config
// check refuses an unknown theme token or an unsafe value, a project theme is written after the stylesheets.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, serve, ask, lib } = require("../helpers/dashboard-live");
const { PIN } = require("../helpers/project");

const squash = (text) => text.replace(/\s+/g, "");

test("themeCss keeps only known tokens with safe values", { timeout: 60000 }, () => {
  const { themeCss } = lib("dashboard", "tokens.js");
  assert.equal(squash(themeCss({ accent: "#f00", bogus: "#fff", bg: "red;}body{display:none", text: "</style><script>", panel: "url(//x)", mono: '"Fira Code", monospace' })),
    squash(':root{--accent:#f00;--mono:"Fira Code", monospace}'));
  assert.equal(themeCss({}), "");
  assert.equal(themeCss(undefined), "");
});

test("rootCss(theme) is the generated :root followed by the theme's overrides", { timeout: 60000 }, () => {
  const { TOKENS, rootCss, themeCss } = lib("dashboard", "tokens.js");
  const root = squash(rootCss());
  assert.match(root, /^:root\{/);
  for (const [name, value] of Object.entries(TOKENS)) assert.ok(root.includes(`--${name}:${squash(value)}`), `:root lacks --${name}`);
  const theme = { accent: "#ff0000" };
  assert.equal(squash(rootCss(theme)), squash(rootCss() + themeCss(theme)));
});

test("the config check refuses an unknown theme token or an unsafe value, naming the key", { timeout: 60000 }, () => {
  const { validateConfig } = lib("lib", "config.js");
  const errors = (theme) => validateConfig({ version: 1, trickster: PIN, dashboard: { theme } });
  assert.deepEqual(errors({ accent: "#ff0000", "stage-spec": "#123456" }), []);
  assert.ok(errors({ bogus: "#fff" }).some((line) => /dashboard\.theme\.bogus/.test(line)));
  for (const bad of ["red;}", "a{b}", "</style>", "url(//x)", "x".repeat(201), ""]) {
    assert.ok(errors({ accent: bad }).some((line) => /dashboard\.theme\.accent/.test(line)), JSON.stringify(bad));
  }
});

test("a project theme is written in a style tag after the stylesheets; no theme: the generated :root alone", { timeout: 60000 }, async (t) => {
  const { rootCss } = lib("dashboard", "tokens.js");
  const theme = { accent: "#ff0000", "stage-building": "#00ff00" };
  const themed = await ask(await serve(t, fixture(t, { extra: { dashboard: { theme } } }).main), "/");
  assert.equal(themed.status, 200);
  const link = themed.body.lastIndexOf('rel="stylesheet"');
  const style = /<style data-theme>([^<]*)<\/style>/.exec(themed.body);
  assert.ok(style && link >= 0 && style.index > link, "theme style missing or before the stylesheets");
  assert.equal(squash(style[1]), squash(rootCss(theme)));
  assert.match(squash(style[1]), /:root\{--accent:#ff0000;--stage-building:#00ff00;?\}$/);
  const plain = await ask(await serve(t, fixture(t).main), "/");
  assert.equal(squash(/<style data-theme>([^<]*)<\/style>/.exec(plain.body)?.[1] ?? ""), squash(rootCss()));
});
