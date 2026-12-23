// Shared fixture of the parts tests (docs/specs/parts-as-stories.md #993, docs/specs/one-pr-per-story.md #1164): story #1 "Cart totals"
// on feature/x (checked out in p.wt) with a ready spec whose `## Parts` table has the given rows; `p.agreed(...flags)` runs
// `story spec-ready 1 <flags>`. Rows are [part, concern, items = 2]; `body` adds lines after the table (a `Split:` line).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { inbox, story } = require("./inbox-work");
const { readySpec, critic } = require("./spec-ready");

const TABLE = (rows) => ["| Part | One concern | Build items |", "|------|-------------|-------------|", ...rows.map(([part, concern, items = 2]) => `| ${part} | ${concern} | ${items} |`)].join("\n");
const THREE = [["A", "Reopen"], ["B", "Children made"], ["C", "Parent stage"]];
const SPEC = "docs/specs/ready-1.md";

/** `fields`: story #1's own fields (steps, doneWhen: []); `owner`: "agreed" writes the Owner line at once (for --still-right) */
function board(t, rows = THREE, items = [], owner = null, { fields = {}, body = "" } = {}) {
  const p = inbox(t, [story(1, { kind: "feature", title: "Cart totals", link: { branch: "feature/x" }, ...fields }), ...items]);
  const parts = { Parts: [TABLE(rows), body].filter(Boolean).join("\n\n"), Touches: "- `src/cart.js`\n\n**Gone or changed**: none: this sample only changes the cart" };
  const draft = readySpec(p, 1, { branch: "feature/x", critique: false, parts });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  readySpec(p, 1, { branch: "feature/x", at: draft.sha.slice(0, 9), owner, parts });
  p.agreed = (...flags) => p.cli(["spec-ready", "1", ...flags]);
  p.items = () => p.saved().items;
  p.child = (letter) => p.items().find((one) => one.parent === 1 && String(one.details).includes(`Part: ${SPEC} ${letter}`));
  p.steps = () => p.item(1).steps;
  p.edit = (change) => { const list = JSON.parse(fs.readFileSync(p.file, "utf8")); change(list); fs.writeFileSync(p.file, JSON.stringify(list, null, 2)); };
  p.head = () => p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  return p;
}
const say = (run) => `${run.stdout}\n${run.stderr}`;

module.exports = { board, say, TABLE, THREE, SPEC };
