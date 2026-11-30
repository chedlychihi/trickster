// `story undo <id>`, `story restore [<copy>]` and `story log --refused` (docs/specs/switch-part-b.md Spec values 1-3):
// undo puts the story's last move back by a forced fact (the dashboard's Undo last move calls undoStory too); restore puts
// a checked copy of the list back, keeps the stories the copy lacks unless a removed or merged-into fact names them, and
// reconciles it with the facts (facts.jsonl never replaced); both refused for a subagent (TRICKSTER_AGENT or the call
// log, call-log.js). Tests: test/story-list-safety.test.js, test/story-list-safety-fixes.test.js.
const S = require("./stories");
const Copies = require("./copies");
const Facts = require("./facts");
const { localIdOf } = require("./sync");
const { undoFact, refusedLines } = require("./moves");

const COMMANDS = ["undo", "restore"];

/** The story's last move put back by a forced fact, under the lock → the change's result or a refusal */
function undoStory(store, id, { by = "you", expect } = {}) {
  return store.change((list) => {
    const found = S.find(list, String(id));
    if (found.error) return found;
    if (expect !== undefined && expect !== found.item.updatedAt) return { status: 409, code: "changed", error: `#${found.item.id} changed since you read it: read it again` };
    const undo = undoFact(found.item);
    if (undo.error) return undo;
    // a reopened Done story is counted (the retro reads it)
    const item = found.item.stage === "done" ? { ...found.item, reopened: (found.item.reopened || 0) + 1, reopenedAt: new Date(store.now()).toISOString() } : found.item;
    return { status: 200, list: { ...list, items: list.items.map((one) => (one.id === item.id ? item : one)) }, item, from: found.item.stage, facts: [{ ...undo.fact, by, via: "forced" }] };
  });
}

/** A checked copy put back: the stories it lacks kept, unless a removed or merged-into fact names them (ids never reused) */
function restoreCopy(store, copy) {
  return store.change((list) => {
    const gone = new Set(Facts.readFacts(store.factsFile).facts.filter((one) => ["removed", "merged-into"].includes(one.kind)).map((one) => localIdOf(one, store.clone())));
    const restored = S.normalize(copy, { kinds: store.kinds });
    const inCopy = new Set(restored.items.map((item) => item.id));
    const kept = list.items.filter((item) => !inCopy.has(item.id) && !gone.has(item.id));
    return { status: 200, list: { ...restored, items: [...restored.items.filter((item) => !gone.has(item.id)), ...kept] }, restoring: true, kept };
  });
}

function run(command, rest, { store, env, out, err, local, caller }) {
  const fail = (message) => { err(message); return 1; };
  if (command === "log") { // log --refused
    const lines = refusedLines(store.read());
    out(lines.length ? lines.join("\n") : "No refused move open");
    return 0;
  }
  if (env.TRICKSTER_AGENT || (rest[0] && caller?.())) return fail(`trickster story ${command}: refused for a subagent: only the main conversation undoes a move or restores the list`);
  if (command === "restore") {
    if (!rest[0]) {
      const copies = Copies.listCopies(store.dir);
      out(copies.length ? copies.map(({ name, entry }) => `${name}${entry ? `  ${entry.stories ?? "?"} stories, ${entry.facts} facts` : "  (no manifest line)"}`).join("\n") : "No copies of the story list yet");
      return 0;
    }
    const checked = Copies.checkCopy(store.dir, rest[0], S.FORMAT);
    if (checked.error) return fail(checked.error);
    // the change takes a copy of the current list first (store.js); the restored list is then reconciled with the facts
    const done = restoreCopy(store, checked.list);
    if (done.error) return fail(done.error);
    const reconciled = store.reconcile();
    if (reconciled.error) return fail(`Restored ${rest[0]}, not reconciled: ${reconciled.error}`);
    out(`Restored ${rest[0]}: ${done.list.items.length} stories, reconciled with the facts`);
    if (done.kept.length) out(`Kept, not in the copy: ${done.kept.map((item) => `#${item.id} ${item.title}`).join(", ")}`);
    return 0;
  }
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const result = undoStory(store, target.id);
  if (result.error) return fail(result.error);
  out(`Undone #${result.item.id}: back to ${result.item.stage}`);
  return 0;
}

module.exports = { COMMANDS, run, undoStory };
