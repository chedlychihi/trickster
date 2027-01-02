// #1192 (story-three-things, values 3 and 7): a story leaves the list without a merge only by `put <x> into <y>` or
// `end <id> answered|dropped --why`; `accept <id>` takes an idea in. The main conversation only; in Away each is a
// proposal. Tests: test/story/put-into.test.js.
const S = require("./stories");
const M = require("./management");
const Inbox = require("./inbox");
const { canFold, isFolded, isLine } = require("./steps");
const { refused, clean } = require("./text");

const USAGE = { put: "Usage: trickster story put <x> into <y>", end: 'Usage: trickster story end <id> answered|dropped --why "<text>"', accept: "Usage: trickster story accept <id> [--track <id|name>]" };
const ended = (item) => Boolean(item.resolution) || item.stage === "done";

/** The wishes `item` still holds as open lines, as their refusal (value 3: each is moved or reopened, never dropped), else null */
function wishes(item) {
  const held = (item.steps || []).filter((step) => isFolded(step) && isLine(step));
  return held.length ? `#${item.id} holds ${held.map((step) => `#${step.from}`).join(", ")}: move or reopen each first: ${held.map((step) => `trickster story reopen ${step.from} "<why>" (or story step move ${item.id}.${step.id} --to <story>)`).join("; ")}` : null;
}

function putInto(list, x, y, options) {
  if (x.id === y.id) return refused(400, "A story can't be put into itself");
  if (x.resolution?.kind === "put into" && x.resolution.to === y.id) return { status: 200, list, item: x, already: true };
  if (ended(x)) return refused(409, `#${x.id} has ended already`);
  if (y.inbox) return refused(409, `#${y.id} is an idea: accept it first (trickster story accept ${y.id})`);
  if (ended(y)) return refused(409, `#${y.id} has ended: nothing is put into it`);
  const running = x.agent ? `${x.agent} is on it` : list.view.prs?.[x.link?.pr]?.state === "OPEN" || require("./draft-prs").forStory(x, list.view) ? `PR #${x.link.pr || "(draft)"} is open` : null;
  if (running) return refused(409, `#${x.id} is running (${running}): end that first`);
  const busy = require("./checklist").merging(options.root, y);
  if (busy) return refused(409, busy);
  if (!canFold(y, x)) return refused(409, `#${x.id} has merged work of its own: it can't become a line of #${y.id}`);
  return M.event(list, x, "resolved", { kind: "put into", to: y.id, folded: true }, options);
}

function endIt(list, item, kind, why, options) {
  if (!["answered", "dropped"].includes(kind)) return refused(400, USAGE.end);
  if (!why || why.startsWith("--") || why.length > 200) return refused(400, `${USAGE.end} (the reason: at most 200 characters)`);
  if (ended(item)) return refused(409, `#${item.id} has ended already`);
  const held = wishes(item);
  if (kind === "answered" && require("./resolve").emptyRootCause(item.details)) return refused(409, "Root cause is empty: write why it happened before closing (rule story-writing)");
  if (held) return refused(409, held);
  const stopped = kind === "dropped" ? require("./round-cap").closeByStop(list, item, options) : { list, item };
  return M.event(stopped.list, stopped.item, "resolved", { kind, reason: why }, options);
}

function run(command, rest, { store, out, err, local, cwd, caller }) {
  const fail = (line) => { err(line); return 1; };
  const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  if (caller()) return fail(`story ${command}: refused for a subagent: only the main conversation ends or moves a story; report it in your hand-off`);
  if (command === "put" && (rest[1] !== "into" || rest[2] === undefined)) return fail(USAGE.put);
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const into = command === "put" ? local(rest[2]) : {};
  if (into.error) return fail(into.error);
  const away = require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away";
  const why = clean(option("--why") ?? "");
  const options = { by: "claude", now: store.now(), config: store.config, root: store.root };
  let proposed = false;
  const done = store.change((list) => {
    const found = S.find(list, target.id), host = into.id === undefined ? {} : S.find(list, into.id);
    if (found.error || host.error) return found.error ? found : host;
    const item = found.item;
    if (command === "accept" && !item.inbox) return refused(409, `#${item.id} is no idea`);
    const result = command === "put" ? putInto(list, item, host.item, options)
      : command === "end" ? endIt(list, item, rest[1], why, options)
      : away ? { list, item } : Inbox.triage(list, item.id, "accept", {}, options);
    if (!away || !result.list || result.already) return result;
    proposed = true;
    const text = command === "put" ? `put into #${into.id}` : command === "end" ? `${rest[1]}: ${why}` : "accept";
    return Inbox.proposal(list, item, text, { ...options, exit: command });
  }, { placement: { track: option("--track") } });
  if (done.error) return fail(done.error);
  if (proposed) out(`Proposed (Away): story ${command} #${done.item.id}, the user decides`);
  else if (command === "put") out(done.already ? `#${target.id} is in #${into.id} already` : `Put #${target.id} into #${into.id}: its merge waits for that line`);
  else out(`${command === "end" ? `Ended (${rest[1]})` : "Accepted"} #${done.item.id}: ${done.item.title}`);
  if (command === "accept" && !proposed && option("--track") !== undefined) out(require("./tracks").fillAccepted(store, done.item.id, option("--track")));
  return 0;
}

module.exports = { run, wishes };
