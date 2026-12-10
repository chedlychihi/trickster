// Shared stage marks: colour, glyph, soft surface and ink. Extension stages use one neutral fallback.
const values = {
  inbox: ["#8a8f98", "◌", "#232427", "#a3a8b0"], todo: ["#b4bac4", "○", "#2a2c31", "#c9ced6"],
  spec: ["#a78bfa", "◔", "#2b2545", "#c4b5fd"], tests: ["#5e9bf5", "◑", "#1d2b40", "#9cc2ff"],
  building: ["#5e9bf5", "◑", "#1d2b40", "#9cc2ff"], checks: ["#e5b84a", "◕", "#3a3220", "#f2d98c"],
  look: ["#f2994a", "◉", "#3d2a1a", "#f8b67a"], merge: ["#2dd4bf", "●", "#173532", "#7ee8d9"],
  hold: ["#5c616b", "Ⅱ", "#1f2022", "#7d828b"], done: ["#8a8f98", "✔", "#1f2022", "#7d828b"],
};
const STAGE_MARKS = Object.freeze(Object.fromEntries(Object.entries(values).map(([id, [colour, glyph, soft, ink]]) =>
  [id, Object.freeze({ colour, glyph, soft, ink })])));
const EXTENSION = Object.freeze({ colour: "#38bdf8", glyph: "◍", soft: "#16303d", ink: "#8fd3f5" });
const known = (stage) => typeof stage === "string" && Object.hasOwn(STAGE_MARKS, stage);
const stageMark = (stage) => known(stage) ? STAGE_MARKS[stage] : EXTENSION;
/** A stage a component may draw: a core one by id, or the registry's extension stage */
const drawable = (stage) => Boolean(stage) && (stage.extension === true || known(stage.id));
// Only a known id reaches the CSS variable name; colourOf keeps returning the core hex value.
const stageColour = (stage) => known(stage) ? `var(--stage-${stage})` : EXTENSION.colour;

const PATHS = {
  spec: "M8 8V2A6 6 0 0 1 14 8Z", tests: "M8 8V2A6 6 0 0 1 8 14Z", building: "M8 8V2A6 6 0 0 1 8 14Z",
  checks: "M8 8V2A6 6 0 1 1 2 8Z", look: "M8 8V2A6 6 0 1 1 2 8Z", merge: "M8 8V2A6 6 0 1 1 3 11.5Z",
};

// The reference's 16 px stage drawing. Nothing supplied by a story is interpolated into the SVG.
function drawing(stage) {
  const colour = stageColour(stage);
  const base = `<circle cx="8" cy="8" r="6" fill="none" stroke="${colour}" stroke-width="1.6"${stage === "inbox" ? ' stroke-dasharray="2 2"' : ""}/>`;
  const path = typeof stage === "string" && Object.hasOwn(PATHS, stage) ? `<path d="${PATHS[stage]}" fill="${colour}"/>` : "";
  const detail = stage === "look" ? '<circle cx="8" cy="8" r="2" fill="var(--bg)"/>'
    : stage === "hold" ? `<path d="M6.4 5.5v5M9.6 5.5v5" stroke="${colour}" stroke-width="1.6"/>` : "";
  const body = stage === "done" ? `<circle cx="8" cy="8" r="6.8" fill="var(--stage-done-soft)"/><path d="M5 8.2l2 2 4-4.2" stroke="${colour}" stroke-width="1.7" fill="none"/>` : base + path + detail;
  return body;
}
/** The glyph inline, or (`sprite`, a core stage) pointing at the page's one drawing of it (glyphSymbols) */
function stageGlyph(stage, sprite = false) {
  const own = sprite && known(stage);
  return `<svg class="stage-glyph" width="16" height="16"${own ? "" : ' viewBox="0 0 16 16"'} aria-hidden="true">${own ? `<use href="#glyph-${stage}"/>` : `\n${drawing(stage)}`}</svg>`;
}
const glyphSymbols = () => Object.keys(STAGE_MARKS).map((id) => `<symbol id="glyph-${id}" viewBox="0 0 16 16">${drawing(id)}</symbol>`).join("");

module.exports = { STAGE_MARKS, stageMark, stageColour, stageGlyph, glyphSymbols, drawable };
