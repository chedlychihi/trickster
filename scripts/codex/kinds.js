// #889 (docs/specs/codex-job-kinds.md): the kind of a job (screen, prompts, risky, code) and whether the clone's work profile
// lets Codex take it (work.profiles.<name>.codexNever, codexPromptPaths).
const Cards = require("../story/cards");
const DEFAULT_NEVER = ["screen", "prompts", "risky"];
const DEFAULT_PROMPTS = ["docs/specs", "docs/features", "rules", "agents", "skills"];

function profile(root, config) {
  try { return require("../lib/workflow-mode").profileOf(root, config); } catch { return { name: config?.work?.default || "normal" }; } // unreadable: the default profile, never "takes everything"
}

/** First match wins: screen, prompts, risky, else code → { kind, never, profile, setting } */
function kindOf(text, config, root) {
  const { name, codexNever = DEFAULT_NEVER, codexPromptPaths = DEFAULT_PROMPTS } = profile(root, config);
  const files = Cards.pathsIn(Cards.sectionsOf(text).Files);
  const prompts = files.some((file) => codexPromptPaths.some((one) => Cards.covers(`${one.replace(/\/+$/, "")}/`, file)));
  const kind = require("../lib/ui-targets").isScreenChange(files, config) || /^Targets:/m.test(text) ? "screen"
    : prompts ? "prompts"
      : require("../story/route").routeOf(text, config, root).path === "risky" ? "risky" : "code";
  return { kind, never: codexNever.includes(kind), profile: name, setting: `work.profiles.${name}.codexNever` };
}

/** The refusal line of a never kind, or null */
function refusal(id, text, config, root) {
  const one = kindOf(text, config, root);
  return one.never ? `Codex refused: #${id} is a ${one.kind} job and ${one.setting} lists ${one.kind}; remove it from that list in trickster.config.json to let Codex take it, or save the card --for builder` : null;
}

const line = (id, text, config, root) => { const one = kindOf(text, config, root); return `#${id} kind: ${one.kind}; Codex: ${one.never ? "never" : "takes"} (${one.setting})`; };

module.exports = { kindOf, refusal, line, DEFAULT_NEVER, DEFAULT_PROMPTS };
