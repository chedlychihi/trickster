// A spec's parts become child stories (story #993): `story spec-ready <id> --agreed|--unattended` on a
// spec whose `## Parts` table has 2+ rows files one child per row after the first (row A is the story's own PR) in one atomic save,
// the parent made main. The marker is the line `Part: <spec path> <letter>` in the child's text; a rerun matches by parent plus
// letter, so a renamed spec makes nothing twice. `stageWithParts`: the parent's stage once part A merged. Tests: test/journeys/parts-as-stories.test.js.
const S = require("./stories");
const Links = require("./links");
const { event } = require("./management");
const { shortOf } = require("./short");

const letterOf = (child) => /^Part: \S+ (\S+)[^\S\n]*$/m.exec(String(child.details || ""))?.[1];

/** A parent's stage: its own until part A (its own PR) merged, then its children's (Done only when all are) */
function stageWithParts(item, items) {
  const own = item.stage;
  const reopened = item.reopenedPr && item.reopenedPr === item.link?.pr; // part A merged, the story opened again
  if (item.level !== "main" || (own !== "done" && !reopened) || (item.resolution && !item.resolution.merged)) return own;
  // an Inbox part keeps it open (story-pipeline R3), without showing the parent as an Inbox idea
  return Links.groupStage(Links.childrenOf(items, item.id).map((one) => (one.stage === "inbox" ? { ...one, stage: one.resolution ? "done" : "todo" } : one))) || own;
}

/** Whether a parent takes its own card, brief and agent: it has work of its own or a part child, and its PR (part A) is not merged */
const ownCard = (children, item, view) => (require("./mains").ownWork(item) || children.some((one) => letterOf(one))) && !item.resolution && view?.prs?.[item.link?.pr]?.state !== "MERGED";

/** What `ship --story <parent>` says once part A is out: `parts 1/3 merged, open: #2, #3` (part A counts, as shipped), or null without an open child */
function shipLine(items, id) {
  const kids = Links.childrenOf(items, id), open = kids.filter((one) => one.stage !== "done");
  return open.length ? `parts ${kids.length + 1 - open.length}/${kids.length + 1} merged, open: ${open.map((one) => `#${one.id}`).join(", ")}` : null;
}

/** The parts of `item` for the spec { key, text } → { created: [ids], removed: [letters] } or { error } (nothing written then) */
function create(store, item, { key, text }) {
  const { sectionOf } = require("./spec-ready");
  const rows = require("./ready-check").partsOf(sectionOf(text, "Parts")) || [];
  if (rows.length < 2) return { created: [], removed: [], quiet: true };
  if (item.parent) return { error: `#${item.id} is a sub-story of #${item.parent}: one level only, a part spec belongs on the main story` };
  const touches = (sectionOf(text, "Touches") || "").trim();
  const targets = /^Targets:[^\n]*(?:\n[ \t]+[^\n]+)*/m.exec(text)?.[0];
  const created = [];
  const letters = () => store.read().items.filter((one) => one.parent === item.id).map(letterOf);
  const done = rows.slice(1).every((row) => letters().includes(row.part)) ? {} : store.change((list) => {
    const have = new Map(list.items.filter((one) => one.parent === item.id).map((one) => [letterOf(one), one]));
    let next = list;
    for (const row of rows.slice(1).filter((one) => !have.has(one.part))) {
      const details = [`Part: ${key} ${row.part}`, `Part ${row.part} of ${key}: ${row.concern}`, ...(touches ? ["", "Touches:", touches] : []), ...(targets ? ["", targets] : [])].join("\n");
      const added = S.addStory(next, { title: `${shortOf(item)}, part ${row.part}: ${row.concern}`, details, kind: item.kind, parent: item.id }, { by: "claude", now: store.now(), kinds: store.kinds, config: store.config });
      if (added.error) return added;
      next = added.list; created.push(added.item.id);
    }
    const parent = next.items.find((one) => one.id === item.id);
    return created.length && parent.level !== "main" ? event(next, parent, "main-added", { title: parent.title }, { by: "claude", now: store.now() }) : { status: 200, list: next };
  }, { why: `spec ${key}` });
  if (done.error) return { error: `#${item.id}: the parts were not made, the list is as it was: ${done.error}` };
  return { created, removed: letters().filter((letter) => letter && !rows.some((row) => row.part === letter)) };
}

module.exports = { create, stageWithParts, shipLine, ownCard };
