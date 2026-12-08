// The id pill component (#406 part 4): a story id with its stage glyph, round or tag shape.
const { esc } = require("../html");
const { STAGE_MARKS, stageGlyph } = require("../stages");
const SHAPES = Object.freeze(["round", "tag"]);

function idPill({ id, stage, href, shape = "round", title, sprite } = {}) {
  const known = typeof stage === "string" && Object.hasOwn(STAGE_MARKS, stage);
  const look = SHAPES.includes(shape) ? shape : "tag";
  const tag = href ? "a" : "span";
  const colours = known && look === "round" ? ` style="color:var(--stage-${stage}-ink);background:var(--stage-${stage}-soft);border-color:color-mix(in srgb,var(--stage-${stage}) 40%,transparent)"` : "";
  return `<${tag} class="id-pill" data-ui="id-pill" data-shape="${look}"${known ? ` data-stage="${stage}"` : ""}${href ? ` href="${esc(href)}"` : ""}${title == null ? "" : ` title="${esc(title)}"`}${colours}>${known && look === "round" ? stageGlyph(stage, sprite) : ""}#${esc(String(id))}</${tag}>`;
}

module.exports = { idPill, SHAPES };
