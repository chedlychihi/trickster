// Resolution validation happens before recording anything. The fact is the replayable trail.
const { refused } = require("./text");
const M = require("./management");
const KINDS = ["done", "moved", "duplicate", "wont-do", "parked", "answered", "put into", "dropped"]; // the last three: ends.js (#1192)

// #893: a `Root cause:` heading with no text before the next heading line (Improve:, Fix:) blocks closing
function emptyRootCause(details) {
  const m = /^[ \t]*Root cause:(.*(?:\r?\n(?![ \t]*[A-Z][A-Za-z ]*:).*)*)/m.exec(details || "");
  return !!m && !m[1].trim();
}

function resolve(list, ref, kind, fields = {}, { by = "you", now, agent = false, away = false, facts = [], clone = null } = {}) {
  const S = require("./stories");
  const match = /^#?(\d+)(?:\.(\d+))?$/.exec(String(ref ?? ""));
  if (!match) return refused(400, "Resolve needs <id>[.<step>]");
  const found = S.find(list, match[1]);
  if (found.error) return found;
  let item = found.item;
  const step =match[2] ? item.steps.find((one) => one.id === Number(match[2])) : null;
  if (match[2] && !step) return refused(404, `No step ${match[2]} in #${item.id}`);
  if (agent && require("./steps").isFolded(step)) return refused(403, require("./steps").foldedRefusal(item.id, step));
  if (step && require("./steps").isRoundCap(step)) return refused(409, require("./steps").capRefusal(item.id, step));
  if (!KINDS.includes(kind)) return refused(400, `A resolution is one of: ${KINDS.join(", ")}`);
  if (away || (agent && kind === "wont-do")) return require("./inbox").proposal(list, item, `${kind}${step ? ` step ${step.id}` : ""}: ${fields.reason || item.title}`, { by, now });
  if (!step && kind === "dropped") { // #1493 value 7: stopping closes an open round-cap question, as no ruling
    const RC = require("./round-cap");
    const closed = RC.closeHook(item, { pick: RC.isRoundCap, answer: () => "closed: the story was dropped", by, now });
    list = { ...list, items: list.items.map((one) => (one === item ? closed : one)) };
    item = closed;
  }
  const open = !step && kind !== "put into" && M.openSteps(item); // put: its open lines count in Y's line (#1192 value 3)
  if (open) return refused(409, open);
  const data = { kind, ...(step ? { step: step.id, stepType: step.type, serves: step.serves, stepText: step.text, ...(step.from !== undefined ? { stepFrom: step.from } : {}), ...(step.details ? { stepDetails: step.details } : {}), stepAddedAt: step.addedAt || step.at } : {}) };
  if (["moved", "duplicate"].includes(kind)) {
    if (fields.to === undefined) return refused(400, `${kind} needs --to <story>`);
    const target = S.find(list, fields.to);
    if (target.error) return target;
    if (target.item.id === item.id) return refused(400, "Resolve into another story");
    if (step && kind === "moved" && target.item.stage !== "inbox") {
      if (target.item.stage === "done") return refused(400, "Move a step to an open story");
      const checked = require("./steps").changeStep(target.item, { add: step.details || step.text, type: step.type, from: step.from, serves: fields.serves || 1 }, { by, now, lines: target.item.doneWhen?.length ? target.item.doneWhen : list.items.find((one) => one.id === target.item.parent)?.doneWhen || [] });
      if (checked.error) return checked;
      data.serves = checked.item.steps.at(-1).serves;
    }
    data.to = target.item.id;
    if (!step && !fields.wordsDuplicate && require("./steps").canFold(target.item, item)) {
      const folded = require("./steps").foldStep(target.item, item, { by, now, ...(fields.asStep ? { text: String(item.details || item.title).split("\n\nWhy: ")[0] } : {}) });
      if (folded.error) return folded;
      data.folded = fields.asStep ? "step" : true;
    }
  }
  if (kind === "done" && !step && emptyRootCause(item.details)) return refused(409, "Root cause is empty: write why it happened before closing (rule story-writing)");
  if (kind === "done") {
    if (fields.noPr) {
      if (!String(fields.reason || "").trim()) return refused(400, "--no-pr needs a reason");
      data.reason = fields.reason;
    } else {
      const merges = facts.filter((fact) => require("./facts").isWork(fact) && require("./sync").localIdOf(fact, clone) === item.id);
      const merge = merges.at(-1);
      const pr = fields.pr === undefined ? merge?.data?.pr : Number(fields.pr);
      if (!merge || merge.data?.pr !== pr || (item.link?.pr && item.link.pr !== pr)) return refused(409, "Done needs the story's merge fact, or --no-pr --reason");
      data.pr = pr;
    }
  }
  if (kind === "wont-do" || kind === "dropped") {
    if (!String(fields.reason || "").trim() || fields.reason.length > 200) return refused(400, `${kind} needs a reason, at most 200 characters`);
    data.reason = fields.reason;
  }
  if (kind === "parked" && step && fields.to !== undefined) {
    // a step parked on another story (#313): out of the 10 open steps, its `story` names where it waits
    const target = S.find(list, fields.to);
    if (target.error) return target;
    if (target.item.id === item.id) return refused(400, "Park a step on another story");
    data.to = target.item.id;
  } else if (kind === "parked") {
    if (!M.validDate(fields.until)) return refused(400, "Parked needs --until <YYYY-MM-DD date>, or --to <story> for a step");
    data.until = fields.until;
  }
  return M.event(list, item, "resolved", data, { by, now });
}

module.exports = { KINDS, resolve, emptyRootCause };
