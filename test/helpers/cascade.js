// The cascade reader of the dashboard part 3 parity tests (#85): the served style sheets (look, board, ui, ui-pages)
// and the rules that reach an element of the rendered Board, given its chain of enclosing start tags.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { elements, attr, text, ROOT } = require("./board3");

const { SHEETS: SERVED } = require(path.join(ROOT, "scripts", "dashboard", "shell.js"));
const { TOKENS } = require(path.join(ROOT, "scripts", "dashboard", "tokens.js"));
// The served sheets the parity tests read, in served order (board-truth.css and panel.css style no Board card)
const SHEETS = SERVED.filter((name) => ["look.css", "board.css", "ui.css", "ui-pages.css"].includes(name));
// font-size and radius tokens resolve to their px value, so a font shorthand still yields its size
const CSS = SHEETS.map((name) => fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", name), "utf8")).join("\n")
  .replace(/var\(--((?:fs|r)-[\w]+|radius)\)/g, (whole, name) => TOKENS[name] ?? whole)
  .replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
const declsOf = (body) => Object.fromEntries(body.split(";").map((one) => one.split(/:(.*)/s)).filter(([key, value]) => key && value).map(([key, value]) => [key.trim().toLowerCase(), value.replace(/!important/, "").trim()]));
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((hit, order) => ({ selectors: hit[1].trim().split(","), decls: declsOf(hit[2]), order }));
const PAGE = '<div class="board-page">';
const tagOf = (start) => /^<(\w+)/.exec(start)[1].toLowerCase();
const classes = (start) => (attr(start, "class") || "").split(/\s+/).filter(Boolean);
/** Does one compound selector (`a.x[data-y=z]`) match the start tag */
function compound(sel, start) {
  const tag = /^[a-z][\w-]*/i.exec(sel)?.[0], id = /#([\w-]+)/.exec(sel)?.[1];
  if (!/^[a-z*]|[.[#]/i.test(sel) || (tag && tag.toLowerCase() !== tagOf(start)) || (id && attr(start, "id") !== id)) return false;
  if (![...sel.matchAll(/\.([\w-]+)/g)].every(([, name]) => classes(start).includes(name))) return false;
  return [...sel.matchAll(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g)].every(([, name, value]) => value === undefined ? new RegExp(`\\s${name}(?=[\\s=>])`).test(start) : attr(start, name) === value);
}
const specificity = (sel) => 10000 * (sel.match(/#/g) || []).length + 100 * (sel.match(/[.[]/g) || []).length + (sel.match(/(?:^|[\s>])[a-z]/gi) || []).length;
/** The element's own declarations: matching rules by specificity then order, its inline style last */
function own(chain) {
  const start = chain.at(-1), above = chain.slice(0, -1), hits = [];
  for (const rule of RULES) {
    const scores = rule.selectors.map((sel) => sel.trim()).filter((sel) => sel && !/:/.test(sel)).filter((sel) => {
      const parts = sel.split(/\s*>\s*|\s+/).filter(Boolean);
      return compound(parts.pop(), start) && parts.every((one) => above.some((up) => compound(one, up)));
    }).map(specificity);
    if (scores.length) hits.push({ rule, score: Math.max(...scores) });
  }
  const merged = Object.assign(tagOf(start) === "b" ? { "font-weight": "700" } : {}, ...hits.sort((a, b) => a.score - b.score || a.rule.order - b.rule.order).map((hit) => hit.rule.decls), declsOf(attr(start, "style") || ""));
  if (merged.font) { merged["font-size"] = /(\d+(?:\.\d+)?px)/.exec(merged.font)?.[1]; merged["font-weight"] = /\b([1-9]00)\b/.exec(merged.font)?.[1] || "400"; }
  return merged;
}
/** The element's look: its own declarations over colour and font inherited down the chain (outer to inner start tags) */
// shortcut: a cascade of class, tag and attribute selectors only (no pseudo classes, no sibling combinators); upgrade if a rule needs them.
function look(chain) {
  const inherited = {};
  chain.forEach((_, index) => { const mine = own(chain.slice(0, index + 1)); for (const key of ["color", "font-size", "font-weight"]) if (mine[key]) inherited[key] = mine[key]; });
  return { ...own(chain), ...inherited };
}
/** Every element of `html` with its chain of enclosing start tags (outer first) */
function nodes(html, prefix = [PAGE]) {
  const found = [];
  for (const hit of html.matchAll(/<(\w+)\b[^>]*>/g)) {
    const whole = elements(html.slice(hit.index), `^<${hit[1]}\\b`, hit[1])[0];
    if (whole) found.push({ at: hit.index, end: hit.index + whole.length, start: hit[0], html: whole });
  }
  return found.map((node) => ({ ...node, chain: [...prefix, ...found.filter((up) => up.at < node.at && up.end >= node.end).map((up) => up.start), node.start] }));
}
/** The smallest element whose text matches `re`; none: the test fails naming it */
const find = (html, re, prefix) => { const hit = nodes(html, prefix).filter((node) => re.test(text(node.html))).sort((a, b) => a.html.length - b.html.length)[0]; assert.ok(hit, `no element with text ${re}`); return hit; };
const height = (d) => d.height || d["min-height"];
const isBare = (value) => value === undefined || /^(none|0|0px|transparent)$/.test(value);

module.exports = { SHEETS, PAGE, declsOf, tagOf, classes, own, look, nodes, find, height, isBare };
