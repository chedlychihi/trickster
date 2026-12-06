// The design probe (rule design-probe, docs/specs/design-probe.md, story #675): the spec section `## Design probe`
// (its five labels, the extractor and checks the doc lint and `card save` share) and the card refusal for a feature
// card whose spec lacks a valid one. Reads git through specSources; never writes. Tests: test/design-probe-*.test.js.
const { likeOf, extensionKinds, hasSpecStage } = require("./stages");
const { PROBE_LABELS, HEADING } = require("./probe-section");
const { specSources } = require("./specs");
const { branchName } = require("./clone");
const { safe } = require("./retro-log");

const EXEMPT = ["spec", "spec v2"]; // marks of specs written before the probe: exempt only when the base ref holds that file with one

/**
 * The refusal line of `card save` (null: saved), for a story whose kind has a spec stage and applies the probe
 * (`designProbe.kinds`, default feature, by likeOf; a risky route always). Fails closed: no spec found or git failing is a refusal.
 * `git` is specSources' option.
 */
function cardRefusal(store, item, { route, git } = {}) {
  const kinds = store.config?.designProbe?.kinds ?? ["feature"];
  if (kinds === false || route === "tiny" || !hasSpecStage(item.kind, extensionKinds(store.config))) return null;
  if (route !== "risky" && ![item.kind, likeOf(item.kind, extensionKinds(store.config))].some((kind) => kinds.includes(kind))) return null;
  const all = store.read().items;
  const chain = [];
  for (let one = item; one && !chain.includes(one); one = all.find((other) => other.id === one.parent)) chain.push(one);
  const ids = chain.map((one) => one.id);
  const found = specSources(store, chain.map((one) => ({ ...one, level: "story", stage: "todo" })), git ? { git } : {});
  const specs = new Map(); // the same file read on two branches is checked once
  for (const one of chain) for (const source of found.get(one.id)?.sources || []) if (!source.key.startsWith("card:") && ids.includes(source.ids[0]) && !specs.has(source.key)) specs.set(source.key, source);
  const refuse = (text) => `card refused: #${item.id}: ${text} (rule design-probe)`;
  if (!specs.size) {
    const base = store.config?.branches?.base || "main";
    const branch = found.get(item.id)?.branch || branchName(item, store.clone?.(), store.config?.branches?.prefixes, extensionKinds(store.config));
    const note = found.note ? `; ${safe(found.note)}` : "";
    return refuse(`no spec found (looked for docs/specs/*.md whose first heading names #${item.id} or its parent, on branch ${branch}, then ${base}; commit the spec on the story's branch first${note})`);
  }
  const baseName = store.config?.branches?.base || "main";
  let onBase = null; // the same specs read on the base ref (lazy; unreadable base: none found, so refused)
  const oldOnBase = (file) => {
    onBase ||= specSources(store, chain.map((one) => ({ ...one, level: "story", stage: "todo", link: { ...one.link, branch: baseName } })), git ? { git } : {});
    return chain.some((one) => (onBase.get(one.id)?.sources || []).some((other) => other.key === file && EXEMPT.includes(other.mark)));
  };
  for (const [file, source] of specs) {
    if (EXEMPT.includes(source.mark)) {
      if (oldOnBase(file)) continue;
      return refuse(`spec ${file} is not an old-mark spec on base ${baseName}: a spec new on the branch or re-marked needs "<!-- template: spec v3 -->" and a "${HEADING}" section`);
    }
    if (!source.section.problems.length) continue;
    return refuse(source.section.missing ? `spec ${file} has no "${HEADING}" section` : `spec ${file}: ${source.section.problems[0]}`);
  }
  return null;
}

module.exports = { PROBE_LABELS, cardRefusal };
