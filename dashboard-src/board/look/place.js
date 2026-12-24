// Where the quick look stands (docs/specs/board-follow-ups.md, value 5): on the side with more room, shrunk to it; it lies over its line
// only when no side has 560 px. Under a full-width line, at its right.
const GAP = 12, MIN = 560;

/** `at` the line's box, `height` the look's own; `slim`: a look without pictures */
export function placeAt(at, { wide, high, height, slim }) {
  const right = wide - at.right - 2 * GAP, left = at.left - 2 * GAP, room = Math.max(right, left), full = at.width > wide / 2;
  const width = slim ? Math.min(388, wide - 2 * GAP) : !full && room >= MIN ? Math.min(1240, room) : Math.min(860, wide - 2 * GAP);
  const x = full ? at.right - width : right >= left ? at.right + GAP : at.left - GAP - width;
  const under = at.bottom + height + GAP <= high || at.top < height + GAP ? at.bottom : at.top - height;
  return { width, left: Math.min(Math.max(GAP, x), wide - width - GAP), top: Math.max(GAP, Math.min(full ? under : at.top, high - height - GAP)) };
}
