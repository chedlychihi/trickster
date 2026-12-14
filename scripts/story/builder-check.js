/** The active work profile's builder check: { name, value }, read now */
function builderCheckOf(root, config) {
  const name = config.work ? require("../lib/workflow-mode").profileName(root, config) : "normal";
  return { name, value: config.work?.profiles?.[name]?.builderCheck || "related" };
}

/** #863: the card's "Before you finish" text and proof-list line for the work profile's builderCheck (read at card time) */
function builderCheckText(root, config) {
  const { name, value } = builderCheckOf(root, config);
  const where = require("../lib/workflow-mode").checksOf(root, config, { ci: config.prGate?.ci });
  const place = where.value === "github" ? "On GitHub through a draft PR: 3 to 8 minutes, at most 9; exit 3 means run the same command again. `--here` runs on the PC once; `--all` uses GitHub's lane plan."
    : "On the PC: the time depends on the selected lanes.";
  const windows = "On Windows the affected test files stay the only run on Windows before the merge when GitHub runs the larger check.";
  const audit = "`trickster doctor --audit`; no file past 800 lines.";
  if (value === "related") return [
    `only the affected test files on the PC first, never the full suite; no larger check anywhere (profile ${name}); then ${audit}`,
    "   Never run `trickster check` while building.",
    `   Proof list: \`[x] touched lanes: not required by profile ${name}\`.`,
  ].join("\n");
  const cmd = value === "all" ? "trickster check --all --no-post --story <id>" : "trickster check --no-post --story <id>";
  return [
    `the affected test files on the PC first (the fast loop); after your last commit, as your last step, run \`${cmd}\` once (profile ${name}: ${value === "all" ? "every lane" : "every lane your changed files select, each in full"}), then ${audit}`,
    `   ${place}${where.note ? ` ${where.note}.` : ""} ${windows}`,
    "   It is the only `trickster check` a builder runs: never `npm test`, never the bare form.",
    "   A commit after it, a fix round too, needs it again: \"built\" counts only with this check green at that commit on a clean tree (#904).",
    "   Fix a red lane yourself (reproduce, one hypothesis, one change, one rerun; stop after 3 failed fixes and report each result); never DONE red: after 3 failed fixes report DONE_WITH_CONCERNS or BLOCKED.",
    "   A lane the run passes as \"already red on main (base <sha9>)\" is not your fault: copy that line into the report and list its failing test names; \"replay on main inconclusive\" stays red and is yours.",
    "   A lane that cannot finish in your 40 minutes: report \"touched lanes: <lane> not finished\", DONE_WITH_CONCERNS.",
    "   Proof list: `[x] touched lanes: unit 212/212, journeys 40/40` plus `OS: <os>; lanes not run on linux` (a lane this OS cannot run; CI decides it).",
  ].join("\n");
}

module.exports = { builderCheckOf, builderCheckText };
