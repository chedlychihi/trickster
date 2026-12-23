// The plan-features world (test/story/plan-features.test.js): a story project with main stories, parts and a loose story, and readers of the shown plan.
const assert = require("node:assert/strict");
const { intake } = require("./retro-intake");
const { openStore } = require("../../scripts/story/store");

/** main stories #1-#4; #1 has the parts #5 #6 #7; #8 stands alone */
function world(t, config = {}) {
  const p = intake(t, { story: false, config });
  for (let at = 1; at <= 4; at += 1) p.ok("add", `Feature ${at} é`, "--kind", "docs");
  for (let at = 5; at <= 7; at += 1) p.ok("add", `Part ${at} ü`, "--kind", "docs", "--parent", "1");
  p.ok("add", "Loose é", "--kind", "docs");
  assert.equal(openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id <= 4 ? { ...one, level: "main" } : one)) } })).status, 200);
  p.ordered = () => openStore(p.main).read().items.filter((one) => !one.inbox).sort((a, b) => a.order - b.order).map((one) => one.id);
  p.item = (id) => openStore(p.main).read().items.find((one) => one.id === id);
  p.refused = (args, pattern) => {
    const before = JSON.stringify(p.list());
    const done = p.run(...args);
    assert.equal(done.status, 1, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, pattern, args.join(" "));
    assert.equal(JSON.stringify(p.list()), before, `${args.join(" ")}: a refusal writes nothing`);
    return done.stderr;
  };
  p.start = (id) => p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "builder", description: "job é", prompt: `Job card on story #${id}, branch feature/x.` } });
  return p;
}

const dated = (change) => assert.ok(Number.isFinite(Date.parse(change.at)), `dated: ${JSON.stringify(change)}`);
/** the cells of each table line, the feature table's header, and the table's rows as cells */
const cells = (line) => line.split("|").map((one) => one.trim()).filter(Boolean);
const HEAD = "#,Feature,Done,Added,Taken out";
const shownPlan = (p) => {
  const lines = p.ok("status", "--no-file").replace(/\r/g, "").split("\n");
  const head = lines.findIndex((line) => String(cells(line)) === HEAD);
  assert.ok(head >= 0, `no feature table:\n${lines.join("\n")}`);
  const end = lines.findIndex((line, at) => at > head && !line.includes("|"));
  const rows = lines.slice(head + 2, end < 0 ? undefined : end).map(cells);
  const row = (id) => rows.find((one) => new RegExp(`#${id}\\b`).test(one[1])) || [];
  return { lines, head, rows, row, text: lines.join("\n") };
};
const merge = (p, id, pr) => openStore(p.main).record({ story: String(id), kind: "merged", by: "watcher", via: "tool", data: { pr } });

module.exports = { world, dated, shownPlan, merge };
