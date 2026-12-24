// `trickster setup --ship ask|free` (#1274, docs/specs/moving-project.md value 6): the user's answer to "may trickster
// open and merge pull requests without asking you each time?". `ask` writes ask rules for ship and merge in both shells,
// `free` takes exactly these out. Nothing else in the settings changes, and no update adds them.
// Tests: test/install/ship-question.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { gitPaths } = require("../../hooks/pinned");
const { writeJson } = require("../lib/artifacts");
const { SETTINGS } = require("./plugin-settings");

const RULES = ["Bash", "PowerShell"].flatMap((shell) => ["ship", "merge"].flatMap((verb) =>
  [`${shell}(trickster ${verb}:*)`, `${shell}(trickster.cmd ${verb}:*)`, `${shell}(node *trickster* ${verb}*)`]));

const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** Writes or takes out the rules; 0, or throws with nothing written */
function main(cwd, value, out) {
  if (value !== "ask" && value !== "free") throw new Error("--ship takes ask or free");
  const top = gitPaths(cwd)?.top;
  if (!top) throw new Error(`not in a git checkout: ${cwd}`);
  const file = path.join(top, SETTINGS);
  const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8").trimStart()) : {};
  if (!object(settings) || (Object.hasOwn(settings, "permissions") && !object(settings.permissions))
    || !Array.isArray(settings.permissions?.ask ?? [])) throw new Error(`${SETTINGS}: permissions.ask must be a list in an object`);
  const ask = settings.permissions?.ask ?? [];
  const next = value === "ask" ? [...ask, ...RULES.filter((rule) => !ask.includes(rule))] : ask.filter((rule) => !RULES.includes(rule));
  const changed = next.length !== ask.length;
  if (value === "free") for (const rule of ask.filter((one) => RULES.includes(one))) out(`${SETTINGS}: removed ${rule}`);
  if (changed) writeJson(file, { ...settings, permissions: { ...settings.permissions, ask: next } });
  out(`${SETTINGS}: ship and merge ${value === "ask" ? "ask you first" : "no longer ask"}${changed ? "; commit it in a PR" : " (nothing to change)"}`);
  return 0;
}

module.exports = { main, RULES };
