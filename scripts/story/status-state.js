// The state of one story as `story status` prints it (values 5-6): a closed list of 19 words,
// the first row that holds wins, then at most one suffix. Pure: the story (with its computed `stage`), its latest fact, the view,
// the check files and the spec reads come in. Tests: test/story/status-view.test.js.
const { oneLine } = require("./text");
const { needsSpec } = require("./needs-you");
const { isRunning } = require("../lib/check-runs");

const HOUR = 3600000;
const STATE_MAX = 40;
const IN_FLIGHT_IDS = ["unknown", "look", "waiting-merge", "shipped", "check-running", "check-red", "approved", "review", "building", "tests-written", "in-progress"];
const DONE_IDS = ["merged", "ended"];

/** The suffix: `, needs you`, else `, waits for #n`, else `, silent <n> h` (an agent on it, no news for 2 hours), else `, <role> working` */
function suffixOf(item, now) {
  if (item.needs) return ", needs you";
  const open = (item.after || []).find((entry) => !entry.doneAt);
  if (open) return `, waits for ${open.id !== undefined ? `#${open.id}` : `PR #${open.pr}`}`;
  if (!item.agent) return "";
  const at = (value) => (value ? Date.parse(value) : NaN);
  const news = Math.max(...[item.agentAt, ...(item.steps || []).map((one) => one.at), ...(item.log || []).map((one) => one.at)].map(at).filter(Number.isFinite), -Infinity);
  if (news === -Infinity) return "";
  return now - news > 2 * HOUR ? `, silent ${Math.floor((now - news) / HOUR)} h` : `, ${oneLine(String(item.agent).replace(/^[\w.-]+:/, ""), 20)} working`;
}

/** The word of the first row that holds: { id, text } (ctx: { latest: fact | undefined, view, checks, specs, extra, labelOf, now }) */
function wordOf(item, ctx) {
  const { latest, view = {}, checks = [], specs, extra, labelOf, now } = ctx;
  const stage = item.stage, kind = latest?.kind, pr = item.link?.pr;
  const verdictChanges = kind === "verdict" && String(latest.data?.verdict).toUpperCase().startsWith("CHANGES");
  if (stage === "done") {
    const how = item.resolution?.kind || (item.closedBy?.by !== "merge" ? item.closedBy?.by : null);
    return how && how !== "done" && !item.resolution?.merged ? { id: "ended", text: `ended: ${how}` } : { id: "merged", text: "merged" };
  }
  if (item.hold || stage === "hold") return { id: "parked", text: `parked: ${oneLine(item.hold?.reason || "on hold", 30)}` };
  if (item.inbox || stage === "inbox") return { id: "filed", text: "filed" };
  if (view.unreadable && (item.link?.branch || pr)) return { id: "unknown", text: "state unknown" };
  if (item.back) return { id: "building", text: `building, ${item.back}` };
  const draft = require("./draft-prs").forStory(item, view);
  if (draft) return { id: "building", text: `building, draft PR #${draft.number}` };
  if (stage === "look") return { id: "look", text: "your look" };
  if (stage === "merge") return kind === "approved" ? { id: "waiting-merge", text: `waiting merge, PR #${pr}` } : { id: "shipped", text: `shipped, PR #${pr} open` };
  if (String(stage).startsWith("ext-")) return { id: "stage", text: `at ${labelOf(stage)}` }; // an extension stage keeps its own label
  if (checks.some((run) => (String(run.story) === String(item.id) || (item.link?.branch && run.branch === item.link.branch)) && isRunning(run, now))) return { id: "check-running", text: "check running" };
  if (["red", "codex-red"].includes(kind)) return { id: "check-red", text: "check red" };
  if (kind === "approved") return { id: "approved", text: "approved, not shipped" };
  if (kind === "built" || (kind === "verdict" && !verdictChanges)) return { id: "review", text: "review" };
  if (stage === "building" || kind === "fixes" || verdictChanges) return { id: "building", text: kind === "fixes" || verdictChanges ? "fix round" : "building" };
  if (stage === "tests" || kind === "tests-written") return { id: "tests-written", text: "tests written" };
  if (["doing", "checks"].includes(stage)) return { id: "in-progress", text: "in progress" };
  if (["todo", "spec"].includes(stage)) {
    const found = specs?.get(item.id);
    if (found && (!found.specs || found.specs.length)) return { id: "specced", text: "specced, not started" };
    if (specs?.note) return { id: "not-started", text: "not started" }; // a read was cut (budget, git): an entry with no spec is unread, not "no spec"
    return needsSpec(item, extra) ? { id: "no-spec", text: "no spec" } : { id: "not-started", text: "not started" };
  }
  return { id: "stage", text: `at ${labelOf(stage)}` };
}

/** { id, text }: the word and its suffix, cleaned, 40 characters at most */
function stateOf(item, ctx) {
  const word = wordOf(item, ctx);
  const suffix = word.id === "merged" || word.id === "ended" ? "" : suffixOf(item, ctx.now);
  return { id: word.id, text: `${oneLine(word.text, STATE_MAX - suffix.length)}${suffix}` };
}

module.exports = { stateOf, IN_FLIGHT_IDS, DONE_IDS };
