// The design probe (rule design-probe, story #675): the spec section `## Design probe`
// (its five labels, the extractor and checks the doc lint and `card save` share) and the card refusal for a feature
// card whose spec lacks a valid one. Reads git through specSources; never writes. Tests: test/unit/design-probe-*.test.js.
const { likeOf, extensionKinds, hasSpecStage } = require("./stages");
const { PROBE_LABELS, HEADING } = require("./probe-section");
const { SPEC_MARKS } = require("../audit/doc-templates");
const { specSources } = require("./specs");
const { branchName } = require("./clone");
const { safe } = require("./retro-log");

const EXEMPT = SPEC_MARKS.slice(0, -1); // the older marks: valid only when the base ref holds that file with the same mark (#896)

/**
 * The refusal line of `card save` (null: saved), for a story whose kind has a spec stage and applies the probe
 * (`designProbe.kinds`, default feature, by likeOf; a risky route always). Fails closed: no spec found or git failing is a refusal.
 * `git` is specSources' option.
 */
function cardRefusal(store, item, { route, git, warn = () => {}, all = false } = {}) {
  const kinds = store.config?.designProbe?.kinds ?? ["feature"];
  const probeOff = kinds === false; // turns off the probe check only: the mark rule and the use-case checks stay
  if (route === "tiny" || !hasSpecStage(item.kind, extensionKinds(store.config))) return null;
  if (route !== "risky" && !probeOff && ![item.kind, likeOf(item.kind, extensionKinds(store.config))].some((kind) => kinds.includes(kind))) return null;
  const { chain, found, specs } = require("./spec-ready").findSpecs(store, item, git); // the finder the spec-ready gate shares (#857)
  const refuse = (text) => `card refused: #${item.id}: ${text} (rule design-probe)`;
  if (!specs.size && probeOff) return null;
  if (!specs.size) {
    const base = store.config?.branches?.base || "main";
    const branch = found.get(item.id)?.branch || branchName(item, store.clone?.(), store.config?.branches?.prefixes, extensionKinds(store.config));
    const note = found.note ? `; ${safe(found.note)}` : "";
    const mentions = found.get(item.id)?.mentions || [];
    if (mentions.length) return all ? mentions.map(refuse) : refuse(mentions[0]);
    return refuse(`no spec found (looked for docs/specs/*.md whose first heading lists #${item.id}, on branch ${branch}, then ${base}; commit the spec on the story's branch first${note})`);
  }
  const baseName = store.config?.branches?.base || "main";
  let onBase = null; // the same specs read on the base ref (lazy; unreadable base: none found, so refused)
  const oldOnBase = (file, mark) => {
    onBase ||= specSources(store, chain.map((one) => ({ ...one, level: "story", stage: "todo", link: { ...one.link, branch: baseName } })), { shared: false, ...(git ? { git } : {}) });
    return chain.some((one) => (onBase.get(one.id)?.sources || []).some((other) => other.key === file && other.mark === mark));
  };
  const specCases = store.config?.work ? require("../lib/workflow-mode").profileOf(store.root, store.config).specCases : "block"; // the clone's active profile (#896, value 11)
  const reasons = [];
  for (const [file, source] of specs) reasons.push(...require("./reason-list").ask(`design probe ${file}`, () => {
    const problems = [];
    if (EXEMPT.includes(source.mark) && !oldOnBase(file, source.mark)) problems.push(refuse(`spec ${file} is not an old-mark spec on base ${baseName}: a spec new on the branch or re-marked needs "<!-- template: ${SPEC_MARKS.at(-1)} -->" and the sections "## Use cases", "## User journeys", "${HEADING}"`));
    if (["spec", "spec v2"].includes(source.mark)) return problems; // written before the probe: skipped on the base
    if (!probeOff && source.section.problems.length) problems.push(...(source.section.missing ? [refuse(`spec ${file} has no "${HEADING}" section`)] : source.section.problems.map((problem) => refuse(`spec ${file}: ${problem}`))));
    const gaps = (source.cases || []).map((line) => `spec ${file}: ${line}`);
    if (specCases !== "warn") problems.push(...gaps.map(refuse));
    else gaps.forEach((line) => warn(line));
    return problems;
  }));
  return all ? reasons : reasons[0] || null;
}

module.exports = { PROBE_LABELS, cardRefusal };
