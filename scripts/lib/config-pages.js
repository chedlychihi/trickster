// The shape of `ui.screenshotLane.pages` (docs/specs/picture-steps.md, #670): each entry a path string, or an object
// { path, name?, steps? }. Messages name the entry and the step: ui.screenshotLane.pages[2].steps[1]: unknown key "F13".
// The origin rule stays in the lane (screenshots.js pageUrls). Tests: test/picture-steps.test.js.
const { validateSteps } = require("./browser-steps");

const NAME_MAX = 100;
const KEYS = ["path", "name", "steps"];

/** Every problem of the `pages` list at key path `at`, "<key path>: <problem>"; [] when valid */
function errors(pages, at) {
  if (!Array.isArray(pages)) return [`${at}: must be a list`];
  const { labelProblem } = require("../story/pictures");
  const problems = [], names = new Set();
  const text = (value) => typeof value === "string" && value.trim() !== "";
  pages.forEach((entry, index) => {
    const where = `${at}[${index}]`;
    if (typeof entry === "string") { if (!text(entry)) problems.push(`${where}: must be a non-empty string`); return; }
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) { problems.push(`${where}: must be a string or an object`); return; }
    for (const key of Object.keys(entry)) if (!KEYS.includes(key)) problems.push(`${where}.${key}: unknown key`);
    if (entry.path === undefined) problems.push(`${where}.path: missing`);
    else if (!text(entry.path)) problems.push(`${where}.path: must be a non-empty string`);
    if (entry.name !== undefined && (labelProblem(entry.name) || [...entry.name].length > NAME_MAX)) {
      problems.push(`${where}.name: must be 1 to ${NAME_MAX} characters with no control, line-break, bidi or quote character`);
    }
    const name = entry.name ?? entry.path; // the name defaults to the path; string entries are not checked for repeats
    if (typeof name === "string" && labelProblem(name) === null) {
      if (names.has(name)) problems.push(`${where}.${entry.name === undefined ? "path" : "name"}: name ${JSON.stringify(name)} twice`);
      names.add(name);
    }
    if (entry.steps !== undefined) problems.push(...validateSteps(entry.steps, `${where}.steps`));
  });
  return problems;
}

module.exports = { errors };
