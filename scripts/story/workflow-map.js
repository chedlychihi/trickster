// The workflow map (story #874): one data file the commands and texts read. Plain data, no logic: the steps (one per state
// word of status-state.js), the moments without a story, the modes, work profiles, merge routes and proofs, and the skills and agents that are no step (`part: false`).
// `trickster next` (next.js), status, the story panel and rule `workflow` (workflow-map-print.js) read it; test/unit/workflow-map.test.js keeps it true.
const { STEPS, MOMENTS } = require("./workflow-map-steps");
const { KINDS } = require("./workflow-map-kinds");
const { OTHERS } = require("./workflow-map-others");

const ENTRIES = [...STEPS, ...MOMENTS, ...KINDS, ...OTHERS];
module.exports = { ENTRIES };
