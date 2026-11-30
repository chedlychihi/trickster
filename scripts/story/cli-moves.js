// `story undo <id>`, `story restore [<copy>]` and `story log --refused` (docs/specs/switch-part-b.md Spec values 1-3):
// undo puts the story's last move back by a forced fact; restore puts a checked copy of the list back and reconciles it
// with the facts (facts.jsonl never replaced); both refused for a subagent. Tests: test/story-list-safety.test.js.
const S = require("./stories");
const Copies = require("./copies");
const { undoFact, refusedLines } = require("./moves");

const COMMANDS = ["undo", "restore"];

function run(command, rest, { store, env, out, err, local }) {
  const fail = (message) => { err(message); return 1; };
  if (command === "log") { // log --refused
    const lines = refusedLines(store.read());
    out(lines.length ? lines.join("\n") : "No refused move open");
    return 0;
  }
  if (env.TRICKSTER_AGENT) return fail(`trickster story ${command}: refused for a subagent: only the main conversation undoes a move or restores the list`);
  if (command === "restore") {
    if (!rest[0]) {
      const copies = Copies.listCopies(store.dir);
      out(copies.length ? copies.map(({ name, entry }) => `${name}${entry ? `  ${entry.stories ?? "?"} stories, ${entry.facts} facts` : "  (no manifest line)"}`).join("\n") : "No copies of the story list yet");
      return 0;
    }
    const checked = Copies.checkCopy(store.dir, rest[0], S.FORMAT);
    if (checked.error) return fail(checked.error);
    // the change takes a copy of the current list first (store.js); the restored list is then reconciled with the facts
    const done = store.change(() => ({ status: 200, list: S.normalize(checked.list, { kinds: store.kinds }), restoring: true }));
    if (done.error) return fail(done.error);
    const reconciled = store.reconcile();
    if (reconciled.error) return fail(`Restored ${rest[0]}, not reconciled: ${reconciled.error}`);
    out(`Restored ${rest[0]}: ${done.list.items.length} stories, reconciled with the facts`);
    return 0;
  }
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const result = store.change((list) => {
    const found = S.find(list, target.id);
    if (found.error) return found;
    const undo = undoFact(found.item);
    if (undo.error) return undo;
    // a reopened Done story is counted (the retro reads it)
    const item = found.item.stage === "done" ? { ...found.item, reopened: (found.item.reopened || 0) + 1, reopenedAt: new Date(store.now()).toISOString() } : found.item;
    return { status: 200, list: { ...list, items: list.items.map((one) => (one.id === item.id ? item : one)) }, item, facts: [{ ...undo.fact, by: "you", via: "forced" }] };
  });
  if (result.error) return fail(result.error);
  out(`Undone #${result.item.id}: back to ${result.item.stage}`);
  return 0;
}

module.exports = { COMMANDS, run };
