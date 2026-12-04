// Workflow guards for the staged GitHub route. Setup's canonical workflow generator is the next build item;
// until it exists, an existing CI workflow cannot be certified by this checker. Never trust a PR's generator.
const { git } = require("./context");
const { remoteBase } = require("../lib/branches");
const { HIDING } = require("../lanes/approval");

const FLOW = ".github/workflows/trickster-ci.yml";
const plain = (value) => String(value).replace(new RegExp(HIDING.source, "g"), "");
const show = (root, ref, file) => {
  try { return git(root, "show", `${ref}:${file}`); } catch { return null; }
};

function workflowCheck(ctx, gate, pr, files) {
  const base = remoteBase(pr.baseRefName || gate.config.branches.base);
  if (show(ctx.root, base, FLOW) !== null)
    throw new Error("the CI workflow differs from the generated one: run trickster setup/update");
  for (const file of files.filter((name) => /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(name))) {
    const text = show(ctx.root, pr.headRefOid, file);
    if (text === null) continue; // deletion: the local fallback certifies it
    if (file.toLowerCase() === FLOW) throw new Error(`CI workflow ${plain(file)} cannot be certified: run trickster setup/update`);
    // Workflow YAML is not executed or loaded as code. Conservative refusal also covers quoted/inline names and
    // matrix-generated aliases; ambiguous syntax cannot hide a job named like a required check.
    const names = gate.config.prGate.requiredChecks;
    const labels = names.flatMap((name) => [name, name.replace(/ \([^)]*\)$/, "")]);
    const quoted = (label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (labels.some((label) => new RegExp(`(?:name\\s*:|[,{]\\s*|^\\s*)\\s*["']?${quoted(label)}(?:["'\\s:},]|$)`, "m").test(text)))
      throw new Error(`workflow ${plain(file)} has a job named like a required check`);
    if (/[&*!]|\$\{\{/.test(text)) throw new Error(`workflow ${plain(file)} has a dynamic job name that cannot be certified`);
  }
}

module.exports = { workflowCheck };
