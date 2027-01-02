// The modes, work profiles, merge routes and proofs of the workflow map (value 1): plain data.
// Ids: the lower-case names of MODES (config.js), the work profiles (config-work), the routes (config-ci).
const MODES = [
  { id: "normal", kind: "mode", name: "Normal", line: "The default: 2 builder agents at a time.", skill: "orchestrate" },
  { id: "away", kind: "mode", name: "Away", line: "The one way to work while you are gone: your own words start and end it; merges need the autoMerge switch.", skill: "orchestrate" },
];
const PROFILES = [
  { id: "normal", kind: "profile", name: "normal", line: "2 builders, 6 stories in flight; before a push, only the new and changed tests." },
];
const ROUTES = [
  { id: "local", kind: "route", name: "local gate", line: "The lanes run on this machine and decide the merge." },
  { id: "github", kind: "route", name: "GitHub CI", line: "The PR waits for the required check of GitHub CI." },
];
module.exports = { KINDS: [...MODES, ...PROFILES, ...ROUTES] };
