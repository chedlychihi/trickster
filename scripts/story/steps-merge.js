// Part D of the next steps (#1256 values 7 and 8): the merge that starts by itself (`merge --auto`, once per head), its
// refusal, the recap of a merge, and a red run at the newest merge commit. `<state>/merge-state.json`: { since (only merges
// after it count), picturesSince (#1493), starts: {id: {head, pid, pr, used, held, again, owner}}, merged: {pr: session}, main, base, answered }. Only readBase reads GitHub.
// Tests: test/merge/next-step-merge.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { pidAlive } = require("../lib/parent-watch");
const { oneLine } = require("./text");
const { localIdOf } = require("./sync");
const { spawnSync } = require("node:child_process");

const { read, change } = require("../ship/merge-lock");
/** The start mark, set on the first ask */
const sinceMark = (store) => read(store.dir).since || change(store.dir, (state) => (state.since ||= new Date(store.now()).toISOString()));

/** The merge tool's note: which session merged PR `pr` (value 8); never fails a merge */
function noteMerge(root, config, pr, session) {
  try {
    const dir = require("../lib/main-checkout").stateDir(root, { config });
    change(dir, (state) => { state.merged = { ...state.merged, [pr]: session || "" }; });
  } catch (error) { process.stderr.write(`merge not noted: ${String(error.message).split("\n")[0]}\n`); }
}

/** Did a merge of this clone merge PR `pr` (the watcher's fact may come later) */
const stateIn = (store, once) => (once.mergeState ??= read(store.dir));
const mergedHere = (store, pr, once = {}) => Boolean(pr) && stateIn(store, once).merged?.[pr] !== undefined;

const logOf = (dir, id) => path.join(dir, `auto-merge-${id}.log`);

/** Is the merge lock's holder alive (the file merge.js mergeLock writes)? */
function mergeRuns(root) {
  try {
    const common = require("../ship/context").git(root, "rev-parse", "--git-common-dir");
    return pidAlive(JSON.parse(fs.readFileSync(path.join(path.resolve(root, common), "trickster", "merge"), "utf8")).pid);
  } catch { return false; }
}

/** Why the merge started at `head` did not merge → { kind: "conflict"|"other", text }, or null */
function refusalOf(store, id, head, pr) {
  const state = read(store.dir), one = state.starts?.[id];
  if (!one || one.head !== head || one.held === "red" || (one.pid && pidAlive(one.pid)) || state.merged?.[pr] !== undefined) return null; // #1288: a red hold waits, it was not refused
  let said = [];
  try { said = fs.readFileSync(logOf(store.dir, id), "utf8").split(/\r?\n/).filter((line) => line.trim()); } catch { said = ["its log is gone"]; }
  const queued = said.findLastIndex((line) => line.startsWith("queued behind"));
  // the tool's own line says why; the `cause:` line under it only names the record
  let why = said.slice(queued + 1).findLast((line) => line.startsWith("trickster: "));
  if (!why && queued >= 0) {
    // the holder it queued behind takes the queue after it released the lock; a later merge takes it too
    if (pidAlive(Number(/\(pid (\d+)\)/.exec(said[queued])?.[1])) || mergeRuns(store.root)) return null;
    why = "its queued merge never ran"; // a holder that died leaves the entry, or took it
  }
  why ||= said.findLast((line) => !line.startsWith("cause: ")) || "no output";
  const own = oneLine(why.replace(/^trickster: /, "")).slice(0, 200);
  const kind = /\bconflict/i.test(own) ? "conflict" : "other";
  const command = kind === "other" && (one.held === "risky" || !one.owner); // "risky": a row an older copy held (#1289)
  return { kind, text: command ? `${own}; trickster merge ${pr} --auto` : own };
}

/** Is the merge of `head` running now */
const running = (store, id, head, once = {}) => { const one = stateIn(store, once).starts?.[id]; return one?.head === head && Boolean(one.pid) && pidAlive(one.pid); };

/** #1493: merged work with an After: picture that no `pictures-sent` followed, on a merge after `mark` */
function picturesOwed(item, facts, mark) {
  const at = facts.findLastIndex(require("./facts").isWork);
  return at >= 0 && Date.parse(facts[at].ts) >= mark && (item.pictures || []).some((one) => /^After:/i.test(one.label))
    && !facts.slice(at + 1).some((fact) => fact.kind === "pictures-sent");
}

/** The rows of merged stories, "merged, no recap line" and "send its pictures" → [{ item, story, facts, row, who }] */
function mergedRows(store, list) {
  // #1493: its own mark, set on the first read by this version: `since` is older on a clone from before the pictures line
  const pictured = Date.parse(read(store.dir).picturesSince || change(store.dir, (state) => (state.picturesSince ||= new Date(store.now()).toISOString())));
  const quiet = require("../lib/workflow-mode").profileOf(store.root, store.config).recap === "ask"; // no recap line comes by itself, the pictures do
  const off = store.config.ui?.lookStep !== true;
  if (quiet && !off) return [];
  const since = Date.parse(sinceMark(store)), byId = require("./open-steps").factsBy(list, store.clone());
  const { rowsOf } = require("./workflow-map-events");
  return list.items.flatMap((item) => {
    if (item.inbox || item.kind === "retro") return [];
    const facts = byId.get(item.id) || [];
    const merge = facts.findLast((fact) => fact.kind === "merged");
    if (!merge || Date.parse(merge.ts) < since || store.now() - Date.parse(merge.ts) > store.config.state.retentionDays * 86400000) return [];
    const recap = quiet || require("./recap").covered(item, facts.filter((fact) => fact.kind === "merged"));
    const story = { merged: { recap, retro: false, pictures: off && picturesOwed(item, facts, pictured) }, running: [] };
    return rowsOf(story).map((row) => ({ item, story, facts, ...row }));
  });
}

/** The snapshot keys of part D for a built story: its merge's refusal, and what waits for the user */
function keysOf(store, item, head, pr) {
  const refused = refusalOf(store, item.id, head, pr);
  const yours = item.needs ? oneLine(item.needs.split("\n")[0]).slice(0, 120) : item.stage === "look" ? "your Look OK" : "";
  const Red = require("../ship/main-red"), main = Red.redOf(store.dir);
  const held = main && Red.repairOf(store, item) !== "new" ? Red.holdLine(main, require("../lib/switches").get(store.root, "autoMerge").value === "on") : "";
  return { ...(refused && { refusal: refused.kind, refusalText: refused.text }), ...(yours && { waitingOnUser: yours }), ...(held && { mainRed: held }) };
}

/** The merged rows joined to the open steps (a closed story is none of openSteps') */
function addMerged(store, list, steps, stories) {
  for (const { row, who, ...own } of mergedRows(store, list)) {
    stories.set(own.item.id, own);
    steps.push({ item: own.item, story: own.story, row, who });
  }
}

/** What a row of part D says, after `"Title" (#id): ` */
function textOf(row, who, story, id, card, start) {
  if (row === "approved") {
    if (who === "trickster") return `approved, PR #${story.pr}`;
    return story.pr ? `approved and green: merge it (trickster merge ${story.pr})` : `approved: ship it, then merge (trickster ship --story ${id})`;
  }
  if (row === "merge-refused") return who === "pr-shipper" ? `merge refused: ${story.refusalText}. ${start("pr-shipper", `${card()} PR #${story.pr} conflicts with its base`)}` : `merge refused: ${story.refusalText}`;
  if (row === "merged") return `merged, no recap line: ${require("./recap").WRITE.replace("<id>", id)}`;
  if (row === "pictures") return `merged, send its pictures, ask nothing: trickster story look-shown ${id}`;
  return `${row}: ${who === "trickster" ? "trickster does it" : who}`;
}

/** The newest merge after the start mark → { item, sha, pr, ts, facts }, or null (local route: no run) */
function newest(store, list = store.read()) {
  if (store.config.prGate.ci !== "github") return null;
  const since = Date.parse(sinceMark(store)), clone = store.clone();
  const fact = list.facts.filter((one) => one.kind === "merged" && one.data?.sha && Date.parse(one.ts) >= since)
    .sort((a, b) => Date.parse(a.data.at || a.ts) - Date.parse(b.data.at || b.ts)).at(-1);
  if (!fact) return null;
  const id = localIdOf(fact, clone), item = list.items.find((one) => one.id === id);
  return item ? { item, sha: fact.data.sha, pr: fact.data.pr, ts: fact.ts, facts: list.facts.filter((one) => localIdOf(one, clone) === id) } : null;
}

const fixStarted = (merge) => merge.facts.some((one) => one.kind === "agent-started" && one.data?.role === "ci-fixer" && Date.parse(one.ts) > Date.parse(merge.ts));
const testOf = (red) => red.test || red.name;

/** The newest merge commit's runs from GitHub, saved; not reached: nothing changes */
function readBase(store) {
  require("../ship/main-red").refresh(store.root, store.config); // #1288
  const merge = newest(store);
  if (!merge) return;
  try {
    const repo = require("../ship/context").originRepo(store.root);
    if (!repo) return;
    const { ghJson } = require("../lib/gh"), { clean } = require("../ship/pr-checks");
    const ask = (...args) => ghJson(args, { cwd: store.root, timeout: 15000 });
    const runs = ask("run", "list", "--commit", merge.sha, "--limit", "20", "--repo", repo, "--json", "databaseId,headSha,status,conclusion,workflowName");
    const latest = new Map();
    for (const run of runs) if (run.headSha === merge.sha && !latest.has(run.workflowName)) latest.set(run.workflowName, run); // newest first: a rerun supersedes
    const required = store.config.prGate.requiredChecks || [], red = [], failed = (one) => ["failure", "timed_out"].includes(one.conclusion);
    for (const run of [...latest.values()].filter(failed)) {
      for (const job of ask("run", "view", String(run.databaseId), "--repo", repo, "--json", "jobs").jobs.filter(failed)) {
        const note = ask("api", `repos/${repo}/check-runs/${job.databaseId}/annotations`).find((one) => one.annotation_level === "failure");
        red.push({ name: clean(job.name).slice(0, 200), required: !required.length || required.includes(job.name), test: note ? clean(String(note.title || note.message)).slice(0, 200) : "" });
      }
    }
    const open = !latest.size || [...latest.values()].some((one) => one.status !== "completed");
    change(store.dir, (state) => {
      const before = state.base;
      // an optional test someone was sent for is not asked for again at a later merge
      if (before && before.sha !== merge.sha && before.fixed) state.answered = [...new Set([...(state.answered || []), ...before.red.filter((one) => !one.required).map(testOf)])].slice(-50);
      state.base = { sha: merge.sha, red, state: red.length ? "red" : open ? "open" : "green", fixed: fixStarted(merge) || (before?.sha === merge.sha && before.fixed) };
    });
  } catch (error) { process.stderr.write(`base run not read: ${String(error.message).split("\n")[0].slice(0, 160)}\n`); }
}

/** For the watch: the newest merge of this session whose run has not ended (an hour; no run seen: ten minutes) */
function openBase(store, session) {
  const merge = newest(store);
  if (!merge) return null;
  const state = read(store.dir), by = state.merged?.[merge.pr];
  const age = store.now() - Date.parse(merge.ts), seen = state.base?.sha === merge.sha ? state.base : null;
  if ((session && by && by !== session) || age > (seen ? 3600000 : 600000) || seen?.state === "green") return null;
  return { id: merge.item.id, title: merge.item.title, kind: "base", key: `base:${merge.sha}:${seen?.state === "red" ? "red" : "open"}`, red: seen?.state === "red" || require("../ship/main-red").redOf(store.dir)?.sha === merge.sha };
}

/** The main-red calls `session` sees → { first: required (the saved verdict, every session: #1288), last: optional } */
function baseLines(store, session) {
  const none = { first: require("../ship/main-red").callLines(store), last: [] };
  const merge = newest(store), state = read(store.dir), base = state.base;
  if (!merge || base?.sha !== merge.sha || !base.red.length) return none;
  const by = state.merged?.[merge.pr];
  if (session && by && by !== session) return none;
  if (fixStarted(merge)) { change(store.dir, (now) => { if (now.base?.sha === merge.sha) now.base.fixed = true; }); return none; }
  const id = merge.item.id;
  const line = (red, note) => {
    const what = red.map((one) => `lane ${one.name}${one.test ? `, test "${one.test}"` : ""}`).join("; ");
    return `main is red at ${merge.sha.slice(0, 7)} after "${oneLine(merge.item.title)}" (#${id}): ${what}${note}. Start trickster:ci-fixer: "Job card on story #${id}, new fix branch. main is red at ${merge.sha.slice(0, 9)}: ${what}"`;
  };
  const optional = base.red.filter((one) => !one.required && !(state.answered || []).includes(testOf(one)));
  return { first: none.first, last: optional.length ? [line(optional, " (not required: holds nothing)")] : [] };
}

/** The last fact that is not an agent's own start or stop: since when the step is open, or null */
const sinceOf = (facts) => facts.findLast((one) => !one.kind.startsWith("agent-"))?.ts ?? null;
const BEFORE_BUILD = ["spec-committed", "spec-critiqued", "spec-answered", "spec-ready", "tests-written", "card-saved"];
/** A row before the build counts from a day before the start mark (value 8's, set on the first run): a board's forgotten
 * stories are no calls. Its age: the story's newest fact, else or for a spec also its file's last commit */
function recent(store, stories) {
  let cut = null;
  return ({ item, row }) => {
    if (!BEFORE_BUILD.includes(row)) return true;
    cut ??= Date.parse(sinceMark(store)) - 86400000;
    const { facts, story } = stories.get(item.id), at = Date.parse(sinceOf(facts));
    if (!at || at >= cut) return true;
    const { ref, file } = story.spec || {};
    return Boolean(ref) && Date.parse(spawnSync("git", ["log", "-1", "--format=%cI", ref, "--", file], { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 10000 }).stdout.trim()) >= cut;
  };
}

module.exports = { mergedHere, sinceOf, recent, sinceMark, noteMerge, running, change, read, logOf, keysOf, addMerged, textOf, readBase, openBase, baseLines };
