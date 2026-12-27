// The job-card rules shared by builder briefs and Codex jobs. Exported through cards.js.
const fs = require("node:fs");
const { resolve } = require("../lib/overrides");
const { builderCheckText } = require("./builder-check");
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");

/**
 * The rules of job-card.md (skill orchestrate; a project's override of that skill can bring its own) for one agent:
 * lines tagged [codex] / [builder] only for that agent (an indented line follows its numbered line's tag); {{brief}}
 * the project's paragraph, {{wt}} the worktree (Codex: codex.worktreeRoot; a builder: its scratchpad), {{prbody}} and
 * {{handoff}} the files to write
 */
function rules(who, { root, config, scratchpad, kind } = {}) {
  const goals = config.project?.goals ? `\nThe project's goals: ${config.project.goals}\n` : "";
  if (who === "codex") {
    const file = resolve(root, config, "skill", "codex/codex-prompt-rules");
    // #1181: a screen job also gets the builder's list (the project's override, else the core's)
    const screen = kind === "screen" ? `\n\n${lf(require("node:fs").readFileSync(resolve(root, config, "rule", "screen-building"), "utf8")).trim()}` : "";
    return `The project: ${config.project?.brief || config.project?.name || "This project"}${goals}\nCodex clone root: ${(config.codex?.worktreeRoot || "<home>/codex-wt").replace(/\\/g, "/")}\n\nArea rules: read each \`.claude/rules/*.md\` whose \`paths:\` match a file of this job.\n\n${lf(require("node:fs").readFileSync(file, "utf8")).trim()}${screen}`;
  }
  const file = resolve(root, config, "skill", "orchestrate/job-card");
  const text = lf(require("node:fs").readFileSync(file, "utf8"));
  const part = text.slice(text.indexOf("## Rules for this job"));
  const codexRoot = (config.codex?.worktreeRoot || "<codex worktree root>").replace(/\\/g, "/");
  const root_ = who === "codex" ? codexRoot : (scratchpad || "<scratchpad>").replace(/\\/g, "/");
  const wt = who === "either" ? "<worktree root>/<short-name>" : `${root_}/<short-name>`;
  // the shared card (either) names a folder inside the job's own worktree; a builder's hand-off sits in the profile folder
  const reports = who === "either" ? "<worktree root>/handoff" : require("./handoff-folder").handoffDir(root, config).replace(/\\/g, "/");
  const fill = {
    "{{brief}}": (config.project?.brief || `${config.project?.name || "This project"} (no project.brief in trickster.config.json)`) + goals,
    "{{wt}}": wt,
    "{{builderCheck}}": builderCheckText(root, config), // #863
    // a builder's PR body sits beside its hand-off (agents/builder.md names the same file)
    "{{prbody}}": `${reports}/<id>-pr-body.md`,
    "{{handoff}}": `${reports}/<id>-builder.md`,
  };
  let tag = null;
  const kept = part.split("\n").flatMap((line) => {
    const tagged = /^(\d+\.\s+)\[(codex|builder)\]\s+(.*)$/.exec(line);
    if (tagged) { tag = tagged[2]; return who === "either" || tag === who ? [`${tagged[1]}${who === "either" ? `(${tag}) ` : ""}${tagged[3]}`] : []; }
    if (/^\d+\./.test(line) || !line.trim()) tag = null;
    return tag && who !== "either" && tag !== who ? [] : [line];
  });
  return Object.entries(fill).reduce((out, [token, value]) => out.split(token).join(value), kept.join("\n")).trim();
}
/** The `## Cloud build` part of job-card.md (a project's override brings its own), up to the next `## ` heading */
function cloudRules({ root, config } = {}) {
  const text = lf(fs.readFileSync(resolve(root, config, "skill", "orchestrate/job-card"), "utf8"));
  const at = text.indexOf("## Cloud build");
  if (at < 0) return "";
  const end = text.indexOf("\n## ", at + 1);
  const history = config?.changelog?.fragments === false ? "`CHANGELOG.md`" : "the story's fragment under the changelog folder"; // #668
  return text.slice(at, end < 0 ? undefined : end).trim().split("{{history}}").join(history);
}

module.exports = { rules, cloudRules };
