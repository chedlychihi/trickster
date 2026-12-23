// #1193 part A (docs/specs/never-stuck.md, values 1 to 3): a project without a lane is never green; one line names the way
// out, and the PR that adds the first lane is proven by it. Tests: test/merge/no-lanes.test.js.
const os = require("node:os");
const { allLanes } = require("./plan");
const { DEFAULT_CHECK } = require("./unapproved");

const DOCS = "git -c core.whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab diff --check 4b825dc642cb6eb9a060e54bf8d69288fbee4904 HEAD";

/** No lane at all (extension lanes included) and no own prGate.localCheck: nothing tests this project */
const noLanes = (config) => !allLanes(config).length && DEFAULT_CHECK.test(config.prGate.localCheck);

/** The one line; it names the project's own test command when setup would find one */
function noLaneLine(root) {
  let found;
  try { found = require("../install/analyse").analyse(root, { home: os.homedir() }).lanes[0]?.command; } catch { /* an unreadable project: the general form */ }
  const lane = JSON.stringify([{ name: "unit", command: found || "<your test, build or lint command>", files: ["**"] }]);
  return `no lane in trickster.config.json, so nothing tests this project and no merge can pass. ${found ? "Found a test command: add" : "Add"} "lanes": ${lane} in a PR; that PR is proven by its own lane once the user replies "approve lanes"`
    + (found ? "" : `. only documents? This command finds merge conflict markers left in a file: ${DOCS}`);
}

/**
 * The merge gate's lanes when the base has none: its own prGate.localCheck as the lane `local-check`, else (value 3) the
 * head's lanes with the head's env.pass; everything else stays the base's. Null when the base has lanes. Throws with no way to prove.
 */
function gateWithoutLanes(root, config, sha) {
  if (allLanes(config).length) return null;
  if (!DEFAULT_CHECK.test(config.prGate.localCheck))
    return { config: { ...config, lanes: [{ name: "local-check", command: config.prGate.localCheck, files: [] }] }, fromHead: false };
  let head;
  try { head = require("../lib/config").parseConfig(require("../ship/context").git(root, "show", `${sha}:trickster.config.json`)); } catch { head = null; }
  if (!head || !allLanes(head).length) throw new Error(`Merge gate: ${noLaneLine(root)}`);
  const extensions = (config.extensions || []).filter((item) => item.kind !== "lane");
  return { config: { ...config, lanes: allLanes(head), extensions, env: { ...config.env, pass: head.env.pass } }, fromHead: true };
}

module.exports = { noLanes, noLaneLine, gateWithoutLanes };
