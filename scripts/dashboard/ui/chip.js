// The chip and pill components (#406 part 5): a chip is a labelled tag (kind, route, role, branch); a pill is a status count or word.
// An unknown tone, icon or status draws the neutral look and never reaches the markup.
const { esc, icon: drawIcon, ICON_NAMES } = require("../html");
const { STAGE_MARKS } = require("../stages");
const { STATUSES } = require("./dot");
const { dataAttrs } = require("./data-attrs");

const TONES = Object.freeze(["neutral", "muted", "faint", "accent", "you", "green", "red", "amber", "blue", "violet", "red-ink",
  "kind-feature", "kind-fix", "kind-docs", "kind-other", ...Object.keys(STAGE_MARKS).map((id) => `stage-${id}`)]);

function chip({ text, tone, icon, title, href, data, sprite } = {}) {
  const known = typeof tone === "string" && TONES.includes(tone) ? tone : "neutral";
  const glyph = typeof icon === "string" && ICON_NAMES.includes(icon);
  const tag = href ? "a" : "span";
  return `<${tag} data-ui="chip" data-tone="${known}"${glyph ? ` data-icon="${icon}"` : ""}${href ? ` href="${esc(href)}"` : ""}${dataAttrs(data, true)}${title == null ? "" : ` title="${esc(title)}"`}>${glyph ? drawIcon(icon, 12, sprite) : ""}${esc(text)}</${tag}>`;
}

function pill({ text, status } = {}) {
  const known = typeof status === "string" && Object.hasOwn(STATUSES, status) ? status : "faint";
  return `<span data-ui="pill" data-status="${known}">${esc(text)}</span>`;
}

module.exports = { chip, pill, TONES };
