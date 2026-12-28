/** The active work profile's builder check: { name, value }, read now */
function builderCheckOf(root, config) {
  const name = config.work ? require("../lib/workflow-mode").profileName(root, config) : "normal";
  const set = config.work?.profiles?.[name]?.builderCheck || "related";
  if (["new", "none"].includes(set)) {
    let ci;
    try { ci = require("../lib/config-base").loadBaseConfig(root).prGate.ci; } catch { ci = null; } // unread base keeps the local check
    if (ci !== "github") return { name, set, value: "touched", note: `builderCheck ${set} acts as touched: the base's prGate.ci is not github (or could not be read)` };
  }
  return { name, value: set, set };
}

/** #1260: where the end check runs ("github" | "pc" | "none") and why, as one line for settings, work, the card and the check */
function placeOf(root, config, { here = false, all = false } = {}) {
  const check = builderCheckOf(root, config);
  const where = require("../lib/workflow-mode").checksOf(root, config);
  const say = (value, why) => ({ value, check, where,
    line: `end check: ${{ github: "on GitHub", pc: "on this PC", none: "no tests" }[value]}${why ? ` (${why})` : ""}` });
  if (check.value === "none" && !all) return say("none", "builderCheck none");
  if (here) return say("pc", "--here");
  if (where.value === "github") return check.value === "related" ? say("pc", "builderCheck related") : say("github");
  if (where.ci !== "github") return say("pc", "prGate.ci is not github");
  if (where.from === "default") return say("pc", "not chosen: /trickster:settings asks");
  return say("pc", where.from === "clone" ? "set to pc by this clone" : `set to pc by profile ${where.name}`);
}
/** #863: the card's "Before you finish" text and proof-list line for the work profile's builderCheck (read at card time) */
function builderCheckText(root, config) {
  return `${checkText(root, config)}\n${placeOf(root, config).line}`;
}

function checkText(root, config) {
  const { name, value, note } = builderCheckOf(root, config);
  const where = require("../lib/workflow-mode").checksOf(root, config);
  const place = where.value === "github" ? "On GitHub through a draft PR: 3 to 8 minutes, at most 9; exit 3 means run the same command again. `--here` runs on the PC once; `--all` uses GitHub's lane plan."
    : "On the PC: the time depends on the selected lanes.";
  const windows = "On Windows the affected test files stay the only run on Windows before the merge when GitHub runs the larger check.";
  const audit = "`trickster doctor --audit`; no file past 800 lines.";
  if (value === "none") return [
    `no test run (profile ${name}: none); built needs only the commit at the branch head; then ${audit}`,
    `   Proof list: \`[x] touched lanes: not required by profile ${name}\`.`,
  ].join("\n");
  if (value === "new") return [
    `after your last commit run \`trickster check --no-post --story <id>\`: ${where.value === "github" ? "GitHub runs the draft's lanes" : "only the test files your branch added or changed, through an approved lane runner"} (profile ${name}: new); then ${audit}`,
    where.value === "github" ? "   No test runs on this PC: it lints and audits here, then pushes, opens a draft PR and waits for GitHub (exit 3: run it again, or `--here` once)."
      : "   This runs on the PC; CI runs the lanes. An unapproved runner is not run, never green.",
    '   A later commit needs the check again: "built" needs it green at the branch head on a clean tree.',
    "   Proof list: `[x] new tests: GREEN <sha9>`.",
  ].join("\n");
  if (value === "related") return [
    `only the affected test files on the PC first, never the full suite; no larger check anywhere (profile ${name}); then ${audit}`,
    "   after your last commit run `trickster check --no-post --story <id>` once: early tests and the area check only, no lane, on GitHub and PC routes; `--here` runs the larger check on this PC once, `--all` runs the larger check.",
    `   Proof list: \`[x] touched lanes: not required by profile ${name}\`.`,
  ].join("\n");
  const cmd = value === "all" ? "trickster check --all --no-post --story <id>" : "trickster check --no-post --story <id>";
  return [
    `the affected test files on the PC first (the fast loop); after your last commit, as your last step, run \`${cmd}\` once (profile ${name}: ${value === "all" ? "every lane" : "every lane your changed files select, each in full"}), then ${audit}`,
    `   ${place}${where.note ? ` ${where.note}.` : ""}${note ? ` ${note}.` : ""} ${windows}`,
    "   It is the only `trickster check` a builder runs: never `npm test`, never the bare form.",
    "   A commit after it, a fix round too, needs it again: \"built\" counts only with this check green at that commit on a clean tree (#904).",
    "   Fix a red lane yourself (reproduce, one hypothesis, one change, one rerun; stop after 3 failed fixes and report each result); never DONE red: after 3 failed fixes report DONE_WITH_CONCERNS or BLOCKED.",
    "   A lane the run passes as \"already red on main (base <sha9>)\" is not your fault: copy that line into the report and list its failing test names; \"replay on main inconclusive\" stays red and is yours.",
    "   A lane that cannot finish in your 40 minutes: report \"touched lanes: <lane> not finished\", DONE_WITH_CONCERNS.",
    "   Proof list: `[x] touched lanes: unit 212/212, journeys 40/40` plus `OS: <os>; lanes not run on linux` (a lane this OS cannot run; CI decides it).",
  ].join("\n");
}

module.exports = { builderCheckOf, builderCheckText, placeOf };
