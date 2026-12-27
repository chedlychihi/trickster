// A story's checklist from the command line (#1192 value 2): `tick <id>.<n> <commit>` (a commit of the story's branch),
// `untick`, and for the main conversation `step move <id>.<n> --to <story>|track` and `step drop <id>.<n> --why`; in Away a
// move or a drop is only a proposal. Tests: test/merge/merge-waits.test.js, test/story/put-into.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const S = require("./stories");
const M = require("./management");
const { MAX_OPEN, isLine, isFolded, noTick, isOpenStep, openSteps, tooMany } = require("./steps");
const { refused, clean, iso } = require("./text");

const USAGE = {
  tick: "Usage: trickster story tick <id>.<n> <commit> (the commit of the story's branch that holds the line)",
  untick: "Usage: trickster story untick <id> <n>",
  move: "Usage: trickster story step move <id>.<n> --to <story>|track",
  drop: 'Usage: trickster story step drop <id>.<n> --why "<text>" (at most 200 characters)',
};
const git = (root, ...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 60000, maxBuffer: 64 * 1024 * 1024 });

/** The refusal while a merge of `host`'s PR runs (merge.js's lock): a line added now would be merged over */
function merging(root, host) {
  if (!host.link?.pr) return null;
  try {
    const common = git(root, "rev-parse", "--git-common-dir").stdout.trim();
    const holder = JSON.parse(fs.readFileSync(path.join(path.resolve(root, common), "trickster", "merge"), "utf8"));
    process.kill(holder.pid, 0); // throws for a merge that died
    return String(holder.prs).split(/\D+/).includes(String(host.link.pr)) ? `#${host.id} is merging now (PR #${host.link.pr}): run this again after the merge, or name another story` : null;
  } catch { return null; }
}

/** Why `commit` cannot tick a line of `item`, else null. A merged story's branch may be gone: then the base counts too */
function commitProblem(store, item, commit) {
  const branch = item.link?.branch, base = store.config.branches.base;
  if (!branch && item.stage !== "done") return `#${item.id} has no branch: trickster story set ${item.id} --branch <name>, or move or drop the line`;
  const refs = [...(branch ? [branch, `origin/${branch}`] : []), ...(item.stage === "done" ? [base, `origin/${base}`] : [])];
  const held = () => !commit.startsWith("-") && refs.some((ref) => git(store.root, "merge-base", "--is-ancestor", commit, ref).status === 0);
  if (held()) return null;
  if (branch) git(store.root, "fetch", "--quiet", "origin", branch); // pushed from elsewhere
  return held() ? null : `#${item.id}: ${commit} is no commit of ${branch || base}: name the commit on the story's branch that holds the line`;
}

/** `tick` and `untick` */
function mark(command, rest, { store, env, local, caller }) {
  const dotted = /^([^.]+)\.(\d+)$/.exec(rest[0] || "");
  const [ref, n] = dotted ? [dotted[1], dotted[2]] : [rest[0], rest[1]];
  const commit = command === "tick" && dotted ? rest[1] : undefined;
  if (command === "tick" && (!commit || commit.startsWith("--"))) return { error: USAGE.tick };
  const target = local(ref);
  if (target.error) return target;
  if (n === undefined) return { error: USAGE[command] };
  const found = S.find(store.read(), target.id);
  if (found.error) return found;
  const problem = commit && (commitProblem(store, found.item, commit) || require("./steps-ship").tickRefusal(store, found.item, Number(n)));
  if (problem) return { error: problem };
  const at = rest.indexOf("--by"), who = env.TRICKSTER_AGENT || (at < 0 ? undefined : rest[at + 1]) || "claude";
  const saved = store.change((list) => {
    const item = S.find(list, target.id).item;
    const resolved = (item.steps || []).some((step) => step.id === Number(n) && noTick(step));
    if (!resolved && env.TRICKSTER_AGENT && item.agent !== env.TRICKSTER_AGENT) return { status: 409, error: `#${item.id}: an agent may tick only its own story's steps` };
    const done = S.stepStory(list, target.id, { step: n, done: command === "tick" }, { by: who, agent: Boolean(caller()), now: store.now() });
    if (done.error) return done;
    const steps = done.item.steps.map((step) => {
      if (step.id !== Number(n)) return step;
      const { commit: old, ...open } = step;
      return commit ? { ...open, commit: git(store.root, "rev-parse", `${commit}^{commit}`).stdout.trim() } : open;
    });
    const next = { ...done.item, steps };
    return { ...done, item: next, list: { ...done.list, items: done.list.items.map((one) => (one.id === next.id ? next : one)) } };
  });
  if (command === "tick" && !saved.error) lastPart(store, saved.item, Number(n));
  return saved;
}

/** #1427: the tick that closes the last part opens the waiting draft, then asks for the merge; the tick is saved either way */
function lastPart(store, item, step) {
  const parts = require("./spec-parts").partSteps(item);
  if (!parts.some((one) => one.id === step) || require("./steps-ship").openPartStep(item)) return;
  try {
    require("../ship/opens-green").readSaved(store);
    require("../ship/auto-next").startMerge(store.root, store, item.id);
  } catch (error) { process.stderr.write(`merge not asked: ${String(error.message).split("\n")[0].slice(0, 160)}\n`); }
}

/** The line ended on its own story, with what became of it */
function ended(item, step, kind, fields, now) {
  const resolution = M.resolution(kind, fields, "claude", now);
  const steps = item.steps.map((one) => (one.id === step.id ? { ...one, done: true, doneBy: "claude", doneAt: iso(now), resolution, ...(kind === "moved" ? { movedTo: fields.to } : {}) } : one));
  const what = kind !== "moved" ? `dropped (${fields.reason})` : `moved to ${fields.to === "track" ? "the track's still to do" : `#${fields.to}`}`;
  return M.logEntry({ ...item, steps }, "note", `line ${step.id} ${what}: ${step.text}`.slice(0, 2000), { by: "claude", now }).item;
}
const replaced = (list, ...items) => ({ ...list, items: list.items.map((one) => items.find((item) => item.id === one.id) || one) });

/** The line moved into another story: its mark "from #x" goes with it, and #x names its new home; all in one save */
function toStory(list, item, step, to, { now, root }) {
  const found = S.find(list, to);
  if (found.error) return found;
  const host = found.item;
  if (host.id === item.id) return refused(400, "Move a line into another story");
  if (host.inbox) return refused(409, `#${host.id} is an idea: accept it first (trickster story accept ${host.id})`);
  if (host.resolution || host.stage === "done") return refused(409, `#${host.id} has ended: nothing is put into it`);
  if (host.id === step.from) return refused(400, `#${host.id} can't hold itself: trickster story reopen ${host.id} "<why>"`);
  const busy = merging(root, host);
  if (busy) return refused(409, busy);
  if (!isFolded(step) && openSteps(host.steps || []) >= MAX_OPEN) return refused(409, tooMany(host.id));
  const id = host.nextStep || Math.max(0, ...(host.steps || []).map((one) => one.id)) + 1;
  const { serves, commit, unclear, ...line } = step; // a moved line is a new point: its question goes (#689)
  const lines = host.doneWhen?.length || 0;
  const moved = { ...line, id, openedAt: iso(now), ...(serves && lines ? { serves: Math.min(serves, lines) } : {}) };
  const source = list.items.find((one) => one.id === step.from && one.resolution?.kind === "put into");
  return { status: 200, item, list: replaced(list, ended(item, step, "moved", { to: host.id }, now),
    M.touch({ ...host, steps: [...(host.steps || []), moved], nextStep: id + 1 }, now),
    ...(source ? [{ ...source, resolution: { ...source.resolution, to: host.id } }] : [])) };
}

/** The line into its story's track, as "still to do" */
function toTrack(list, item, step, now) {
  // #x would stay "put into" the host and read as built at its merge: a lost wish
  if (isFolded(step)) return refused(409, `#${item.id}.${step.id} is the wish #${step.from}: it goes to no track: trickster story reopen ${step.from} "<why>", or trickster story step move ${item.id}.${step.id} --to <story>`);
  const T = require("./tracks");
  const plan = T.planOf(list);
  if (!T.activeOf(plan).some((track) => track.id === item.track)) return refused(409, `#${item.id} is in no track: trickster story set ${item.id} --track <track>, or move the line --to <story>`);
  const added = T.VERBS.todo({ words: [item.track, clean(step.text)] }, plan, list);
  if (added.error) return added;
  return { status: 200, item, list: replaced(T.fold(list, added.plan), ended(item, step, "moved", { to: "track" }, now)) };
}

/** `step move` and `step drop` */
function home(verb, rest, { store, local, cwd, caller }) {
  if (caller()) return { error: `story step ${verb}: refused for a subagent: only the main conversation moves or drops a line; report it in your hand-off` };
  const match = /^([^.]+)\.(\d+)$/.exec(rest[0] || "");
  const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  const why = clean(option("--why") ?? "");
  let to = option("--to");
  if (!match || (verb === "move" && !to) || (verb === "drop" && (!why || why.startsWith("--") || why.length > 200))) return { error: USAGE[verb] };
  const target = local(match[1]);
  if (target.error) return target;
  if (verb === "move" && to !== "track") {
    const named = local(to);
    if (named.error) return named;
    to = named.id;
  }
  const away = require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away";
  const now = store.now();
  const done = store.change((list) => {
    const found = S.find(list, target.id);
    if (found.error) return found;
    const item = found.item;
    const step = (item.steps || []).find((one) => one.id === Number(match[2]));
    if (!step || !isOpenStep(step)) return refused(409, `#${item.id} has no open step ${match[2]}`);
    if (step.type === "question") return refused(409, `#${item.id}.${step.id} is a question: trickster story answer ${item.id}.${step.id} "<answer>"`);
    if (verb === "drop" && isFolded(step)) return refused(409, `#${item.id}.${step.id} is the wish #${step.from}: it is never dropped: trickster story reopen ${step.from} "<why>", or trickster story step move ${item.id}.${step.id} --to <story>`);
    if (away) return require("./inbox").proposal(list, item, `step ${verb} ${step.id}: ${verb === "move" ? `to ${to}` : why}`, { by: "claude", now, exit: `step-${verb}` });
    if (verb === "drop") return { status: 200, item, list: replaced(list, M.touch(ended(item, step, "dropped", { reason: why }, now), now)) };
    return to === "track" ? toTrack(list, item, step, now) : toStory(list, item, step, to, { now, root: store.root });
  });
  return { ...done, away };
}

function run(command, rest, context) {
  const verb = command === "step" ? rest[0] : null;
  const done = verb ? home(verb, rest.slice(1), context) : mark(command, rest, context);
  if (done.error) { context.err(done.error); return 1; }
  const said = !verb ? "Step of" : done.away ? `Proposed (Away): step ${verb} on` : `Line ${verb === "move" ? "moved" : "dropped"} from`;
  context.out(`${said} #${done.item.id}: ${done.item.title}`);
  return 0;
}

module.exports = { run, merging, ended, git };
