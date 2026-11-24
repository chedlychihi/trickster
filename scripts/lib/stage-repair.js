// Shared advice for old stage configs: validation and every update must agree on what can be repaired.
const { KINDS, STORYLESS } = require("../story/facts");
const { coreStage } = require("../story/stages");

/** The same repair advice for validation and update; never promise an automatic fix for a terminal stage. */
function stageRepair(stage, facts = new Set()) {
  const at = `stage ${JSON.stringify(stage.name)}`;
  const after = coreStage(stage.after);
  if (after && ["done", "hold"].includes(after.id)) {
    return { problem: `${at}: no stage follows ${after.label}; manually change after to a workflow stage such as "merge"` };
  }
  if (STORYLESS.includes(stage.endsWith)) {
    return { problem: `${at}: endsWith ${JSON.stringify(stage.endsWith)} is a core storyless kind; manually choose a story fact kind (such as "merged") or a new fact extension for endsWith` };
  }
  if (typeof stage.endsWith !== "string" || KINDS.includes(stage.endsWith) || facts.has(stage.endsWith)) return {};
  const valid = /^[a-z][a-z0-9-]*$/.test(stage.endsWith) && !(stage.endsWith in Object.prototype);
  let name = valid ? stage.endsWith : stage.endsWith.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "fact";
  if (!/^[a-z]/.test(name) || name in Object.prototype || [...KINDS, ...STORYLESS].includes(name)) name = `fact-${name}`;
  const rewrite = name === stage.endsWith ? "" : `; rewrote endsWith ${JSON.stringify(stage.endsWith)} to ${JSON.stringify(name)}`;
  return { name, notice: `${at}: added the fact extension ${JSON.stringify(name)}${rewrite}` };
}

module.exports = { stageRepair };
