// #1089 A: collect the reviews and known red checks before any CI wait. Shared by merge and its train.
const Facts = require("../story/facts");
const { refOf } = require("../story/clone");
const AC = require("./approval-carry");
const Short = require("../checks/short-path");
const { clean, refusal } = require("./pr-checks");
const { keyed } = require("../lib/config-ci");
const { openLines } = require("../story/steps");
const { clip } = require("../story/text");

/** Preserve the strict gate's remedies, but name every missing reviewer in one refusal. */
function reviews(ctx, gate, store, story, pr, profile, unread, carry, approved) {
  const lines = [], head = String(pr.headRefOid).toLowerCase(), sha = head.slice(0, 7);
  const strict = (profile.knobs.review === "risky" && (story || profile.source === "forced")) || story?.route?.path === "risky";
  const touches = unread ? `diff not read (${unread})` : profile.file ? `touches ${profile.file} (strict)` : `is strict (${profile.why})`;
  // #973: the diff at the PR head names its own reader
  const base = pr.baseRefName || gate.config.branches.base;
  const at = { ...store, config: { ...store.config, branches: { ...store.config.branches, base } } };
  const found = unread ? null : Short.pathOf(ctx.root, at, head);
  const readers = Short.readersOf(found, story);
  if (found?.why.startsWith("diff not read")) lines.push(`PR #${pr.number}: ${found.why}: run merge again`);
  lines.push(...require("../lib/own-gates").refusals(ctx.root, gate.config, store, story, pr)); // #1198: in every check profile
  if (!story) {
    if (!strict && (found?.path === "short" || found?.steering)) lines.push(`PR #${pr.number} changes text that needs a reader, and a reader needs a story. Run trickster story add "<title>", then trickster story set <id> --branch ${pr.headRefName}`);
    if (strict) lines.push(`PR #${pr.number} ${touches}: its security review needs a story. Run trickster story add "<title>", then trickster story set <id> --branch ${pr.headRefName}, then the security-reviewer`);
    return lines;
  }
  const refs = [String(story.id), refOf(story.id, store.clone())], list = Facts.readFacts(store.factsFile).facts;
  const called = AC.lookCalled(list, refs, ctx.root); // #1265 value 6
  const has = (role) => !(role === "security" && called) && (Facts.verdictAt(list, refs, `${role}-reviewer`, head) === "APPROVED" || carry?.roles[role]);
  // #1265 value 6: after the call the approval is at the head or behind it, so the line names the call, not the distance
  const left = () => (called ? ": a card-reviewer called for a security look" : AC.behind(store, story));
  if (strict && !has("security")) {
    if (profile.why === "risky route") lines.push(`risky route needs the security-reviewer's APPROVED at ${sha}${left()}`);
    else lines.push(`#${story.id} ${touches}: ${unread ? "run merge again; if it stays unread, " : ""}run the security-reviewer on PR head ${sha}${left()}, then merge again`);
  }
  if (called && !strict && !has("security")) lines.push(`PR #${pr.number}: #${story.id}: a card-reviewer called for a security look: it needs the security-reviewer's APPROVED at ${sha}`);
  let stale = false;
  const cardAsked = Short.askedOf(readers).includes("card"); // a short steering text is the security-reviewer's alone
  if (cardAsked && !has("card")) try { AC.staleRefusal(ctx, gate, store, story, pr, { approved, carry, unread: Boolean(unread) }); } catch (error) { stale = true; lines.push(error.message); }
  // Keep the existing approved-fact / owner-accept contract for older stories with no reviewer verdict history.
  const reviewed = story.route?.path === "risky" || Short.reviewedBefore(list, refs, (old) => { const then = Short.pathOf(ctx.root, at, old); return then.why.startsWith("diff not read") || Short.readersOf(then, story) !== null; });
  const opts = { config: gate.config, pr };
  const accepted = AC.forcedAccept(list, refs, ctx.root, head, opts)
    || list.some((one) => refs.includes(String(one.story)) && one.kind === "approved" && one.via !== "forced" && String(one.data?.sha).toLowerCase() === head);
  if (readers?.includes("security") && !strict && !called && !has("security") && !AC.forcedAccept(list, refs, ctx.root, head, opts)) lines.push(`PR #${pr.number}: #${story.id} changes a steering text: it needs the security-reviewer's APPROVED at ${sha}${AC.behind(store, story)}`);
  // #1265 value 1: somebody reads every change: a security approval kept over code needs the card-reviewer at this head
  if (!stale && ((cardAsked && (reviewed || readers)) || carry?.code) && !has("card") && !accepted && !AC.approvedAt(ctx, gate, store, story, pr, { unread: Boolean(unread) }).counts) lines.push(`PR #${pr.number}: #${story.id} needs the card-reviewer's APPROVED at ${sha}`);
  for (const one of AC.openChanges(list, refs, ctx.root, head, opts)) lines.push(`open CHANGES: ${one.data.role} at ${String(one.data.sha).slice(0, 7)}${one.data.why ? ` (${one.data.why})` : ""}${String(one.data.role).startsWith("isolation-reviewer") ? `: only the security-reviewer's APPROVED at ${sha} answers it` : ""}`);
  return lines;
}

/** #1151: why the merge waits for the story's unanswered lows, each with its command, else null */
function lows(store, story) {
  const Lows = require("../story/verdict-lows");
  const open = Lows.openOf(store, story.id);
  return open.length ? `#${story.id} has ${open.length === 1 ? "an unanswered low" : "unanswered lows"}: ${open.map((low) => `${Lows.answerWith(story.id, low)} (${low.file}: ${low.text})`).join(", ")}` : null;
}
/** #1192: why the merge waits for the story's checklist, each open line with its three commands (a line "from #x" is never
 * dropped: #x is reopened), else null. A PR of only specs (`changed`: its files, unknown: undefined) ends nothing and passes */
function lines(store, story, changed) {
  const item = store.read().items.find((one) => one.id === story.id);
  const own = [String(story.id), refOf(story.id, store.clone())];
  const work = () => changed.some(Facts.workFile(item.kind, Facts.readFacts(store.factsFile).facts.filter((one) => own.includes(String(one.story)))));
  const open = changed?.length && item && !work() ? [] : openLines(item);
  return open.length ? `#${story.id} waits for its checklist: ${open.map((step) => {
    const ref = `${story.id}.${step.id}`;
    const third = step.from === undefined ? `trickster story step drop ${ref} --why "<text>"` : `trickster story reopen ${step.from} "<why>"`;
    return `${ref} ${clip(step.text, 80)} (trickster story tick ${ref} <commit> | trickster story step move ${ref} --to <story>${step.from === undefined ? "|track" : ""} | ${third})`;
  }).join("; ")}` : null;
}
/** Lows and lines asked again right before a merge: thrown */
const stillClear = (store, story, changed) => { const why = story && [lows(store, story), lines(store, story, changed)].filter(Boolean).join("; "); if (why) throw new Error(why); };

/** Added to a refusal that has another reason; pending never hides a red sibling, optional checks never enter. No polling here. */
function reds(checks, list, repo, github) {
  const red = (checks.checks || []).filter((one) => list.includes(one.name) && one.bucket === "fail");
  return red.length ? refusal({ checks: red }, [...new Set(red.map((one) => one.name))], { repo, list, github }) : null;
}

const refuse = (lines, added = []) => { if (lines.filter(Boolean).length) throw new Error(keyed([...new Set(lines.filter(Boolean).map(clean))].join("; "), added)); };
module.exports = { reviews, reds, refuse, lows, lines, stillClear };
