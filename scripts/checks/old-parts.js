// #1208 value 4 (docs/specs/refuse-early.md): which parts of a story a `--part` run judges. Used by old-tests.js (ship and
// end check) and, through it, built-gate.js. Tests: test/story/old-tests-reviews.test.js.
const { noTick } = require("../story/steps");

const list = (text) => String(text || "").toUpperCase().match(/[A-Z]/g) || [];
const letter = (step) => /^Part ([^\s:]+):/.exec(step.text)[1].toUpperCase();

/** The story's part letters: { all, open } (a ticked or dropped step is not open) */
function partsOf(item) {
  const steps = require("../story/spec-parts").partSteps(item);
  return { all: steps.map(letter), open: steps.filter((step) => !step.done && !noTick(step)).map(letter) };
}

/** The parts a `--part` run judges: "" (all) for the whole story and for its last open part; an unknown letter stays, to be refused */
function shipParts(item, parts) {
  const mine = list(parts), { all, open } = partsOf(item);
  return mine.length && (mine.some((part) => !all.includes(part)) || open.some((part) => !mine.includes(part))) ? mine.join(",") : "";
}

module.exports = { list, partsOf, shipParts };
