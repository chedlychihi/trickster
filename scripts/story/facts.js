// The facts log (spec "Created / changed": the state folder's facts; `doctor --restore` rebuilds the stories from it):
// every actor records what happened as one line { ts, story, kind, by, data } appended to <state>/facts.jsonl, never
// rewritten. `story` is the story's ref with the clone's letter (a-7: spec Flow 5, facts always carry the prefix).
// sync.js turns the lines into each story's stage, agent and PR. Tests: test/story/phase3-stories.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readState } = require("../lib/state-read");

// The kinds of a story's fact, in the daily loop's order (spec Flow 4); hook-failed, learned (story learn's counts,
// docs/specs/watch-and-learn.md) and learn-tried (#1190: a run of story learn) have no story
const KINDS = ["added", "agent-started", "agent-resumed", "agent-stopped", "tests-written", "built", "fixes", "approved", "queued", "red", "pr", "shipped", "look-asked", "look-ok", "merged", "closed", "hold", "unhold", "forced", "removed", "merged-into"];
KINDS.push("codex-started", "codex-done", "codex-red");
KINDS.push("cloud-done"); // old logs only: cloud builds are gone (#1438)
KINDS.push("reverted"); // #1192: a later merged PR reverted the story's merge (the watcher)
KINDS.push("resolved", "triaged", "main-added", "main-renamed", "main-merged", "main-retired");
KINDS.push("capped"); // a start held by an in-flight cap (data.cap names it: inFlightPerMain | inFlight); the story stays in To do
KINDS.push("verdict"); // a reviewer's verdict line as the agent-stop hook read it, on the full head sha (#392); never typed by hand
KINDS.push("first-use"); // old logs only: the first-use wait is gone (#1438)
KINDS.push("workflow-migrated"); // format 8: the migration's changes, with before-part backups retaining every old field
KINDS.push("story-branch"); // written before #1483, when a big story had its own branch: old facts stay read
KINDS.push("profile-set"); // a clone or story's effective check profile changed (trickster profile)
KINDS.push("switch-set"); // a per-clone switch changed (trickster switch, #749)
KINDS.push("look-back"); // #1187: the user was asked about a page in use (look-back.js)
KINDS.push("look-standing"); // #1328: a screen story merged on the owner's switch autoLook, never a look-ok
KINDS.push("pictures-sent"); // #1493: the pictures of a story merged with the look step off went out
KINDS.push("design-skipped");// #1181: the user's own "Skip design check #<id>" (hooks/look-ok-chat.js), never typed by hand
KINDS.push("critiqued", "spec-agreed"); // #857: the critic read a spec (the stop hook); the owner agreed it (trickster story spec-ready, never typed by hand)
const STORYLESS = ["hook-failed", "learned", "profile-set", "switch-set", "short-titles-set", "learn-tried", "offered"]; // offered: #1328, a switch's tip was shown (lib/offers.js)
KINDS.push("low", "low-answer"); // #1151: a reviewer's find in another file and the main conversation's one answer to it
// The data a kind cannot do without (the tests-first commit with its failing count: spec round 6); missing: refused
const REQUIRED = { added: ["title"], "tests-written": ["branch", "commit", "failing"], pr: ["pr"], closed: ["pr"], forced: ["fields", "reason"], "merged-into": ["into"], "cloud-done": ["branch", "sha"] };
REQUIRED.reverted = ["pr", "by"];
REQUIRED["story-branch"] = ["branch", "sha"];
REQUIRED["profile-set"] = ["by", "from", "to"];
REQUIRED["switch-set"] = ["by", "name", "from", "to"];
REQUIRED.critiqued = ["branch", "commit", "spec"];
REQUIRED["spec-agreed"] = ["branch", "commit", "spec", "values"];
REQUIRED["look-standing"] = ["pr", "sha"];
REQUIRED.offered = ["switch"];
Object.assign(REQUIRED, { verdict: ["role", "verdict", "sha"], "first-use": ["value"], resolved: ["kind"], triaged: ["exit"], "main-added": ["title"], "main-renamed": ["title"], "main-merged": ["into"], "main-retired": [] });
Object.assign(REQUIRED, { low: ["file", "text", "sha"], "low-answer": ["id", "answer"] });
const { STAGE_IDS, lookup } = require("./stages");
const MAX_LINE = 4000;
const MAX_TEXT = 300;

const factsFileOf = (stateDir) => path.join(stateDir, "facts.jsonl");

/** A fact's line under 4 KB (one append stays one write); long texts in data clipped */
function lineOf(fact) {
  const line = JSON.stringify(fact);
  if (Buffer.byteLength(line) < MAX_LINE) return line;
  // shortcut: a story's details over 300 characters come back clipped from `doctor --restore`; keep them in a side file if that bites
  const data = Object.fromEntries(Object.entries(fact.data || {}).map(([key, value]) => [key, typeof value === "string" ? value.slice(0, MAX_TEXT) : value]));
  const clipped = JSON.stringify({ ...fact, data });
  return Buffer.byteLength(clipped) < MAX_LINE ? clipped : JSON.stringify({ ...fact, data: { clipped: true } });
}

// A project's own fact kinds: the config's `fact` extensions { name, requires } (requires: like REQUIRED)
const extensionFacts = (config) => (config?.extensions || []).filter((one) => one.kind === "fact");

/** #1192: a merge that is work (Done, count, tick): every merged fact but one of only specs; no files known counts */
const isWork = (fact) => fact?.kind === "merged" && fact.data?.files !== "specs";

/** Which changed files are work (#1192): not a change note, not a spec, not a version file; kind docs: all but the story's
 * own spec (`own`: its facts) */
function workFile(kind, own = []) {
  const specs = new Set(own.map((one) => one.data?.spec).filter(Boolean));
  const { VERSION_FILES } = require("../lib/source");
  return (file) => !file.startsWith("docs/changes/") && (kind === "docs" ? !specs.has(file) : !file.startsWith("docs/specs/") && !VERSION_FILES.includes(file));
}

const COMMIT = /^[0-9a-f]{7,64}$/i;

/** Of these commits the ones git can read here, asked in one start; when some are missing, once more after one fetch */
function commitsHere(root, shas) {
  const asked = [...new Set(shas)].filter((sha) => COMMIT.test(String(sha || "")));
  const run = (args, input) => require("node:child_process").execFileSync("git", args, { cwd: root, input, encoding: "utf8", windowsHide: true, timeout: 20000, maxBuffer: 1 << 26, stdio: ["pipe", "pipe", "ignore"] });
  const read = () => {
    const lines = run(["cat-file", "--batch-check=%(objecttype)"], asked.map((sha) => `${sha}\n`).join("")).split(/\r?\n/);
    return new Set(asked.filter((_, at) => lines[at] === "commit"));
  };
  if (!asked.length) return new Set();
  let here = new Set();
  try {
    here = read();
    if (here.size < asked.length) { run(["fetch", "-q", "origin"]); here = read(); }
  } catch { return here; } // no git or no network: the rest stays unknown and counts as work
  return here;
}

/** A merged fact with `files` ("work" | "specs") as git shows the merge (`data.from`, else its first parent, to `data.sha`);
 * git cannot read it: no `files`. Writers pass none. `kind` docs: all but its own spec counts; `own`: this story's facts;
 * `here`: the commits commitsHere found, for a caller with many facts */
function withFiles(root, fact, { kind, own = [], here } = {}) {
  if (fact.kind !== "merged") return fact;
  const { files: _, ...data } = fact.data || {};
  if (!COMMIT.test(String(data.sha || "")) || (here && !here.has(data.sha))) return { ...fact, data };
  const git = (...args) => require("node:child_process").execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] });
  const diff = () => git("diff", "--name-only", "--no-renames", COMMIT.test(String(data.from || "")) ? data.from : `${data.sha}^1`, data.sha).split(/\r?\n/).filter(Boolean);
  let names;
  try { names = diff(); } catch {
    // a merge made on GitHub is not in this clone yet: fetch once, else the files stay unknown and the merge counts as work
    try { git("fetch", "-q", "origin"); names = diff(); } catch { return { ...fact, data }; }
  }
  return { ...fact, data: { ...data, files: names.some(workFile(kind, own)) ? "work" : "specs" } };
}

/** #1192, read only: `specsPr` the linked PR merged with only specs (it counts for nothing); `back` why the story is Building again */
function marksOf(item, facts, view) {
  const pr = item.link?.pr;
  if (!pr || item.resolution) return {};
  const merges = facts.filter((fact) => fact.kind === "merged" && fact.data?.pr === pr);
  if (merges.length && !merges.some(isWork)) return { specsPr: pr };
  const reverted = item.reopenedPr === pr && facts.findLast((fact) => fact.kind === "reverted" && fact.data?.pr === pr);
  if (reverted) return { back: `reverted by PR #${reverted.data.by}` };
  const state = view.prs?.[pr]?.state;
  return !merges.length && state !== "OPEN" && state !== "MERGED" && (state === "CLOSED" || facts.some((fact) => fact.kind === "closed" && fact.data?.pr === pr)) ? { back: "PR closed" } : {};
}

/** The problem of a fact before it is written (its kind, its story, its data), or null; extra: the project's own kinds */
function problemOf(fact, extra = []) {
  // a core kind first: an extension named like one (an unvalidated config) is ignored
  const core = [...KINDS, ...STORYLESS].includes(fact?.kind);
  const own = core ? null : extra.find((one) => one.name === fact?.kind);
  if (!core && !own) return `unknown fact kind "${fact?.kind}" (one of: ${[...KINDS, ...extra.map((one) => one.name)].join(", ")})`;
  const required = own ? own.requires || [] : lookup(REQUIRED, fact.kind) || [];
  const lacking = required.filter((key) => [undefined, null, ""].includes(fact.data?.[key]));
  if (lacking.length) return `a ${fact.kind} fact needs data ${required.join(", ")} (missing: ${lacking.join(", ")})`;
  if (fact.kind === "merged" && [undefined, null, ""].includes(fact.data?.pr) && !fact.data?.sha) return "a merged fact needs data pr (without GitHub: sha)";
  if (fact.kind === "resolved" && !require("./resolve").KINDS.includes(fact.data.kind)) return "A resolved fact needs kind done, answered, put into, dropped, moved, duplicate, wont-do or parked";
  if (fact.kind === "first-use" && !["waiting", "done"].includes(fact.data.value)) return "A first-use fact is waiting or done";
  if (fact.kind === "triaged" && !["accept", "duplicate", "decline", "snooze"].includes(fact.data.exit)) return "A triaged fact needs exit accept, duplicate, decline or snooze";
  return fact.kind === "forced" ? forcedProblem(fact.data.fields) : null;
}

// The tool that writes each core kind (#313 part 3): a fact typed by hand names it; the rest say "a tool or hook"
const WRITERS = { "look-back": "the session start (look-back.js)", "look-standing": "trickster merge", "pictures-sent": "trickster story look-shown","design-skipped": "the user's own message \"Skip design check #<id>\"", merged: "trickster merge (or the merge watcher)", shipped: "trickster ship", approved: "the agent-stop hook, a green check or the merge (the reviewer's report ends with `verdict: APPROVED sha=<sha>`; #715)",
  "tests-written": "the agent-stop hook (the test-writer's report ends with `fact: tests-written branch=<b> commit=<sha> failing=<n>`)",
  verdict: "trickster verdict (a reviewer agent) or trickster codex review (the script's own answer)",
  low: "trickster verdict or trickster codex review (--low, --risk)", "low-answer": "trickster story low <id>.<n> (the main conversation)",
  built: "the agent-stop hook or trickster codex collect (the builder's report ends with `fact: built branch=<b> commit=<sha>`)", hold: "the hook or tool that holds the story",
  critiqued: "the agent-stop hook (the spec-reviewer's report ends with `fact: critiqued branch=<b> commit=<sha> spec=<path> findings=<n>`)", "spec-agreed": "trickster story spec-ready <id> --agreed (the main conversation, after the user's yes)" };
const isCore = (kind) => [...KINDS, ...STORYLESS].includes(kind);

// Allowed by hand besides an extension's kinds (owner 29-11): the owner's own Look OK, refused for a subagent (cli.js, hooks/fact-guard.js)
const OWNERS = ["look-ok"];

/** The refusal of a core kind typed by hand (an extension's own kind is allowed by hand: owner 29-11), or null */
const handProblem = (kind, id = "<id>") => (isCore(kind) && !OWNERS.includes(kind)
  ? `a ${kind} fact comes from ${WRITERS[kind] || "its tool or hook"}, never from the hand${kind === "design-skipped" ? "" : `; to repair a record, the main conversation runs: trickster story fact ${id} ${kind} --force "<reason>"`}` : null);

/** How a fact got written (spec Flow 6): the hook, a tool, or forced by the main conversation; the fact's own `via` wins */
const stamp = (fact) => ({ ...fact, via: fact.via || (fact.by === "hook" ? "hook" : "tool") });

/** Small-route builders write tests first; risky stories keep the test-writer. */
function authorProblem(fact, stateDir, id) {
  if (fact.kind === "approved" && fact.data?.carried && fact.by !== "merge") return `#${id}: a carried approval is written by the merge gate only (#611)`;
  if (fact.kind !== "tests-written" || fact.by !== "builder") return null;
  const item = readState(path.join(stateDir, "stories.json"), null)?.items?.find((one) => one?.id === Number(id));
  return item && (item.route?.path || "normal") !== "risky" ? null : `#${id} is on the risky route: the test-writer records tests-written`;
}

/** The latest verdict `role` gave the story (`refs`: its exact refs, as merge.js hasFact) on commit `sha` (the full sha, never a prefix) from the hook's verdict facts, else null (#392); old lensed facts never approve */
const verdictAt = (facts, refs, role, sha) => (/^[0-9a-f]{40,64}$/i.test(String(sha)) && !String(role).includes("/") && facts.findLast((one) => one.kind === "verdict" && refs.includes(String(one.story))
  && one.data?.role === role && String(one.data.sha).toLowerCase() === String(sha).toLowerCase())?.data.verdict) || null;

/** The latest verdict per role at the merge's head or carried to it, so a superseded one is never named */
function latestVerdicts(store, story, sha, carry) {
  const refs = [String(story.id), require("./clone").refOf(story.id, store.clone())];
  const list = readFacts(store.factsFile).facts.filter((one) => one.kind === "verdict" && refs.includes(String(one.story)));
  const latest = new Map(list.filter((one) => String(one.data?.sha).toLowerCase() === String(sha).toLowerCase()).map((one) => [one.data.role, one]));
  for (const [role, from] of Object.entries(carry?.roles || {})) {
    const name = `${role}-reviewer`, fact = list.findLast((one) => one.data?.role === name && String(one.data.sha).toLowerCase() === String(from).toLowerCase());
    if (fact && !latest.has(name)) latest.set(name, fact);
  }
  return [...latest.values()];
}

/** Provenance of the verdicts Codex gave */
function codexVerdicts(store, story, sha, carry) {
  const roles = latestVerdicts(store, story, sha, carry).filter((one) => one.by === "codex").map((one) => `${one.data.role} ${one.data.verdict}${String(one.data.sha).toLowerCase() === String(sha).toLowerCase() ? "" : " (carried)"}`);
  return roles.length ? `Codex verdicts: ${roles.join(", ")}` : "";
}

/** #1345: one line per verdict recorded with --force, so the merge says which were written by hand */
const handVerdicts = (store, story, sha, carry) => latestVerdicts(store, story, sha, carry).filter((one) => one.via === "forced").map((one) => `Verdict recorded by hand: ${one.data.role} ${one.data.verdict} at ${String(one.data.sha).slice(0, 7)}: ${String(one.data.reason ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").slice(0, 200)}`);

/** A forced fact sets only a stage (one of the stages), an agent (a role, or none) or a PR (its number, or none) */
function forcedProblem(fields) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return "a forced fact's fields are an object";
  const other = Object.keys(fields).filter((key) => !["stage", "agent", "pr", "branch", "movedFrom"].includes(key));
  if (other.length) return `a forced fact sets only stage, agent or pr (a branch only with its move; not ${other.join(", ")})`;
  if ("stage" in fields && !STAGE_IDS.includes(fields.stage)) return `A stage is one of: ${STAGE_IDS.join(", ")}`;
  if ("pr" in fields && !["none", null].includes(fields.pr) && !(Number.isInteger(Number(String(fields.pr).replace("#", ""))) && Number(String(fields.pr).replace("#", "")) > 0)) return "A PR is its number (or none)";
  if ("agent" in fields && fields.agent !== null && (typeof fields.agent !== "string" || !/^[\w-]{1,40}$/.test(fields.agent))) return "An agent is its role (builder, test-writer, …) or none";
  return null;
}

/** Appends one fact line (the time stamped here); a torn last line (a crash mid-write) is closed first, never joined */
function appendFact(file, fact, now = Date.now()) {
  const line = lineOf({ ts: new Date(now).toISOString(), story: fact.story ?? null, kind: fact.kind, by: String(fact.by || "claude"), ...(fact.via ? { via: fact.via } : {}), ...(fact.agent !== undefined ? { agent: fact.agent } : {}), data: fact.data || {} });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let torn = false;
  try {
    const size = fs.statSync(file).size;
    if (size) {
      const last = Buffer.alloc(1);
      const handle = fs.openSync(file, "r");
      try { fs.readSync(handle, last, 0, 1, size - 1); } finally { fs.closeSync(handle); }
      torn = last[0] !== 0x0a;
    }
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  fs.appendFileSync(file, `${torn ? "\n" : ""}${line}\n`);
}

/** The facts in append order; a broken or half-written line skipped with a warning → { facts, warnings } */
function readFacts(file) {
  const facts = [];
  const warnings = [];
  readState(file, "", { parse: (text) => text }).split("\n").forEach((line, at) => {
    if (!line.trim()) return;
    try {
      const fact = JSON.parse(line);
      if (!fact || typeof fact.kind !== "string") throw new Error("no kind");
      facts.push(fact);
    } catch (error) { warnings.push(`${path.basename(file)} line ${at + 1} skipped: ${error.message}`); }
  });
  return { facts, warnings };
}

module.exports = { isWork, workFile, commitsHere, withFiles, marksOf, isCore, handProblem, OWNERS, stamp, KINDS, STORYLESS, REQUIRED, extensionFacts, factsFileOf, lineOf, problemOf, authorProblem, verdictAt, codexVerdicts, handVerdicts, appendFact, readFacts };
