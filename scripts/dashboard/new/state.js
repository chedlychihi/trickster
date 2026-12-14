// What the Board needs beside `/api/state` (docs/specs/new-dashboard.md, value 5; story #939): fields added to it, never changed.
// `columns`: the Board's columns in order with the limit a project set, an after-merge column last; `placed`: { id: [stage, column] } for
// each story the server draws in another column than its stage (an agreed story in Spec, a story with an open PR in Merge, one waiting
// in an extension stage), so the page never works that out a second way; `checks` gain the id (Stop's address), branch, story and running.
// Tests: test/journeys/new-board-view.test.js.
const { columnOf } = require("../board");
const { isRunning } = require("../run-rows");
const { extensionKinds } = require("../../story/stages");

const OUT = ["inbox", "done", "hold"];

function boardExtras(state, registry, data) {
  const after = (stage) => stage.extension && stage.after === "merge";
  const stages = registry.stages.filter((stage) => !OUT.includes(stage.id));
  const wip = state.config.dashboard?.wip || {};
  const columns = [...stages.filter((stage) => !after(stage)), ...stages.filter(after)].map((stage) => ({ id: stage.id, label: stage.label, ...(wip[stage.id] ? { limit: wip[stage.id] } : {}), ...(stage.extension ? { extension: true } : {}) }));
  const extra = extensionKinds(state.config), placed = {};
  for (const item of state.list.items) {
    const column = columnOf(item, registry.stages, state.kinds, state.prs, extra);
    if (column !== item.stage) placed[item.id] = [item.stage, column];
  }
  const checks = data.checks.map((run, at) => { const one = state.checks[at]; return { ...run, id: one.id, branch: one.branch, story: one.story, running: isRunning(one, state.now) }; });
  return { ...data, columns, placed, checks };
}

module.exports = { boardExtras };
