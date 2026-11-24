// The extension registry (spec Order 6, round 5: "a product's own parts plug in as project extensions"): the config's
// `extensions` by kind. pages: a module the project owns (loaded here; one that fails is named, the core pages still
// serve); lanes, agents and skills folders, importers: listed for the lane runner, the session and `import`; stages:
// put right after their core stage (`after`, a stage's id or label), never in place of one: a stage named like a core
// stage or after none is refused and named. Tests: test/phase6-dashboard.test.js.
const path = require("node:path");
const { WORKFLOW, stagesOf, slug } = require("../story/stages"); // stagesOf: the stage extensions in order (stages.js)
const { isInside } = require("../lib/config");

/**
 * The extension stage a story waits in: it reached the core stage after its extension's `after` and has no fact of
 * that extension's `endsWith` yet. shortcut: a story that was there before the extension was added waits too; compare
 * its stage time with the config's change if that shows up.
 */
function waitingIn(item, stages, kinds = new Set()) {
  return stages.find((stage) => stage.extension && WORKFLOW[WORKFLOW.indexOf(stage.after) + 1] === item.stage && !kinds.has(stage.endsWith)) || null;
}

/** One page extension's module, loaded → { name, slug, render } or { name, slug, problem } */
function loadPage(root, one, load = require) {
  const page = { name: one.name, slug: slug(one.name), module: one.module };
  if (!isInside(one.module)) return { ...page, problem: `its module ${one.module} is outside the project` };
  try {
    const loaded = load(path.join(root, one.module));
    const render = typeof loaded === "function" ? loaded : loaded?.render;
    return typeof render === "function" ? { ...page, render } : { ...page, problem: "its module exports no render function" };
  } catch (error) {
    return { ...page, problem: error.code === "MODULE_NOT_FOUND" ? `module ${one.module} not found` : String(error.message || error).split("\n")[0] };
  }
}

/** The registry of a project's config: { pages, lanes, agents, skills, stages, importers, problems } */
function loadRegistry(root, config, { load } = {}) {
  const extensions = config?.extensions || [];
  const of = (kind) => extensions.filter((one) => one.kind === kind);
  const { stages, problems } = stagesOf(extensions);
  const pages = of("page").map((one) => loadPage(root, one, load));
  for (const page of pages.filter((one) => one.problem)) problems.push(`page ${page.name} not loaded: ${page.problem}`);
  return {
    pages, stages, problems,
    lanes: of("lane").map(({ kind, ...lane }) => lane),
    agents: of("agents").map((one) => one.dir),
    skills: of("skills").map((one) => one.dir),
    importers: of("importer").map(({ name, module }) => ({ name, module })),
  };
}

module.exports = { loadRegistry, stagesOf, waitingIn, slug };
