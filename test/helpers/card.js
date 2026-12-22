// The one builder of a valid job card (docs/specs/job-cards-good-enough-for-agents.md, "Card shape"). Defaults are the spec's full card.
const BRIEF = [["Goal", "The cart shows the total the shop charges."], ["Why now", "Rounding happens per line; customers see a cent too much."],
  ["Done when", "The total matches the invoice for every cart in the fixtures."]];
const STEPS = [["`total()` rounds once, after the sum", "`src/cart.js`", "`test/cart.test.js`"], ["Change note", "`docs/changes/12-total.md` (new)", "none: docs"]];
const KNOW = [["Spec", "`docs/specs/cart.md`, Spec values"], ["Reuse", "`money()` in `src/money.js`"], ["Traps", "amounts are integers of cents"],
  ["Don't touch", "`src/invoice/**`"], ["Work in", "branch `fix/12-total`, worktree `<scratchpad>/cart-total`"], ["Also run", "`test/invoice.test.js`"]];
const RISK = [["crash halfway", "none: pure function"], ["stale state", "none: no state"], ["two at once", "none: no state"],
  ["a resumed agent", "none: one commit"], ["a manual change", "`test/cart.test.js`"], ["First real run", "a dry run on a copied cart"]];

const table = (header, rows) => [header, header.replace(/[^|]+/g, "---"), ...rows.map((cells) => `| ${cells.join(" | ")} |`)].join("\n");
const stepsTable = (rows = STEPS) => table("| # | Change | File | Test |", rows.map((cells, at) => [at + 1, ...cells]));
const knowTable = (rows = KNOW) => table("| Know this | |", rows);
const riskTable = (rows = RISK) => table("| Can fail | Test |", rows);

/** A card; each part replaces the default, [] drops its table (`brief`: [] drops the lines) */
function cardText({ brief = BRIEF, steps = STEPS, know = KNOW, risk = RISK } = {}) {
  const head = ["# Cart total rounds wrong (#12)", ...brief.map(([name, text]) => `${name.padEnd(11)}${text}`)].join("\n");
  return `${[head, steps.length && stepsTable(steps), know.length && knowTable(know), risk.length && riskTable(risk)].filter(Boolean).join("\n\n")}\n`;
}

/** A `Know this` list with one row added, replaced or (value null) dropped */
const knowWith = (name, value) => [...KNOW.filter(([one]) => one !== name), ...(value === null ? [] : [[name, value]])];

/** A card of one step per file */
const cardFor = (files, parts = {}) => cardText({ steps: files.map((file) => ["`total()` rounds once", `\`${file}\``, "`test/cart.test.js`"]), ...parts });

/** The short card most fixtures save: one step per file, `src/core/` barred, no risk table unless given rows */
const smallCard = ({ files = ["src/cart.js"], change = "The cart total", check = "`test/cart.test.js`", risk = [], know = [] } = {}) => cardText({
  steps: files.map((file) => [change, `\`${file}\``, check]), risk,
  know: [["Don't touch", "`src/core/`"], ["Work in", "branch `feature/x`, worktree `<scratchpad>/x`"], ...know],
});
const FIRST_RUN = [["First real run", "a stale-branch test: a branch behind its base"]];

/** A card as an older version saved it: the eight sections */
const oldCard = ({ files = ["src/cart.js"], extra = "" } = {}) => ["## Problem\nThe cart total is wrong.", `## Files\n${files.map((one) => `- \`${one}\``).join("\n")}`,
  `## Build\n- The total in \`${files[0]}\``, "## Tests\n- `test/cart.test.js`: the total", "## Spec values\n- none", "## Don't touch\n- `src/invoice/`",
  "## Done\n- tests pass", "## You'd accept when\n- the total shows", extra].filter(Boolean).join("\n\n");

module.exports = { BRIEF, STEPS, KNOW, RISK, stepsTable, knowTable, riskTable, cardText, knowWith, cardFor, oldCard, smallCard, FIRST_RUN };
