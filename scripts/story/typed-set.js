// A typed change of a story's fields, as `trickster story set` and the dashboard make it (one gate for both): an agent or
// PR typed with --force leaves a forced fact (the stage is derived, never typed past a flag), a kind fixed by a card or
// a started agent is refused, and every story rule (stories.js, rules.js) applies on save. Tests:
// test/phase3-stories.test.js, test/phase6-dashboard.test.js.
const { execFileSync } = require("child_process");
const S = require("./stories");
const Inbox = require("./inbox");
const Branch = require("./branch-setting");

// The fields a fact sets: typed with --force they leave a forced fact (story check and the retro list them)
const DERIVED = ["agent", "pr"];

/** Whether origin lists `branch`: true, false, or null when the call fails (an unknown remote never frees a link) */
function onRemote(root, branch) {
  try {
    return Boolean(execFileSync("git", ["ls-remote", "--heads", "origin", `refs/heads/${branch}`], { cwd: root, encoding: "utf8", timeout: 30000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim());
  } catch { return null; }
}

/** The one agent gate: an agent's done, drop, decline or wont-do is a `later` log entry (a proposal), never the change */
function agentProposal(list, id, label, reason, { by, now }) {
  const found = S.find(list, id);
  return found.error ? found : Inbox.proposal(list, found.item, `${label}: ${reason || found.item.title}`, { by, now });
}

/** { status, item } or { status, error } */
function typedSet(store, id, fields, { by = "claude", force, actor = by, now = store.now(), expect, why, agent = Boolean(process.env.TRICKSTER_AGENT) } = {}) {
  // a subagent never forces (owner 29-11): cli.js asks the call log (call-log.js) and TRICKSTER_AGENT; this second layer sees only the variable
  if (agent && force !== undefined) return { status: 403, error: `a subagent's --force is refused: only the main conversation forces a field (${actor})` };
  const list = store.read();
  let moved = false;
  let movedFrom = null;
  let shared = null; // #1142: the old shared branch of a story that moves to its own (no --force)
  const item = list.items.find((one) => String(one.id) === String(id));
  if (item && ("pr" in fields || "branch" in fields)) {
    const linked = S.linkFrom(fields, item.link);
    if (linked.error) return linked;
    const conflict = require("./links").samePr(item, linked.link || { pr: null, branch: null }, list.view, { asked: "pr" in fields, items: list.items });
    // owner 10-12 (#887): a branch with no PR and no remote copy moves with a reason; the move leaves a forced fact
    moved = Boolean(conflict) && typeof force === "string" && force.trim() !== "" && "branch" in fields && require("./links").movableLink(item, { onRemote: (branch) => onRemote(store.root, branch) });
    if (conflict && !moved && !agent && "branch" in fields && !("pr" in fields) && require("./links").sharedBranch(item, store)) shared = item.link.branch; // #1142: no --force needed
    if (conflict && !moved && !shared) return { status: 409, error: conflict };
    if (moved) movedFrom = item.link.branch;
  }
  if (item && "storyBranch" in fields) {
    if (!["on", "off", "auto"].includes(fields.storyBranch)) return { status: 400, error: "--story-branch is on, off or auto" };
    const merged = Branch.firstMerge(store, item);
    if (merged) return { status: 409, error: `#${id}'s first part merged (PR #${merged.data.pr}); the story branch setting is fixed now` };
    if (agent) return store.change((list) => agentProposal(list, id, `Story branch ${fields.storyBranch}`, null, { by: actor, now }));
  }
  if (item && agent && (fields.stage === "done" || fields.resolution?.kind === "wont-do" || fields.drop)) {
    return store.change((list) => agentProposal(list, id, "Close", fields.resolution?.reason || fields.reason || force, { by: actor, now }));
  }
  const fixed = item && "kind" in fields && fields.kind !== item.kind ? require("./cards").kindFixed(store, item) : null;
  if (fixed) return { status: 409, error: fixed };
  // every field typed with --force leaves a forced fact, decided by a fact or not (story check and the retro list them)
  const forcedKeys = force ? DERIVED.filter((key) => key in fields) : [];
  const forced = Object.fromEntries(forcedKeys.map((key) => [key, fields[key]]));
  if (moved) Object.assign(forced, { branch: fields.branch, movedFrom });
  let result = store.change((list) => {
    const before = S.find(list, id).item;
    if (before && "storyBranch" in fields) {
      const merged = Branch.firstMerge(store, before);
      if (merged) return { status: 409, error: `#${id}'s first part merged (PR #${merged.data.pr}); the story branch setting is fixed now` };
    }
    const frozen = before && Branch.firstMerge(store, before) ? Branch.ruleOf(store, before) : null;
    const changed = S.setStory(list, String(id), fields, { by, now, expect, kinds: store.kinds, config: store.config, move: moved || Boolean(shared) });
    if (changed.error) return changed;
    // stamp only when the setting is typed or frozen: any other edit (and its Undo) leaves the item as it was
    if (frozen || "storyBranch" in fields) changed.item.storyBranchRule = frozen || Branch.ruleOf(store, changed.item);
    return changed;
  }, { why, agent });
  if (!result.error && shared) { // the note names the shared branch the story leaves
    const noted = store.change((list) => S.withItem(list, id, (one) => { const made = require("./management").logEntry(one, "note", `branch moved from the shared branch ${shared} to ${fields.branch}`, { now }); return made.error ? made : { item: made.item }; }, { now }));
    if (noted.error) return { status: 409, error: noted.error };
  }
  if (!result.error && (forcedKeys.length || moved)) {
    const recorded = store.record({ story: String(id), kind: "forced", by: actor, via: "forced", agent: agent ? actor : null, data: { fields: forced, reason: force } });
    if (recorded.error) return { status: 409, error: recorded.error };
    result = { status: 200, item: store.read().items.find((one) => String(one.id) === String(id)) };
  }
  return result;
}

module.exports = { typedSet, agentProposal };
