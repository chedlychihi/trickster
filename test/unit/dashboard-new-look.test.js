// The measurable look rules of the new dashboard (docs/specs/new-dashboard.md, Spec values 10 and 11; story #405, part 2): text has a
// contrast of 4.5 or more in every pair of colours the built sheet sets; every movement takes 0.2 s or less, but the mark's fading
// light (docs/specs/board-follow-ups-motion.md); motion that is off, by the page's <html data-motion-off>, stops it all. Reads the built sheet scripts/dashboard/assets/app.css and tokens.js: colours come by name from tokens.js
// (`var(--name)`), so each pair resolves to two hex values. How it looks is judged by the picture check, never here.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { built, sources } = require("../helpers/new-sources");

const { TOKENS } = require(path.join(ROOT, "scripts", "dashboard", "tokens.js"));
const kinds = require(path.join(ROOT, "scripts", "dashboard", "ui", "kinds.json"));
const hex = (value) => {
  let v = String(value).trim();
  for (let i = 0; i < 6 && /^var\(--([\w-]+)\)$/.test(v); i += 1) v = String(TOKENS[/^var\(--([\w-]+)\)$/.exec(v)[1]]);
  return /^#[0-9a-f]{3}$|^#[0-9a-f]{6}$/i.test(v) ? v : null;
};
const luminance = (color) => {
  const n = color.slice(1), full = n.length === 3 ? [...n].map((c) => c + c).join("") : n;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/** The rules of a sheet outside any @media: [{ selector, body }] (a rule inside an @media block is read too, by its own braces) */
const rules = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@][^{}]*)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
const prop = (body, names) => names.map((name) => new RegExp(`(?:^|[;\\s])${name}\\s*:\\s*([^;]+)`).exec(body)?.[1]).find(Boolean);

test("the contrast of every pair of colours the built sheet sets, and of the text on the page's surfaces, is 4.5 or more", { timeout: 120000 }, () => {
  const css = built("app.css");
  const pairs = [];
  for (const { selector, body } of rules(css)) {
    if (/:disabled|\[disabled\]|\[aria-disabled/.test(selector)) continue; // a control that is off is exempt (WCAG 1.4.3)
    const fg = prop(body, ["color"]), bg = prop(body, ["background-color", "background"]);
    if (fg && bg && hex(fg.trim()) && hex(bg.trim())) pairs.push([`${selector} { color: ${fg.trim()}; background: ${bg.trim()} }`, hex(fg.trim()), hex(bg.trim())]);
  }
  for (const text of ["text", "muted", "colhead"]) for (const surface of ["bg", "panel", "card", "card-h"]) pairs.push([`${text} on ${surface}`, hex(TOKENS[text]), hex(TOKENS[surface])]);
  for (const tone of kinds.chip.tones) if (TOKENS[`${tone}-ink`] && TOKENS[`${tone}-soft`]) pairs.push([`${tone}-ink on ${tone}-soft`, hex(TOKENS[`${tone}-ink`]), hex(TOKENS[`${tone}-soft`])]);
  assert.ok(pairs.length > 20, "the sheet sets colours by their names");
  const low = pairs.filter(([, fg, bg]) => ratio(fg, bg) < 4.5).map(([what, fg, bg]) => `${what}: ${ratio(fg, bg).toFixed(2)}`);
  assert.deepEqual(low, [], "each pair above is under 4.5");
});

test("every movement takes 0.2 s or less but the mark's light, and the page's own switch, not the system alone, turns motion off", { timeout: 120000 }, () => {
  const css = built("app.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/var\(--(t-[\w-]+)\)/g, (all, name) => TOKENS[name] ?? all);
  const seconds = (text) => [...text.matchAll(/(-?\d*\.?\d+)(ms|s)\b/g)].map((m) => (m[2] === "ms" ? Number(m[1]) / 1000 : Number(m[1])));
  const slow = rules(css).filter(({ selector, body }) => {
    const limit = /mark/i.test(selector) ? 0.9 : 0.2;
    return [...body.matchAll(/(?:transition|animation)(?:-duration|-delay)?\s*:\s*([^;}]+)/g)].some((m) => seconds(m[1]).some((s) => s > limit + 1e-9));
  }).map(({ selector }) => selector);
  assert.deepEqual(slow, [], "over the limit");
  const off = rules(css).filter(({ selector }) => selector.includes("[data-motion-off]")).map(({ body }) => body).join(";");
  assert.match(off, /animation\s*:\s*none/, "motion off stops animations");
  assert.match(off, /transition\s*:\s*none/, "and transitions");
  assert.doesNotMatch(css, /prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{\s*\*\s*\{/, "the system alone stops nothing for a user who switched motion on");
  assert.ok(sources().every(({ text }) => !/scroll-behavior\s*:\s*smooth/.test(text)) || /scroll-behavior\s*:\s*auto/.test(off), "smooth scrolling is turned off with it");
});
