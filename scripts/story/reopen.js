// `story reopen <id> "<why>"` (Behaviour 8, story #993): a Done story is open again,
// counted for the retro (undoStory), its PR link kept and marked, its level and Done-when lines as they were (story #1164 R8). The main conversation only (#376).
// Tests: test/story/story-reopen.test.js, test/story/one-pr-per-story-reopen.test.js.
const S = require("./stories");
const M = require("./management");

function run(rest, { store, env, out, err, local, caller }) {
  const fail = (line) => { err(line); return 1; };
  if (env.TRICKSTER_AGENT || caller?.()) return fail("story reopen: refused for a subagent: only the main conversation reopens a story (#376); say in your hand-off which story and why");
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const why = String((rest[1] === "--why" ? rest[2] : rest[1]) ?? "").trim();
  if (!why) return fail('Usage: story reopen <id> "<why>" (or --why "<why>")');
  const id = Number(target.id);
  const done = store.change((list) => {
    const opened = S.undoStory(list, id, { now: store.now() });
    if (!opened.list) return opened;
    // reopenedPr: the old PR stays merged but no longer closes the story (stageOf); a new PR on the story clears it
    const mark = opened.item.link?.pr ? { reopenedPr: opened.item.link.pr } : {}; // no level change (story #1164 R8)
    const without = (one) => ({ ...one, steps: (one.steps || []).filter((step) => step.from !== id || step.done) }); // #1192: a wish standing alone again leaves its line
    const noted = M.logEntry(require("./round-cap").reopenByStop(opened.item),"note", `reopened: ${why}`.slice(0, 2000), { by: "claude", now: store.now() });
    if (noted.error) return noted;
    return { ...opened, list: { ...opened.list, items: opened.list.items.map((one) => (one.id === id ? { ...noted.item, ...mark } : without(one))) } };
  });
  if (done.error) return fail(done.error);
  out(`Reopened #${id}: ${why}`);
  return 0;
}

module.exports = { run };
