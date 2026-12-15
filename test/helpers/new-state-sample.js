// A large state fixture for the new dashboard data and read-count tests.
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig } = require("./project");
const { lib } = require("./dashboard-live");
/** 500 stories (30% Inbox, 30% Done, the rest To do or building) and 7000 facts on the building ones */
function big(t, { stories = 500, facts = 7000 } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
  const { openStore } = lib("story", "store.js");
  const { addStory, setStory } = lib("story", "stories.js");
  const store = openStore(where.main);
  const at = Date.now();
  const branches = {};
  store.change((list) => {
    let next = list;
    for (let n = 1; n <= stories; n++) {
      const slot = n % 10;
      const added = addStory(next, { title: `Story ${n} with a title of some length`, doneWhen: ["x"], kind: n % 2 ? "feature" : "fix", stage: slot < 3 ? "inbox" : "todo" }, { by: "you", now: at });
      if (added.error) throw new Error(`fixture: ${added.error}`);
      next = added.list;
      const fields = slot >= 3 && slot < 6 ? { stage: "done" } : slot >= 6 && slot < 9 ? { branch: `feature/a-${added.item.id}-x` } : null;
      if (!fields) continue;
      const set = setStory(next, String(added.item.id), fields, { by: "you", now: at + 1 });
      if (set.error) throw new Error(`fixture: ${set.error}`);
      next = set.list;
      if (fields.branch) branches[fields.branch] = { head: "a".repeat(40), ahead: 1 };
    }
    return { status: 200, list: next };
  });
  lib("story", "view.js").writeView(store.dir, { at: new Date(at).toISOString(), prs: {}, branches });
  const items = store.read().items;
  const building = items.filter((one) => one.link?.branch);
  const lines = [];
  const roles = ["test-writer", "builder"];
  const kinds = ["agent-started", "tests-written", "agent-started", "built", "approved", "queued", "agent-stopped"];
  for (let n = 0; n < facts; n++) {
    const item = building[n % building.length];
    const kind = kinds[Math.floor(n / building.length) % kinds.length];
    const data = kind === "agent-started" ? { role: roles[Math.floor(n / building.length / 2) % 2] } : kind === "tests-written" ? { branch: "b", commit: "c", failing: 1 } : {};
    lines.push(JSON.stringify({ ts: new Date(at - (facts - n) * 60000).toISOString(), story: `${store.clone()}-${item.id}`, kind, by: "claude", data }));
  }
  fs.writeFileSync(store.factsFile, `${lines.join("\n")}\n`);
  return { ...where, store, items, inbox: items.filter((one) => one.stage === "inbox"), done: items.filter((one) => one.stage === "done"), building };
}

module.exports = { big };
