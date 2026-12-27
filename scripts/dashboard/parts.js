// Only project-owned pages remain server-rendered. Live changes announce fresh data to the new pages.
const crypto = require("node:crypto");
const { esc } = require("./html");
const { versionIn } = require("./state-cache");
function createParts({ root, config, registry }) {
  const drawBody = (path, state) => {
    const extension = registry.pages.find((one) => path === `/x/${one.slug}` && !one.problem);
    if (!extension) return null;
    return { title: extension.name, active: `x/${extension.slug}`, body: String(extension.render({ state, stories: state.list.items, config, root, esc }) ?? "") };
  };
  const drawPart = (id, state) => id.startsWith("main?path=/x/") ? drawBody(id.slice(10), state)?.body ?? null : null;
  const snapshot = (state) => new Map([["state", crypto.createHash("sha256").update(JSON.stringify([versionIn(state), state.list, state.checks, state.agents, state.jobs, state.prs, state.prChecks])).digest("hex")]]);
  return { drawBody, drawPart, snapshot };
}
module.exports = { createParts };
