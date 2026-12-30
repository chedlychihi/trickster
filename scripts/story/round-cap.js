// The round-cap question (#84 Part 0; work-router Part 3): the question step
// the agent-stop hook writes after `review.fixRounds` fix rounds, and the owner's four answers to it. Only
// `trickster story answer` (never under TRICKSTER_AGENT) and the dashboard's answer button rule on it (approvals and a
// merge only close it); each answer resolves
// the step first (a story with an open step can neither merge nor be resolved), then does its effects.
// Tests: test/story/guardrails-answers.test.js, guardrails-rounds.test.js, guardrails-threats.test.js.
const S = require("./stories");
const Inbox = require("./inbox");
const { clean, clip, refused } = require("./text");
const { makeStep, askLine, isRoundCap } = require("./steps");
const M = require("./management");

const WORDS = ["more", "accept", "split", "drop"];
const MAX_REASON = 200;
const MAX_POINTS = 2000;
const USAGE = `A round-cap question is answered with one of: more, accept, split, drop: <reason> (the reason is required, at most ${MAX_REASON} characters)`;
const openOf = (item) => (item?.steps || []).find((step) => isRoundCap(step) && !step.done) || null;

/** #1172 value 14: why no builder, test-writer or Codex job starts on the story, or null */
const startRefusal = (item) => (openOf(item) ? `#${item.id} has an open round-cap question: answer it first (trickster next ${item.id})` : null);

/** #1172 value 16: from when the clone is unattended (the later turn-on of Away and the night run still on), in ms, or null */
function unattendedSince(root, config, now = Date.now()) {
  const WM = require("../lib/workflow-mode"), Switches = require("../lib/switches");
  const since = [];
  if (WM.currentMode(root, config, now) === "Away") since.push(Date.parse(WM.settingsOf(root).read("trickster.awayStarted")) || 0);
  if (Switches.nightOn(root, now)) since.push(Date.parse(Switches.get(root, "nightRun").entry.at) || 0);
  return since.length ? Math.max(...since) : null;
}

/** Why the orchestrator may not give this answer to the question step, or null (#1172 value 16) */
function unattendedRefusal(store, item, step, value, now) {
  const no = (why) => `trickster story answer --unattended: ${why}`;
  const since = unattendedSince(store.root, store.config, now);
  if (since === null) return no("only while unattended (Away, or a night run before its end)");
  if (!step || step.by !== "hook" || !isRoundCap(step)) return no("it answers the hook's round-cap question only");
  const word = parse(value).word;
  if (!word) return null; // answer() names the usage
  if (word === "drop") return no("drop is the owner's");
  if (item.steps.some((one) => isRoundCap(one) && one.doneBy === "orchestrator" && Date.parse(one.doneAt) >= since)) return no(`#${item.id} had its one unattended answer this night: it waits for the owner`);
  const AC = require("../ship/approval-carry");
  const refs = [String(item.id), require("./clone").refOf(item.id, store.clone())];
  const read = (ref) => require("node:child_process").spawnSync("git", ["rev-parse", "--verify", "--quiet", ref], { cwd: store.root, encoding: "utf8", windowsHide: true }).stdout.trim();
  const branch = item.link?.branch, head = branch ? read(`refs/heads/${branch}`) || read(`refs/remotes/origin/${branch}`) : "";
  const roles = AC.openChanges(require("./facts").readFacts(store.factsFile).facts, refs, store.root, head, { config: require("../lib/own-gates").configFor(store.root, store.config) }).map((one) => String(one.data.role).split("/")[0]);
  // #1289 part C: a night run may give one more round; the merge still needs the security-reviewer's approval
  const night = () => require("../lib/switches").nightOn(store.root) && require("../lib/workflow-mode").currentMode(store.root, store.config, now) !== "Away";
  if (roles.includes("security-reviewer") && !(word === "more" && night())) return no("the security-reviewer's CHANGES is open: only the owner answers over it (a night run may answer more)");
  if (word === "more") return null;
  const other = roles.find((role) => role !== "card-reviewer");
  if (other) return no(`${word} waits while the ${other}'s CHANGES is open (more is allowed)`);
  if (!head || !AC.holds(store.root, store.config, step.sha, head)) return no(`${word} needs the branch head at the question's sha ${String(step.sha).slice(0, 9)} (more is allowed)`);
  return null;
}

/** "more" | "accept" | "split" | "drop: <reason>" → { word, reason, text } or { error } */
function parse(value) {
  const text = clean(value);
  const found = /^(more|accept|split|drop)(?:\s*:\s*(.*))?$/i.exec(text);
  if (!found) return { error: USAGE };
  const word = found[1].toLowerCase();
  const reason = (found[2] || "").trim();
  if (word === "drop" && (!reason || reason.length > MAX_REASON)) return { error: USAGE };
  return { word, reason, text };
}

/** The question's text: the findings, cut at 2000 code points with the `more:` pointer to the hand-off */
function questionText(id, fixRounds, findings, more) {
  const head = `Round cap: #${id} still CHANGES after ${fixRounds} fix rounds. Open findings: `;
  const text = head + (findings.join("; ") || "none listed");
  if ([...text].length <= MAX_POINTS) return text;
  const tail = ` … more: ${more}`;
  return `${[...text].slice(0, MAX_POINTS - [...tail].length).join("")}${tail}`;
}

/** The item with its question step added (written by the hook, on `sha`, holding `findings`) or its open one joined by them */
function ask(item, { sha, findings, fixRounds, more, now, session = process.env.CLAUDE_CODE_SESSION_ID }) {
  const open = (item.steps || []).find((step) => isRoundCap(step) && step.by === "hook" && !step.done);
  const at = new Date(now).toISOString();
  if (open) {
    if (open.sha !== sha || !findings.length) return item;
    const joined = [...new Set([...(open.findings || []), ...findings])].slice(0, 60);
    const text = questionText(item.id, fixRounds, joined, more);
    const needs = String(item.needs || "").split("\n").map((line) => (line.startsWith(askLine(open.id)) ? `${askLine(open.id)} ${clip(text, 160)}` : line)).join("\n");
    return { ...item, steps: item.steps.map((step) => (step === open ? { ...step, text: clean(text), findings: joined } : step)), needs, updatedAt: at };
  }
  const id = item.nextStep || Math.max(1, ...(item.steps || []).map((step) => step.id + 1));
  const text = questionText(item.id, fixRounds, findings, more);
  const step = { ...makeStep(id, text, { now, type: "question" }), by: "hook", sha, findings, ...(session ? { session } : {}) };
  const needs = [item.needs, `${askLine(id)} ${clip(text, 160)}`].filter(Boolean).join("\n");
  return { ...item, steps: [...(item.steps || []), step], nextStep: id + 1, needs, updatedAt: at };
}

/** #876, #1273 value 11: a reviewer role stopped twice with no verdict line: a note in the story's log and one line to the main
 * conversation, once until that role's next verdict; no question */
function noteNoVerdict(item, { role, now, dir, session }) {
  const head = `No verdict: #${item.id} ${role} stopped twice without a verdict line`;
  const last = (item.log || []).findLast((one) => one.text === head || (one.type === "report" && one.role === role && one.sha));
  if (last?.text === head) return item;
  require("../hooks/agents-status-lib").push(dir, session, `trickster: ${head}`);
  return { ...M.logEntry(item, "note", head, { by: "hook", now }).item, updatedAt: new Date(now).toISOString() };
}

/** #1273: the "No verdict" questions an older version left open close once, at a session start */
function closeNoVerdicts(store) {
  const left = (item) => (item.steps || []).some((step) => step.type === "question" && step.by === "hook" && !step.done && noVerdictOf(item, step));
  if (!store.read().items.some(left)) return;
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (left(item)
    ? { ...closeHook(item, { pick: (step) => noVerdictOf(item, step), answer: () => "closed: a missing verdict is a note now", by: "hook", now: store.now() }), updatedAt: new Date(store.now()).toISOString() }
    : item)) } }));
}

/** #1151: the hook's open questions that `pick` takes, closed with `answer(step)`, their needs-you lines gone; no ruling */
function closeHook(item, { pick, answer, by, now }) {
  const ids = (item.steps || []).filter((step) => step.type === "question" && step.by === "hook" && !step.done && pick(step)).map((step) => step.id);
  if (!ids.length) return item;
  const at = new Date(now).toISOString();
  const steps = item.steps.map((step) => (ids.includes(step.id) ? { ...step, answer: answer(step), done: true, doneBy: by, doneAt: at, resolution: M.resolution("done", {}, by, now) } : step));
  const needs = String(item.needs || "").split("\n").filter((line) => line && !ids.some((id) => line.startsWith(askLine(id)))).join("\n") || null;
  return { ...item, steps, needs };
}

/** #1490: the hook's open question closes, as no ruling, when every role that said CHANGES (or BLOCKED) since the reset has
 * APPROVED as its latest verdict at `sha`, a head none of them refused; `facts`: the story's own, the new verdict among them */
function closeByApprovals(item, { sha, facts, now }) {
  const { from, strict } = require("./route").resetOf(facts, item.steps, item.log);
  const latest = new Map(), refused = new Set(), heads = new Set();
  for (const one of facts) {
    const at = Date.parse(one.ts);
    if (one.kind !== "verdict" || one.via === "forced" || !(strict ? at > from : at >= from)) continue;
    const role = String(one.data?.role).split("/")[0];
    latest.set(role, one.data);
    if (one.data?.verdict !== "APPROVED") { refused.add(role); heads.add(one.data?.sha); }
  }
  const all = refused.size && !heads.has(sha) && [...refused].every((role) => latest.get(role).verdict === "APPROVED" && latest.get(role).sha === sha);
  return all ? closeHook(item, { pick: isRoundCap, answer: () => `closed: every reviewer that said CHANGES approved ${sha.slice(0, 9)}`, by: "hook", now }) : item;
}

const noVerdictOf = (item, step) => (step.text.startsWith(`No verdict: #${item.id} `) ? step.text.split(" ")[3] : null);

/** The story's merge of PR `pr` at `at` closes the hook's questions asked before it; `facts`: the story's own */
function closeByMerge(item, { pr, at, facts, by }) {
  const judged = (role, since) => facts.some((one) => one.kind === "verdict" && String(one.data?.role).split("/")[0] === role && Date.parse(one.ts) >= since);
  return closeHook(item, { pick: (step) => Date.parse(step.addedAt) <= at, by, now: at, answer: (step) => {
    const role = noVerdictOf(item, step);
    return `closed by the merge of PR #${pr}${role && !judged(role, Date.parse(step.addedAt)) ? "; no verdict was recorded" : ""}`;
  } });
}

/**
 * The answer to the story's question step `stepId` as one list change: the step resolved by the owner with its decision
 * entry (source `source`, `at` the step's doneAt), then the effects of accept (each open finding one Inbox idea, `approved`
 * forced), split (the findings to a new story, then as accept) or drop (the caller then runs `finish`).
 * → { list, item, facts, drop? } or a refusal
 */
function answer(list, id, stepId, value, { now, source = "owner", by = "owner", config, kinds }) {
  const found = S.find(list, id);
  if (found.error) return found;
  const step = found.item.steps.find((one) => one.id === Number(stepId));
  if (!step) return refused(404, `No step ${stepId} in #${found.item.id}`);
  if (step.by !== "hook") return refused(409, `Step ${step.id} of #${found.item.id} is not the hook's round-cap question: it is answered as an ordinary step is, and rules nothing`);
  if (step.done) return refused(409, `Step ${step.id} of #${found.item.id} is answered already`);
  const parsed = parse(value);
  if (parsed.error) return refused(400, parsed.error);
  let result = S.stepStory(list, found.item.id, { step: step.id, answer: parsed.text, ruling: true }, { by, now });
  if (result.error) return result;
  const done = result.item.steps.find((one) => one.id === step.id);
  const who = by === "owner" ? { by: "you", says: "You" } : { by, says: "Orchestrator" };
  const entry = { at: done.doneAt, by: who.by, type: "decision", kind: "decision", source, text: `${clip(step.text, 150)} · ${who.says}: ${parsed.text}` };
  const item = { ...result.item, log: [...(result.item.log || []), entry] };
  let next = { ...result.list, items: result.list.items.map((one) => (one.id === item.id ? item : one)) };
  const findings = step.findings || [];
  const facts = [];
  if (parsed.word === "accept") {
    for (const finding of findings) {
      const idea = Inbox.idea(next, `from #${item.id}: ${finding}`, { by: "you", now, config });
      if (idea.error) return idea;
      next = idea.list;
    }
  }
  if (parsed.word === "split") {
    const made = S.addStory(next, { title: `Findings of the round cap on #${item.id}`, details: findings.join("\n") || "none listed" }, { by: "you", now, config, kinds });
    if (made.error) return made;
    next = made.list;
  }
  if (["accept", "split"].includes(parsed.word)) facts.push({ story: String(item.id), kind: "approved", by, via: "forced", ts: done.doneAt, data: { sha: step.sha, reason: `round-cap ${parsed.word}: ${findings.length} open findings accepted` } });
  return { status: 200, id: item.id, list: next, item: next.items.find((one) => one.id === item.id), updatedAt: item.updatedAt, facts,
    ...(parsed.word === "drop" ? { drop: { reason: parsed.reason } } : {}) };
}

/** The PR a drop may close: the story's latest non-forced `pr` or `shipped` fact's, when gh says it is open and its head is the story's branch → { pr } or { skipped: <why> } */
function closable(store, id, env) {
  const { refOf } = require("./clone");
  const refs = [String(id), refOf(id, store.clone())];
  const facts = require("./facts").readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
  const named = facts.findLast((one) => ["pr", "shipped"].includes(one.kind) && one.via !== "forced" && Number(one.data?.pr) > 0);
  const linked = store.read().items.find((one) => one.id === id)?.link?.pr;
  if (!named) return { skipped: linked ? `no PR closed: PR #${linked} is the story's link, but no ship or merge tool named it` : "no PR to close" };
  const branch = facts.findLast((one) => one.kind === "agent-started" && one.data?.branch)?.data.branch || store.read().items.find((one) => one.id === id)?.link?.branch;
  try {
    const view = JSON.parse(require("../lib/gh").gh(["pr", "view", String(named.data.pr), "--json", "headRefName,state"], { cwd: store.root, env }) || "null");
    if (view?.state === "OPEN" && branch && view.headRefName === branch) return { pr: Number(named.data.pr) };
    return { skipped: `no PR closed: PR #${named.data.pr} is not an open PR of ${branch || "the story's branch"}` };
  } catch (error) { return { skipped: `no PR closed: gh could not show PR #${named.data.pr}: ${error.message}` }; }
}

/** After a drop's answer: the story's own open PR closed through gh (an argument array, the reason one argument), then the story ended as dropped; the branch is kept → the store change, with `note` when no PR was closed */
function finish(store, id, drop, { now, env = process.env } = {}) {
  const resolve = (list) => require("./resolve").resolve(list, String(id), "dropped", { reason: drop.reason }, { by: "you", now });
  const dry = resolve(store.read());
  if (dry.error) return dry;
  const found = closable(store, id, env);
  if (found.pr) {
    try { require("../lib/gh").gh(["pr", "close", String(found.pr), `--comment=${drop.reason}`], { cwd: store.root, env }); } catch (error) { return refused(502, `The question is answered, but gh did not close PR #${found.pr}: ${error.message}; close it, then trickster story end ${id} dropped --why "<reason>"`); }
  }
  const done = store.change((list) => resolve(list));
  return found.skipped ? { ...done, note: found.skipped } : done;
}

module.exports = { unattendedSince, unattendedRefusal, WORDS, USAGE, isRoundCap, openOf, startRefusal, parse, questionText, ask, closeByApprovals, noteNoVerdict, closeNoVerdicts, closeByMerge, answer, finish };
