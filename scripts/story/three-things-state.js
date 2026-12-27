// #1192, the format 23 step: what it reads of the state folder, and the one thing it writes there beside the list
// (three-things-migration.js). Tests: test/unit/three-things.test.js, test/install/three-things-update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Facts = require("./facts");
const Waits = require("./waits");
const { cloneIdOf } = require("./clone");
const { localIdOf } = require("./sync");

/** What convert() asks of the state folder. An old merge of an open story has no `files`: read once from git (`specs`: those found) */
function contextOf(dir, list, root = path.dirname(dir)) {
  const { facts } = Facts.readFacts(Facts.factsFileOf(dir));
  const letter = cloneIdOf(dir);
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const mine = (fact) => localIdOf(fact, letter);
  const merged = new Map(), specs = new Set(), agreed = new Set();
  for (const fact of facts) {
    const item = byId.get(mine(fact));
    if (!item) continue;
    if (fact.kind === "spec-agreed") agreed.add(item.id);
    if (fact.kind !== "merged") continue;
    // a main's own PR with only specs is what the table asks about, also for a main of kind docs whose spec no fact names
    const read = fact.data?.files || item.resolution ? fact : Facts.withFiles(root, fact, { kind: item.level === "main" ? undefined : item.kind, own: facts.filter((one) => mine(one) === item.id) });
    if (read !== fact && read.data.files === "specs") specs.add(JSON.stringify(fact));
    merged.set(item.id, [...(merged.get(item.id) || []), read]);
  }
  const Config = require("../lib/config");
  const waitDays = Waits.waitDaysOf({ root, config: Config.loadConfig(root) || Config.withDefaults({}) });
  return { merged, agreed, specs, waitDays, view: require("./view").readView(dir), now: Waits.clock()() };
}

/** A merge found to hold only specs is written into its fact, else the next read counts it as work and closes the story */
function keepSpecs(dir, specs) {
  if (!specs.size) return;
  const file = Facts.factsFileOf(dir);
  const read = () => fs.readFileSync(file, "utf8");
  for (;;) {
    const before = read();
    const text = before.split("\n").map((line) => {
      let fact;
      try { fact = JSON.parse(line); } catch { return line; }
      return specs.has(JSON.stringify(fact)) ? JSON.stringify({ ...fact, data: { ...fact.data, files: "specs" } }) : line;
    }).join("\n");
    fs.writeFileSync(`${file}.tmp`, text);
    // a hook appends facts without a lock: one that arrived meanwhile is read again, never written over
    // shortcut: an append between this read and the rename is still lost; a lock in appendFact when that shows
    if (read() === before) break;
  }
  fs.renameSync(`${file}.tmp`, file);
}

module.exports = { contextOf, keepSpecs };
