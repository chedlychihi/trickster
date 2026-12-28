// The modes, work profiles, merge routes and proofs of the workflow map (value 1): plain data.
// Ids: the lower-case names of MODES (config.js), the work profiles (config-work), the routes (config-ci plus the train), ship/proof MODES.
const MODES = [
  { id: "light", kind: "mode", name: "Light", line: "One topic, built by the main conversation itself.", skill: "orchestrate" },
  { id: "normal", kind: "mode", name: "Normal", line: "The default: 2 builder agents at a time.", skill: "orchestrate" },
  { id: "turbo", kind: "mode", name: "Turbo", line: "3 builder agents at a time.", skill: "orchestrate" },
  { id: "away", kind: "mode", name: "Away", line: "A plan for a length agreed before the owner leaves; merges follow work.awayMerge.", skill: "orchestrate" },
];
const PROFILES = [
  { id: "light", kind: "profile", name: "light", line: "no builder agent (the main conversation builds), 2 stories in flight; before a push, only the new and changed tests." },
  { id: "normal", kind: "profile", name: "normal", line: "2 builders, 6 stories in flight; before a push, only the new and changed tests." },
  { id: "turbo", kind: "profile", name: "turbo", line: "3 builders, 8 stories in flight." },
  { id: "night", kind: "profile", name: "night", line: "2 builders, 8 stories, no refinement questions. A night run is no profile: its phrase keeps your own; cap sets modes.usageCap for day and night." },
];
const ROUTES = [
  { id: "local", kind: "route", name: "local gate", line: "The lanes run on this machine and decide the merge." },
  { id: "github", kind: "route", name: "GitHub CI", line: "The PR waits for the required check of GitHub CI." },
  { id: "train", kind: "route", name: "merge train", line: "Every ready, approved PR merges in order after one gate run (work.awayMerge and merge.trainMax)." },
];
const PROOFS = [
  { id: "local", kind: "proof", name: "local", line: "The proof of a merge is a run on this machine." },
  { id: "train", kind: "proof", name: "train", line: "The proof is the train's one gate run." },
  { id: "ci", kind: "proof", name: "ci", line: "The proof is the run of GitHub CI." },
];
module.exports = { KINDS: [...MODES, ...PROFILES, ...ROUTES, ...PROOFS] };
