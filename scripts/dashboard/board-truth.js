// Board part 2 rules (docs/specs/board-redesign-part2.md "Board model", "Cards"): a story whose PR is in the open-PR read is
// drawn in Merge, and a sub-story titled "<text> part N: <name>" is named "Part N · Name". Pure; texts are escaped where drawn.
// Tests: test/board-truth.test.js, test/board-truth-rail.test.js.
const { mainOf } = require("./filters");

const PART = /^(?:.*\s)?part\s+(\d+[a-z]?)\s*:\s*(\S.*)$/i;
/** { n, name } of a story under a main story titled "<text> part N: <name>", else null (a loose story is never a Part) */
function partOf(item, items) {
  const found = PART.exec(String(item.title ?? "").trim());
  return found && mainOf(item, items) ? { n: found[1], name: found[2][0].toUpperCase() + found[2].slice(1) } : null;
}
/** "Part 3 · Facts by tools", or null when the title has no part */
const partName = (item, items) => { const part = partOf(item, items); return part && `Part ${part.n} · ${part.name}`; };

/** Is the PR in the open-PR read (state.prs: [{ number }], null while unknown)? */
const prListed = (pr, prs) => Boolean(pr) && Array.isArray(prs) && prs.some((one) => !one.draft && String(one.number) === String(pr));
const MOVES = ["spec", "tests", "building", "checks"];
/** A story in Spec, Build or Checks whose PR is open waits in Merge; an unknown read (null) moves nothing */
const mergedByPr = (item, prs) => MOVES.includes(item.stage) && prListed(item.link?.pr, prs);

module.exports = { partOf, partName, prListed, mergedByPr };
