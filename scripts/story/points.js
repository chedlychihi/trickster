// The open points of the list (#689, docs/specs/stories-stay-true-data.md): the one place that knows which open lines are
// points, how long nobody checked them and what the script can tell without a reader. `story points [<id>] [--json]`
// prints the due ones and writes nothing; cli.js sends `--apply` to points-apply.js. Tests: test/story/points-net.test.js.
const { openLines } = require("./steps");
const { isPunch } = require("./list-notes");

const DAY = 86400000;
const DAYS = 14; // a profile without the knob
const PART = /^Part [^\s:]+:/;
// a mark answers for a reader, so it takes only a line that says nothing else (`Spec: <path>`, `Tests first: <commit or files>`)
const FILE = "`?(?:[^\\s,`]+/[^\\s,`]+|[^\\s,`]+\\.[a-z]\\w*)`?";
const PROOF = `(?:${FILE}|[0-9a-f]{7,40})`;
const OLD_PLAN = new RegExp(`^(?:Spec:\\s*${FILE}|Tests first:\\s*${PROOF}(?:(?:,\\s*|\\s+(?:and\\s+)?)${PROOF})*|Build, review, ship)[.!]?\\s*$`, "i");
const DEPENDS = /^Depends on #(\d+)\s*[.,;:!]*$/i;
const USAGE = "Usage: trickster story points [<id>] [--json] | points <id> --apply <file> [--yes <n,…>|none] | points <id> --apply --unread";

const isOpenStory = (item) => item.stage !== "done" && !item.resolution && !item.inbox && !isPunch(item)
  && !item.title.startsWith(require("./retro-log").TITLE);
const same = (text) => String(text).toLowerCase().replace(/\s+/g, " ").trim();

/** The story of a bare `Depends on #n` line, when it is done: its number, else null */
function endedBy(list, text) {
  const id = Number(DEPENDS.exec(text.trim())?.[1]);
  return list.items.some((item) => item.id === id && item.stage === "done") ? id : null;
}

/** What `points` says behind a point's text */
const hint = ({ mark, keeper, ref, also }) => (mark ? `  [${mark}${mark === "twice" && keeper === ref ? ": this one stays, answer it" : ""}]` : also ? `  [same words as ${also}: answer it]` : "");

/** Is the mark its own answer? Not on the copy of a `twice` that stays nor on a folded wish: a reader answers those */
const answersItself = ({ mark, keeper, ref, step }) => Boolean(mark) && step.from === undefined && !(mark === "twice" && keeper === ref);

/** `pointsDays` of this clone's work profile: a point is due after that many days unchecked; 0: off */
const everyOf = (store, settings) => require("../lib/workflow-mode").profileOf(store.root, store.config, settings).pointsDays ?? DAYS;

/** Why the story's work does not start yet (value 2), else null. A story in work (an open pull request, or a test or a build fact as young) starts */
function pointsRefusal(store, item) {
  const every = everyOf(store);
  if (!every) return null;
  const list = store.read(), now = store.now();
  const refs = [String(item.id), require("./clone").refOf(item.id, store.clone())];
  const pr = item.link?.pr; // a fix round on an open pull request is never refused
  if (pr && !["MERGED", "CLOSED"].includes(list.view?.prs?.[pr]?.state) && !list.facts.some((fact) => fact.kind === "merged" && fact.data?.pr === pr)) return null;
  if (list.facts.some((fact) => ["tests-written", "built"].includes(fact.kind) && refs.includes(String(fact.story)) && now - Date.parse(fact.ts) < every * DAY)) return null;
  const due = pointsOf(list, now, every).filter((point) => point.item.id === item.id && point.due);
  if (!due.length) return null;
  const age = Math.max(...due.map((point) => point.days ?? every));
  return `${due.length} point${due.length === 1 ? " of" : "s of"} #${item.id} ${due.length === 1 ? "was" : "were"} not checked for ${age} days: trickster story points ${item.id} (then apply the answers: skill orchestrate, list: Old points)`;
}

/** The due points, the longest unchecked first */
const dueOf = (all) => all.filter((point) => point.due).sort((a, b) => (b.days ?? Infinity) - (a.days ?? Infinity) || a.item.id - b.item.id);

/** The newest time anything in the list was checked, else null */
function lastCheck(list) {
  const times = list.items.flatMap((item) => [item.checkedAt, ...item.steps.map((step) => step.checkedAt)]).map(Date.parse).filter(Number.isFinite);
  return times.length ? Math.max(...times) : null;
}

/** The status line of a daily job nobody ran for 3 days (value 6), else "" */
function alarm(list, now, every = DAYS) {
  const due = every ? dueOf(pointsOf(list, now, every)) : [];
  if (!due.length) return "";
  const last = lastCheck(list);
  if (last === null ? (due[0].days ?? Infinity) - every < 3 : now - last <= 3 * DAY) return "";
  const when = last === null ? "never" : `${String(new Date(last).getDate()).padStart(2, "0")}-${String(new Date(last).getMonth() + 1).padStart(2, "0")}`;
  return `Points: ${due.length} not checked for ${every} days, oldest #${due[0].item.id}; last check ${when}: trickster story points ${due[0].item.id}`;
}

/** The orchestrator's job of the day: the stories with the oldest due points, 2 minus those checked today */
function jobs(store) {
  const every = everyOf(store);
  if (!every) return [];
  const list = store.read(), now = store.now(), today = new Date(now).toDateString();
  const checkedToday = list.items.filter((item) => [item.checkedAt, ...item.steps.map((step) => step.checkedAt)].some((at) => at && new Date(at).toDateString() === today)).length;
  const stories = [...new Set(dueOf(pointsOf(list, now, every)).map((point) => point.item))];
  return stories.slice(0, Math.max(0, 2 - checkedToday)).map((item) => `Points due on #${item.id}: trickster story points ${item.id} (skill orchestrate)`);
}

/** Every point of the open stories: { item, n, step, ref, text, days, due, mark, keeper, also, ended }; n 0 and no step: the story itself */
function pointsOf(list, now, every = DAYS) {
  const all = [];
  for (const item of list.items.filter(isOpenStory)) {
    const lines = openLines(item);
    const own = lines.filter((step) => !((item.agreed || item.specOwn) && PART.test(step.text)));
    for (const step of lines.length ? own : [null]) {
      const at = Date.parse(step ? step.checkedAt || step.addedAt : item.checkedAt || item.addedAt);
      const days = Number.isFinite(at) ? Math.floor((now - at) / DAY) : null;
      const n = step ? step.id : 0;
      all.push({ item, n, step, ref: `${item.id}.${n}`, text: step ? step.text : item.title, days, due: every > 0 && (days === null || days >= every) });
    }
  }
  // of a story's equal lines one stays: a folded wish (never dropped), else the last. Another story's is only a hint
  const keeper = new Map(), count = new Map();
  const group = (point) => `${point.item.id}\n${same(point.text)}`;
  const wish = (point) => (point.step.from === undefined ? 0 : 1);
  for (const point of all.filter((one) => one.step).sort((a, b) => wish(a) - wish(b) || a.item.id - b.item.id || a.n - b.n)) {
    const key = group(point);
    keeper.set(key, point.ref);
    count.set(key, (count.get(key) || 0) + 1);
  }
  for (const point of all.filter((one) => one.step)) {
    const key = group(point), ended = endedBy(list, point.text);
    const mark = OLD_PLAN.test(point.text) ? "old plan" : ended ? "ended" : count.get(key) > 1 ? "twice" : null;
    const also = all.find((one) => one.step && one.item !== point.item && same(one.text) === same(point.text))?.ref;
    Object.assign(point, { mark, ended, also, keeper: keeper.get(key) });
  }
  return all;
}

function run(rest, context) {
  const { store, out, err, local } = context;
  const words = rest.filter((arg) => arg !== "--json");
  if (words.length > 1 || words[0]?.startsWith("--")) { err(USAGE); return 1; }
  const target = words.length ? local(words[0]) : {};
  if (target.error) { err(target.error); return 1; }
  const due = pointsOf(store.read(), store.now(), everyOf(store)).filter((point) => point.due && (!target.id || point.item.id === Number(target.id)));
  if (rest.includes("--json")) out(JSON.stringify(due.map((point) => ({ ref: point.ref, text: point.text, days: point.days, mark: answersItself(point) ? point.mark : null, also: point.also || null }))));
  else out(due.length ? due.map((point) => `${point.ref}  ${point.text.replace(/\s+/g, " ")}${hint(point)}`).join("\n") : "No point is due");
  return 0;
}

module.exports = { run, pointsOf, everyOf, pointsRefusal, alarm, jobs, answersItself, USAGE };
