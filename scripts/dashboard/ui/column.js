// The column component (#406 part 9): a stage's head over its cards, or the slim box of a stage with none; gridOf is the one
// width rule of a stage row. `cards` and `actions` are HTML the caller built from escaped parts; the rest is text.
const { esc } = require("../html");
const { stageGlyph, stageColour, drawable } = require("../stages");
const { dataAttrs } = require("./data-attrs");

const OWN = /^data-(ui|stage|empty)$/;

function column({ stage, count, cards, empty, actions, data } = {}) {
  const known = drawable(stage) ? stage.id : null, id = known ? esc(known) : "";
  const label = esc(stage?.label ?? ""), n = esc(count ?? 0);
  const attrs = `data-ui="column" data-stage="${id}"${dataAttrs(data, true, OWN)} style="--c:${stageColour(known)}"`;
  if (!cards) {
    const tag = empty?.href ? "a" : "div";
    return `<${tag} ${attrs} data-empty="true"${empty?.href ? ` href="${esc(empty.href)}"` : ""}${empty?.title ? ` title="${esc(empty.title)}"` : ""}>${stageGlyph(known)}<span>${label}</span><b>${n}</b></${tag}>`;
  }
  return `<section ${attrs} data-col="${id}" data-column="${id}"><header data-col-head="${id}">${stageGlyph(known)}<b>${label}</b><span data-slot="count">${n}</span>${actions ?? ""}</header>`
    + `<div data-slot="cards" data-scroll>${cards}</div></section>`;
}

/** The grid columns of a stage row: equal widths for the filled stages, a slim slot for each empty one */
const gridOf = (filled, { min = 200, slim = 78 } = {}) => (filled.length ? filled : [true]).map((one) => (one ? `minmax(${Number(min)}px,1fr)` : `${Number(slim)}px`)).join(" ");

module.exports = { column, gridOf };
