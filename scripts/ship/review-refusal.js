// #1089 A: collect the reviews and known red checks before any CI wait. Shared by merge and its train.
const Facts = require("../story/facts");
const { refOf } = require("../story/clone");
const AC = require("./approval-carry");
const Short = require("../checks/short-path");
const { clean, refusal } = require("./pr-checks");
const { keyed } = require("../lib/config-ci");
const { remoteBase } = require("../lib/branches");
const { openLines } = require("../story/steps");
const { clip } = require("../story/text");

/** Preserve the strict gate's remedies, but name every missing reviewer in one refusal. */
function reviews(ctx, gate, store, story, pr, profile, unread, carry, approved, owes = new Set(), say) {
  const lines = [], head = String(pr.headRefOid).toLowerCase(), sha = head.slice(0, 7);
  const strict = (profile.knobs.review === "risky" && (story || profile.source === "forced")) || story?.route?.path === "risky";
  const touches = unread ? `diff not read (${unread})` : profile.file ? `touches ${profile.file} (strict)` : `is strict (${profile.why})`;
  // #973: the diff at the PR head names its own reader
  const base = pr.baseRefName || gate.config.branches.base;
  const at = { ...store, config: { ...store.config, branches: { ...store.config.branches, base } } };
  const found = unread ? null : Short.pathOf(ctx.root, at, head);
  const readers = Short.readersOf(found, story);
  if (found?.why.startsWith("diff not read")) lines.push(`PR #${pr.number}: ${found.why}: run merge again`);
  lines.push(...require("../lib/own-gates").refusals(ctx.root, gate.config, store, story, pr, say)); // #1198: in every check profile
  if (!story) {
    const work = !pr.isCrossRepository && (gate.config.branches.prefixes || []).some((one) => pr.headRefName.startsWith(`${one}/`));
    const reviewed = profile.knobs.review !== "none";
    // #1307 value 2: an outsider's documents go by the plain merge; a steering text still asks a reader
    if (!strict && (found?.steering || (found?.path === "short" && (work || !reviewed)))) lines.push(`PR #${pr.number} changes text that needs a reader, and a reader needs a story. Run trickster story add "<title>", then trickster story set <id> --branch ${pr.headRefName}`);
    if (strict) lines.push(`PR #${pr.number} ${touches}: its security review needs a story. Run trickster story add "<title>", then trickster story set <id> --branch ${pr.headRefName}, then the security-reviewer`);
    if (reviewed && !lines.length) {
      // #1307 value 2: this project's own work branch needs a story; a fork, contributor or automation is the person's plain merge
      // the title may be another person's text in a command to paste: only characters no shell reads
      const title = String(pr.title || "").replace(/[^\p{L}\p{N} .,:_#/-]+/gu, " ").replace(/\s+/g, " ").trim() || pr.headRefName;
      if (work) lines.push(`PR #${pr.number}: nobody reviewed this, and a review needs a story. Run trickster story add "${title}" --branch ${pr.headRefName}, then trickster next with the number it prints`);
      else if (!approved) console.log(`PR #${pr.number}: nobody reviewed this`);
    }
    return lines;
  }
  const refs = [String(story.id), refOf(story.id, store.clone())], list = Facts.readFacts(store.factsFile).facts;
  const counted = require("../story/steps-ship").sinceBuilt(story, list.filter((one) => refs.includes(String(one.story))));
  const called = AC.lookCalled(list, refs, ctx.root); // #1265 value 6
  const has = (role) => !(role === "security" && called) && (Facts.verdictAt(counted, refs, `${role}-reviewer`, head) === "APPROVED" || carry?.roles[role]);
  // #1265 value 6: after the call the approval is at the head or behind it, so the line names the call, not the distance
  const left = () => (called ? ": a card-reviewer called for a security look" : AC.behind(store, story));
  if (strict && !has("security")) {
    owes.add("security-reviewer");
    if (profile.why === "risky route") lines.push(`risky route needs the security-reviewer's APPROVED at ${sha}${left()}`);
    else lines.push(`#${story.id} ${touches}: ${unread ? "run merge again; if it stays unread, " : ""}run the security-reviewer on PR head ${sha}${left()}, then merge again`);
  }
  if (called && !strict && !has("security")) owes.add("security-reviewer") && lines.push(`PR #${pr.number}: #${story.id}: a card-reviewer called for a security look: it needs the security-reviewer's APPROVED at ${sha}`);
  let stale = false;
  const cardAsked = Short.askedOf(readers).includes("card"); // a short steering text is the security-reviewer's alone
  if (cardAsked && !has("card")) try { AC.staleRefusal(ctx, gate, store, story, pr, { approved, carry, unread: Boolean(unread) }); } catch (error) { stale = true; owes.add("card-reviewer"); lines.push(error.message); }
  // Keep the existing approved-fact / owner-accept contract for older stories with no reviewer verdict history.
  const reviewed = story.route?.path === "risky" || Short.reviewedBefore(list, refs, (old) => { const then = Short.pathOf(ctx.root, at, old); return then.why.startsWith("diff not read") || Short.readersOf(then, story) !== null; });
  const opts = { config: gate.config, pr };
  const accepted = AC.forcedAccept(counted, refs, ctx.root, head, opts)
    || counted.some((one) => one.kind === "approved" && one.via !== "forced" && String(one.data?.sha).toLowerCase() === head);
  if (readers?.includes("security") && !strict && !called && !has("security") && !AC.forcedAccept(counted, refs, ctx.root, head, opts)) owes.add("security-reviewer") && lines.push(`PR #${pr.number}: #${story.id} changes a steering text: it needs the security-reviewer's APPROVED at ${sha}${AC.behind(store, story)}`);
  // #1265 value 1: somebody reads every change: a security approval kept over code needs the card-reviewer at this head
  // #1307 value 1: where the profile's review is not none, the first change is read too
  const wanted = profile.knobs.review !== "none" || reviewed || readers || story.repair; // #1288: a repair is always read
  if (!stale && ((cardAsked && wanted) || carry?.code) && !has("card") && !accepted && !AC.approvedAt(ctx, gate, store, story, pr, { unread: Boolean(unread) }).counts) owes.add("card-reviewer") && lines.push(`PR #${pr.number}: #${story.id} needs the card-reviewer's APPROVED at ${sha}: trickster next ${story.id}`);
  for (const one of AC.openChanges(list, refs, ctx.root, head, opts)) owes.add(String(one.data.role).split("/")[0].replace("isolation-", "security-")) && lines.push(`open CHANGES: ${one.data.role} at ${String(one.data.sha).slice(0, 7)}${one.data.why ? ` (${one.data.why})` : ""}${String(one.data.role).startsWith("isolation-reviewer") ? `: only the security-reviewer's APPROVED at ${sha} answers it` : ""}`);
  return lines;
}

/**
 * #1307: the reviewer roles that still have to approve `head`, asked of `reviews` itself over the diff at the head, offline:
 * { sha, roles: ["card-reviewer", …] }, or null when nobody is owed or it cannot be read (the merge then refuses with its own words)
 */
function owed(root, store, story, head) {
  try {
    const { context, baseGate, trustedBranches } = require("./context"), CI = require("./ci-merge");
    const ctx = context(root), base = trustedBranches(root, { fetch: false }).base, gate = baseGate(root, base, { fetch: false });
    const pr = { headRefOid: head, headRefName: story.link?.branch, baseRefName: base };
    let files = null, unread = null;
    try { files = CI.localDiffOf(ctx, gate, pr); } catch (error) { unread = String(error.message).split(/\r?\n/)[0]; }
    const profile = require("../lib/profile").profileAt(ctx, { config: gate.config, story, files, settings: require("./settings-diff").sinceFork(root, remoteBase(base), head) });
    const carry = AC.atGate(ctx, gate, store, story, pr, { local: true, quiet: true, unread: Boolean(unread) });
    const roles = new Set();
    reviews(ctx, gate, store, story, pr, profile, unread, carry, false, roles, () => {}); // silent: `next --json` and hooks own stdout
    return roles.size ? { sha: String(head).slice(0, 7), roles: [...roles].sort() } : null;
  } catch { return null; }
}
/** The one line of `next` and ship's end, or "" */
function owedLine(root, store, story, head) {
  const found = head && story.stage !== "done" && owed(root, store, story, head);
  return found ? `#${story.id}: still to approve ${found.sha}: ${found.roles.join(", ")}` : "";
}

/** Ship's last line: who still has to approve the shipped head */
function sayOwed(ctx, id, sha) {
  const { store, story } = require("./story").linkedStory(ctx.root, ctx.config, { id, branch: ctx.branch });
  const line = story && owedLine(ctx.root, store, story, sha);
  if (line) console.log(line);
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
const stillClear = (store, story, changed, standing) => { const why = story && [lows(store, story), lines(store, story, changed), standing && require("./look-gate").turnedOff(store.root)].filter(Boolean).join("; "); if (why) throw new Error(why); }; // #1328: the switch read again

/** Added to a refusal that has another reason; pending never hides a red sibling, optional checks never enter. No polling here. */
function reds(checks, list, repo, github) {
  const red = (checks.checks || []).filter((one) => list.includes(one.name) && one.bucket === "fail");
  return red.length ? refusal({ checks: red }, [...new Set(red.map((one) => one.name))], { repo, list, github }) : null;
}

const refuse = (lines, added = [], owner = false) => { if (lines.filter(Boolean).length) throw Object.assign(new Error(keyed([...new Set(lines.filter(Boolean).map(clean))].join("; "), added)), { owner }); };
module.exports = { owed, owedLine, sayOwed, reviews, reds, refuse, lows, lines, stillClear };
