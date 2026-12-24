// The Board's columns and check states. No markup; which story stands where is story-view.js (`views`).
const { isRunning, resultOf } = require("../run-rows");
const { clip, MAX_TITLE } = require("../../story/text");

const OUT = ["inbox", "done", "hold"];

function boardExtras(state, registry, data) {
  const after = (stage) => stage.extension && stage.after === "merge";
  const stages = registry.stages.filter((stage) => !OUT.includes(stage.id));
  const wip = state.config.dashboard?.wip || {};
  const columns = [{ id: "inbox", label: "Idea" }, ...[...stages.filter((stage) => !after(stage)), ...stages.filter(after)].map((stage) => ({ id: stage.id, label: stage.label, ...(wip[stage.id] ? { limit: wip[stage.id] } : {}), ...(stage.extension ? { extension: true } : {}) }))];
  // a run names its story, which the page may not hold (#1175): by its id, else by its branch
  const byId = new Map(state.list.items.map((item) => [item.id, item]));
  const nameOf = (one) => {
    const item = byId.get(one.story) || (one.branch && state.list.items.find((each) => each.link?.branch === one.branch));
    return item ? { title: clip(item.title, MAX_TITLE), ...(item.short ? { short: item.short } : {}) } : {};
  };
  const checks = data.checks.map((run, at) => { const one = state.checks[at], running = isRunning(one, state.now); return { ...run, ...nameOf(one), id: one.id, branch: one.branch, story: one.story, seconds: one.seconds, result: running ? "running" : resultOf(one, state.now), running }; });
  return { ...data, ...require("../board-checks").boardChecks(state), columns, checks, views: require("../story-view").viewsOf(state), doneHead: require("../done").doneHead(state, data.status.needsList, state.query?.get("since")), owner: state.config.project?.owner };
}

module.exports = { boardExtras };
