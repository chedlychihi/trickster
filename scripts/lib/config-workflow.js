// Optional workflow settings shared by the config validator and lane runner (#438).
const str = { type: "string" };
const list = (items) => ({ type: "array", items });
const object = (keys) => ({ type: "object", keys, required: [] });
const validGlob = (value) => typeof value === "string" && value.length > 0 && !/^[\\/]|^[A-Za-z]:|[\\\x00-\x1f\x7f\[\]{}!]/.test(value)
  && !value.split("/").some((part) => ["..", ".", ""].includes(part));
const testGlob = { type: "union", items: [str, list(str)], test: (value) => [].concat(value).length > 0 && [].concat(value).every(validGlob),
  says: "testGlob must be relative globs inside the repository (** * ? only)" };
// #909: how many CI jobs a testGlob lane splits into
const parts = { type: "custom", check: (value, at) => (Number.isInteger(value) && value >= 1 && value <= 8 ? [] : [`${at}: must be an integer from 1 to 8 (${JSON.stringify(value)})`]) };
const partsErrors = (lanes, at) => (lanes || []).flatMap((lane, index) => lane.parts !== undefined && lane.testGlob === undefined ? [`${at}[${index}].parts: needs a testGlob (a lane is cut into parts by its test files)`] : []);
const SCHEMA = {
  rules: object({ churn: { type: "disabled", item: object({ paths: list(str), retroBranch: str, netMax: { type: "integer", min: 0, max: Infinity } }) } }),
  findings: object({ inboxDays: { type: "integer", min: 1, max: 90 } }),
  designProbe: object({ kinds: { type: "disabled", item: list(str) } }), // docs/specs/design-probe.md, value 13
};
const DEFAULTS = { rules: { churn: { paths: ["CLAUDE.md", "AGENTS.md"], retroBranch: "retro/", netMax: 0 } }, findings: { inboxDays: 14 } };
function defaults(config) {
  if (config.rules.churn !== false) config.rules.churn = { ...DEFAULTS.rules.churn, ...config.rules.churn };
  return config;
}
module.exports = { SCHEMA, DEFAULTS, defaults, testGlob, validGlob, parts, partsErrors };
