// The dashboard's served style sheets as rules (#890): a pure read of the files in the served order, no server.
// rules() -> [{ sheet, media, selectors: [normalised selector], decls: { prop: value } }]; media is "" outside an @media block.
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./project");

const DASH = path.join(ROOT, "scripts", "dashboard");
const norm = (text) => text.replace(/\s*([>+~,:])\s*/g, "$1").replace(/\s+/g, " ").trim();

function parse(css, sheet, media, out) {
  let at = 0;
  while (at < css.length) {
    const open = css.indexOf("{", at);
    if (open < 0) break;
    let depth = 1, end = open + 1;
    while (end < css.length && depth) depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0, end += 1;
    const head = css.slice(at, open).trim(), body = css.slice(open + 1, end - 1);
    if (/^@media/.test(head)) parse(body, sheet, norm(head.replace(/^@media\s*/, "")).replace(/\s/g, ""), out);
    else if (!head.startsWith("@")) out.push({ sheet, media, selectors: head.split(",").map(norm),
      decls: Object.fromEntries(body.split(";").map((one) => one.split(/:(.*)/s)).filter(([prop, value]) => prop.trim() && value).map(([prop, value]) => [prop.trim(), value.trim()])) });
    at = end;
  }
}

function rules() {
  const shell = fs.readFileSync(path.join(DASH, "shell.js"), "utf8");
  const names = require(path.join(DASH, "shell.js")).SHEETS || [...shell.matchAll(/\/assets\/([\w-]+\.css)/g)].map((hit) => hit[1]);
  const out = [];
  for (const name of names) parse(fs.readFileSync(path.join(DASH, "assets", name), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), name, "", out);
  return out;
}

/** The rules (outside media unless `media` is given) with a selector that contains `part` (normalised the same way) */
const rulesFor = (part, media = "") => rules().filter((rule) => rule.media === media && rule.selectors.some((one) => one.includes(norm(part))));
/** Every value a declared property takes over those rules, in served order */
const valuesOf = (part, prop, media = "") => rulesFor(part, media).map((rule) => rule.decls[prop]).filter((value) => value != null);

module.exports = { rules, rulesFor, valuesOf };
