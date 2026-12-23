// `story restore [<copy>]` (Spec values 1-3): puts a checked copy of the list back, keeps the
// stories the copy lacks unless a removed or merged-into fact names them, and reconciles it with the facts (facts.jsonl never
// replaced); a damaged list is replaced under its lock and the stories added since the copy come back (restore.js, #1189).
// Refused for a subagent (TRICKSTER_AGENT or the call log, call-log.js). The move log went with the stored stage
// (workflow-simplify-part2.md Fix 7). Tests: test/story/story-list-safety.test.js, test/story/story-list-safety-fixes.test.js.
const OneList = require("./one-list");
const path = require("node:path");
const fs = require("node:fs");
const S = require("./stories");
const Copies = require("./copies");
const Facts = require("./facts");
const { localIdOf } = require("./sync");

const COMMANDS = ["restore"];

/** A copy older than the three things is converted as the update does it (#1192) */
function converted(store, list) {
  const Three = require("./three-things-migration");
  return list.version < Three.VERSION ? Three.convert(list, Three.contextOf(store.dir, list, store.root)) : list;
}

/** A checked copy put back: the stories it lacks kept, unless a removed or merged-into fact names them (ids never reused) */
function restoreCopy(store, copy) {
  return store.change((list) => {
    const gone = new Set(Facts.readFacts(store.factsFile).facts.filter((one) => ["removed", "merged-into"].includes(one.kind)).map((one) => localIdOf(one, store.clone())));
    const read = S.normalize(copy, { kinds: store.kinds });
    // a copy of format 3 in a converted clone (no plan.json) is converted here, with the tracks and notes of today (#1191)
    const lined = read.version < OneList.VERSION && !fs.existsSync(path.join(store.dir, "plan.json")) ? OneList.convert(read, { tracks: OneList.tracksOf(list), needs: list.needs || [] }) : read;
    const restored = converted(store, lined);
    const inCopy = new Set(restored.items.map((item) => item.id));
    const kept = list.items.filter((item) => !inCopy.has(item.id) && !gone.has(item.id));
    const stay = { ...restored, items: restored.items.filter((item) => !gone.has(item.id)) };
    // a restoring write skips the store's settle: the kept stories take their places here
    return { status: 200, list: OneList.settle(stay, { ...stay, items: [...stay.items, ...kept] }).list, restoring: true, kept };
  });
}

function run(command, rest, { store, env, out, err, local, caller }) {
  const fail = (message) => { err(message); return 1; };
  if (env.TRICKSTER_AGENT || (rest[0] && caller?.())) return fail(`trickster story ${command}: refused for a subagent: only the main conversation restores the list`);
  if (command === "restore") {
    if (!rest[0]) {
      const copies = Copies.listCopies(store.dir);
      out(copies.length ? copies.map(({ name, entry }) => `${name}${entry ? `  ${entry.stories ?? "?"} stories, ${entry.facts} facts` : "  (no manifest line)"}`).join("\n") : "No copies of the story list yet");
      return 0;
    }
    if (rest[0] === "--seen") {
      const seen = Copies.markSeen(store);
      if (seen.error) return fail(seen.error);
      out("Kept: the list as it is now");
      return 0;
    }
    const checked = Copies.checkCopy(store.dir, rest[0], S.FORMAT);
    if (checked.error) return fail(checked.error);
    // the change takes a copy of the current list first (store.js); the restored list is then reconciled with the facts
    const { damaged, restoreDamaged } = require("./restore");
    const broken = damaged(store.file);
    const done = broken ? restoreDamaged(store, checked.list) : restoreCopy(store, checked.list);
    if (done.error) return fail(done.error);
    const reconciled = store.reconcile();
    if (reconciled.error) return fail(`Restored ${rest[0]}, not reconciled: ${reconciled.error}`);
    const seen = Copies.markSeen(store);
    if (seen.error) return fail(`Restored ${rest[0]}, not marked seen: ${seen.error}`);
    out(`Restored ${rest[0]}: ${done.list.items.length} stories, reconciled with the facts`);
    if (broken) out("The damaged list is kept beside it (stories.damaged-*.json); the last change of steps or order may be missing");
    if (done.kept?.length) out(`Kept, not in the copy: ${done.kept.map((item) => `#${item.id} ${item.title}`).join(", ")}`);
    return 0;
  }
  return 0;
}

module.exports = { COMMANDS, run, converted };
