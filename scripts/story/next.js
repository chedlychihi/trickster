// `trickster next [<ref>] [--json]` (value 2): where a story is, what comes next, who does it, the exact command and what is
// the owner's, from the workflow map and what is recorded. A saved green answer also retries opening its shipped draft.
// Without a ref: one line for each story in flight. A moment's id (`session-end`) prints its steps (#1517). Tests: test/story/workflow-map.test.js.
const { openStore } = require("./store");
const { parseRef } = require("./clone");
const { oneLine } = require("./text");
const { slug } = require("./stages");
const { IN_FLIGHT_IDS } = require("./status-state");
const { linesFor, nextLine, momentLines } = require("./workflow-lines");
const { ENTRIES } = require("./workflow-map");

/** The story branch's head here (local, else origin's), or "" */
function headOf(store, item) {
  const branch = item.link?.branch;
  if (!branch) return "";
  const read = (ref) => require("node:child_process").spawnSync("git", ["rev-parse", "--verify", "--quiet", ref], { cwd: store.root, encoding: "utf8", windowsHide: true }).stdout.trim();
  return read(`refs/heads/${branch}`) || read(`refs/remotes/origin/${branch}`);
}

/** #756 value 7, #1265 value 2: a line per role whose latest APPROVED stands at an older sha than the story branch's head; the
 * card- and security-reviewer's by the rule the merge asks: "still counts" or "re-review (<why>)" */
function staleVerdicts(store, item, facts) {
  const head = headOf(store, item);
  if (!head) return [];
  const latest = new Map();
  const counted = require("./steps-ship").sinceBuilt(item, facts.filter((one) => String(one.story) === String(item.id)));
  for (const fact of counted) if (fact.kind === "verdict" && fact.data?.role) latest.set(fact.data.role, fact.data);
  const own = [String(item.id), require("./clone").refOf(item.id, store.clone())];
  return [...latest].flatMap(([role, data]) => {
    if (data.verdict !== "APPROVED" || !data.sha) return [];
    const kind = /^(card|security)-reviewer$/.exec(role)?.[1];
    const moved = String(data.sha).toLowerCase() !== head.toLowerCase();
    if (!moved && !(kind === "security" && require("../ship/accept").lookCalled(facts, own, store.root))) return [];
    const older = `${role} approved at ${String(data.sha).slice(0, 7)}, head ${head.slice(0, 7)}: re-review`;
    if (!kind) return [older];
    const ctx = { root: store.root, store, now: store.now() };
    const at = require("../ship/approval-subject").countsAt(ctx, store, item, kind, head.toLowerCase(), require("../hooks/review-reads").budget());
    return [at.from ? `${role} approved at ${at.from.slice(0, 7)}: still counts` : `${older} (${at.why})`];
  });
}

/** #1190 (gap-place value 3): a fix round is due (a reviewer's CHANGES is open; the spec-reviewer's is not one): the gaps the story can take */
function fixGaps(store, item, facts) {
  if (item.stage === "done") return [];
  const refs = [String(item.id), require("./clone").refOf(item.id, store.clone())];
  const open = require("../ship/approval-carry").openChanges(facts, refs, store.root, headOf(store, item), { config: require("../lib/own-gates").configFor(store.root, store.config) });
  return open.some((one) => String(one.data.role).split("/")[0] !== "spec-reviewer") ? require("./gap-place").takeLines(store, item) : [];
}

/** #1265 value 4: what the security-reviewer reads of the story's branch → { files, line } or null; not read on a risky route: the whole change */
function readsFor(store, item) {
  const head = item.stage === "done" ? "" : headOf(store, item);
  if (!head) return null;
  const found = require("../ship/approval-subject").readsOf(store.root, store.config, head);
  if (item.route?.path !== "risky" && !found?.risky) return null;
  const files = found?.files || [], shown = files.slice(0, 5).join(", ");
  const rest = files.length > 5 ? `, +${files.length - 5} (trickster next ${item.id} --json)` : "";
  return { files, line: `security-reviewer reads: ${files.length ? shown + rest : "the whole change"}` };
}

/** #1427: where an open part stands → { text: its line (build, tick) or null, state: the status word, never "waiting merge" } */
function partAt(store, item, facts, state) {
  const Steps = require("./steps-ship");
  const part = item.stage === "done" ? null : Steps.partOf(store, item, facts.filter((fact) => String(fact.story) === String(item.id)));
  const other = part?.state === "ship" ? { id: "approved", text: "approved, not shipped" } : { id: "review", text: "review" };
  return { text: Steps.partText(part, item.id, headOf(store, item)), state: part && state.id === "waiting-merge" ? other : state };
}

/** #1256: the open calls of this session, then each agent that stopped without a report; never breaks `next` */
function openLines(store) {
  try {
    const drafts = require("../ship/opens-green").readSaved(store).map((one) => one.line);
    const quiet = require("../lib/workflow-mode").profileOf(store.root, store.config).quietMinutes;
    const now = Number(process.env.TRICKSTER_HOOK_NOW) || store.now();
    return [...drafts, ...require("./steps-plan").callLines(store, process.env.CLAUDE_CODE_SESSION_ID || ""), ...require("./agent-pulse").goneLines(store.dir, now, quiet)];
  } catch (error) { return [`Next steps not read: ${String(error.message).split("\n")[0].slice(0, 160)}`]; }
}

/** #1296: one story asked for: its waiting draft is opened or named, and whether the merge is its next step */
function askedOf(store, item, json) {
  try {
    const drafts = json ? [] : require("../ship/opens-green").readSaved(store).filter((one) => one.pr === item.link?.pr).map((one) => one.line);
    return { drafts, approved: Boolean(item.link?.pr) && require("./steps-plan").stepsOf(store, { only: item.id }).steps.some((one) => one.row === "approved" && !one.story.part && !one.waits) };
  } catch (error) { return { drafts: [`Next steps not read: ${String(error.message).split("\n")[0].slice(0, 160)}`] }; }
}

const USAGE = `trickster next [<story> | #<story> | <clone>-<story> | ${ENTRIES.filter((one) => one.kind === "moment").map((one) => one.id).join(" | ")}] [--json]`;

function main(args, cwd = process.cwd(), { out = console.log, err = console.error } = {}) {
  const words = args.filter((word) => word !== "--json");
  const bad = words.find((word) => word.startsWith("-"));
  if (bad || words.length > 1) { err(bad ? `trickster next: unknown flag ${bad}` : `trickster next: one story at most (${USAGE})`); return 1; }
  let store;
  try { store = openStore(cwd); } catch (error) {
    if (error.name === "ConfigError" || /not in a git checkout|has not imported/.test(error.message)) { err(`trickster next: ${error.message}`); return 1; }
    throw error;
  }
  const moment = ENTRIES.find((one) => one.kind === "moment" && one.id === words[0]);
  if (moment) {
    const lines = momentLines(store.root, moment);
    if (!lines) { err("trickster next: no trickster.config.json in this checkout"); return 1; }
    out(args.includes("--json") ? JSON.stringify({ version: 1, moment: moment.id, lines }, null, 2) : lines.join("\n"));
    return 0;
  }
  const { model } = require("./cli-status").build(store, { modelOnly: true });
  const list = store.read();
  let items;
  if (words.length) {
    const parsed = parseRef(words[0].replace(/^#/, ""));
    if (!parsed) { err(`trickster next: a story is its number, not "${words[0]}" (${USAGE})`); return 1; }
    if (parsed.clone && parsed.clone !== store.clone()) { err(`trickster next: ${words[0]} is clone ${parsed.clone}'s story: ask in that clone`); return 1; }
    const found = list.items.find((item) => item.id === parsed.id);
    if (!found) { err(`trickster next: no story ${words[0]}`); return 1; }
    items = [found];
  } else items = list.items.filter((item) => item.stage !== "done" && IN_FLIGHT_IDS.includes(model.states[item.id]?.id));
  const facts = require("./tracks").localFacts(store);
  const used = new Set(facts.map((fact) => fact.kind));
  const clone = require("../lib/workflow-mode").settingsOf(store.root); // one git read for the whole call
  const profile = require("../lib/workflow-mode").profileName(store.root, store.config, clone);
  const Switches = require("../lib/switches");
  const switchOn = Switches.get(store.root, "autoMerge").value === "on", risky = require("../ship/auto-merge").riskyTimes({ root: store.root, config: store.config }); // #978, #1265: else the owner's yes is needed to merge
  const stories = items.map((item) => {
    const asked = words.length ? askedOf(store, item, args.includes("--json")) : { drafts: [] };
    let state = asked.approved ? { id: "waiting-merge", text: `approved, PR #${item.link.pr}` } : model.states[item.id] || { id: "unknown", text: "state unknown" };
    const part = partAt(store, item, facts, state);
    state = part.state;
    const own = (store.config.extensions || []).find((one) => one.kind === "stage" && `ext-${slug(one.name)}` === item.stage);
    const story = { id: item.id, title: oneLine(item.title, 60), state, route: item.route?.path, asks: Boolean(item.needs), pr: item.link?.pr, autoMerge: switchOn && (risky.night || risky.day || item.route?.path !== "risky") };
    const lines = part.text ? [`#${item.id} (${story.title}): ${part.text}`] : linesFor(story, { config: store.config, profile, used, stage: state.id === "stage" ? { name: oneLine(own?.name ?? item.stage, 40), line: own?.line && oneLine(own.line, 120) } : undefined });
    const stale = staleVerdicts(store, item, facts);
    const gaps = fixGaps(store, item, facts);
    lines.push(...asked.drafts, ...stale, ...gaps);
    const owes = words.length || args.includes("--json") ? require("../ship/review-refusal").owedLine(store.root, store, item, headOf(store, item)) : ""; // #1307: a git diff per story
    if (owes) lines.push(owes);
    const reads = words.length || args.includes("--json") ? readsFor(store, item) : null; // a git diff per story: not for the plain overview
    if (reads) lines.push(reads.line);
    lines.push(...require("../lib/own-gates").nextLines(store, item)); // #1198
    const short = require("../checks/short-path").nextText(store.root, store, item); // #973
    if (short) lines.push(short);
    return { id: item.id, state: state.id, line: part.text ? "" : nextLine(story), lines, ...(reads ? { reads: reads.files } : {}), head: [`#${item.id} (${story.title}) ${part.text || nextLine(story) || state.text}`, ...[...stale, ...gaps].map((line) => `  ${line}`)].join("\n") };
  });
  if (args.includes("--json")) out(JSON.stringify({ version: 1, stories: stories.map(({ head, ...rest }) => rest) }, null, 2));
  else if (words.length) out([require("./round-cap").openOf(items[0])?.text, ...stories[0].lines].filter(Boolean).join("\n")); // #1172: the whole round-cap question first
  else {
    const calls = openLines(store), red = calls.filter((line) => line.startsWith("main is red") && !line.includes("holds nothing")); // value 8: before new work
    const said = calls.join("\n"), head = (one) => one.head.split("\n").filter((line) => !line.startsWith("  open gap") || !said.includes(line.trim())).join("\n"); // a fix-round call names its gaps itself
    out([...red, stories.length ? stories.map(head).join("\n") : "Nothing in flight.", ...calls.filter((line) => !red.includes(line))].join("\n"));
  }
  return 0;
}

module.exports = { main, linesFor };
