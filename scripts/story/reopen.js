// `story reopen <id> "<why>"` (docs/specs/parts-as-stories.md Behaviour 8, story #993): a Done story is open again,
// counted for the retro (undoStory), its PR link kept; a story that has children becomes main. The main conversation only (#376).
// Tests: test/story/story-reopen.test.js, test/journeys/parts-as-stories.test.js.
const S = require("./stories");

function run(rest, { store, env, out, err, local, caller }) {
  const fail = (line) => { err(line); return 1; };
  if (env.TRICKSTER_AGENT || caller?.()) return fail("story reopen: refused for a subagent: only the main conversation reopens a story (#376); say in your hand-off which story and why");
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  if (!String(rest[1] ?? "").trim()) return fail('Usage: story reopen <id> "<why>"');
  const id = Number(target.id);
  const done = store.change((list) => {
    const opened = S.undoStory(list, id, { now: store.now() });
    if (!opened.list) return opened;
    // reopenedPr: the old PR stays merged but no longer closes the story (stageOf); a new PR on the story clears it
    const mark = { level: "main", ...(opened.item.link?.pr ? { reopenedPr: opened.item.link.pr } : {}) }; // main: it is reopened to get parts (children come after)
    return { ...opened, list: { ...opened.list, items: opened.list.items.map((one) => (one.id === id ? { ...one, ...mark } : one)) } };
  });
  if (done.error) return fail(done.error);
  out(`Reopened #${id}: ${rest[1].trim()}`);
  return 0;
}

module.exports = { run };
