// The open points of the list (#689, docs/specs/stories-stay-true-data.md): the one place that knows which open lines are
// points, how long nobody checked them and what the script can tell without a reader. `story points [<id>] [--json]`
// prints the due ones and writes nothing; `--apply` is points-apply.js. Tests: test/story/points-net.test.js.
const { openLines } = require("./steps");
const { isPunch } = require("./list-notes");

const DAY = 86400000;
const DAYS = 14; // part B: the work profile's `pointsDays`
const PART = /^Part [^\s:]+:/;
const OLD_PLAN = /^(?:Spec:|Tests first:|Build, review, ship)/i;
const USAGE = "Usage: trickster story points [<id>] [--json] | points <id> --apply <file> [--yes <n,…>|none] | points <id> --apply --unread";

const isOpenStory = (item) => item.stage !== "done" && !item.resolution && !item.inbox && !isPunch(item)
  && !item.title.startsWith(require("./retro-log").TITLE);
const same = (text) => String(text).toLowerCase().replace(/\s+/g, " ").trim();

/** The one story a `Depends on` line names, when it is done: its number, else null */
function endedBy(list, text) {
  const named = [...new Set([...text.matchAll(/#(\d+)/g)].map((hit) => Number(hit[1])))];
  return /^Depends on\b/i.test(text) && named.length === 1 && list.items.some((item) => item.id === named[0] && item.stage === "done") ? named[0] : null;
}

/** Every point of the open stories: { item, n, step, ref, text, days, due, mark, keeper, ended }; n 0 and no step: the story itself */
function pointsOf(list, now) {
  const all = [];
  for (const item of list.items.filter(isOpenStory)) {
    const lines = openLines(item);
    const own = lines.filter((step) => !((item.agreed || item.specOwn) && PART.test(step.text)));
    for (const step of lines.length ? own : [null]) {
      const at = Date.parse(step ? step.checkedAt || step.addedAt : item.checkedAt || item.addedAt);
      const days = Number.isFinite(at) ? Math.floor((now - at) / DAY) : null;
      const n = step ? step.id : 0;
      all.push({ item, n, step, ref: `${item.id}.${n}`, text: step ? step.text : item.title, days, due: days === null || days >= DAYS });
    }
  }
  // of equal lines one stays: a folded wish (never dropped), else the newest story's last
  const keeper = new Map(), count = new Map();
  const wish = (point) => (point.step.from === undefined ? 0 : 1);
  for (const point of all.filter((one) => one.step).sort((a, b) => wish(a) - wish(b) || a.item.id - b.item.id || a.n - b.n)) {
    const key = same(point.text);
    keeper.set(key, point.ref);
    count.set(key, (count.get(key) || 0) + 1);
  }
  for (const point of all.filter((one) => one.step)) {
    const key = same(point.text), ended = endedBy(list, point.text);
    const mark = OLD_PLAN.test(point.text) ? "old plan" : ended ? "ended" : count.get(key) > 1 ? "twice" : null;
    Object.assign(point, { mark, ended, keeper: keeper.get(key) });
  }
  return all;
}

function run(rest, context) {
  if (rest.includes("--apply")) return require("./points-apply").run(rest, context);
  const { store, out, err, local } = context;
  const words = rest.filter((arg) => arg !== "--json");
  if (words.length > 1 || words[0]?.startsWith("--")) { err(USAGE); return 1; }
  const target = words.length ? local(words[0]) : {};
  if (target.error) { err(target.error); return 1; }
  const due = pointsOf(store.read(), store.now()).filter((point) => point.due && (!target.id || point.item.id === Number(target.id)));
  if (rest.includes("--json")) out(JSON.stringify(due.map(({ ref, text, days, mark }) => ({ ref, text, days, mark: mark || null }))));
  else out(due.length ? due.map((point) => `${point.ref}  ${point.text.replace(/\s+/g, " ")}${point.mark ? `  [${point.mark}${point.mark === "twice" && point.keeper === point.ref ? ": this one stays, answer it" : ""}]` : ""}`).join("\n") : "No point is due");
  return 0;
}

module.exports = { run, pointsOf, USAGE };
