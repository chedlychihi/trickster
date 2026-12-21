// Shared by test/unit/story-management*.test.js: a throwaway project and the story CLI run from its worktree (the state
// lives in the main checkout). Never throws on a refusal: { status, stdout, stderr } like spawnSync.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./project");

const CLI = path.join(ROOT, "bin", "trickster.js");

/** A project; p.run(...args) the story command (env: extra variables), p.list() the stories.json, p.facts() the facts log */
function storyProject(t, { template, ...config } = {}, env = {}) { // template: a templateSet, the file's fixture built once (#711)
  const p = (template || { copy: project }).copy(t, { config: minimalConfig(config) });
  const state = path.join(p.main, ".trickster");
  const run = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
  const read = (name) => (fs.existsSync(path.join(state, name)) ? fs.readFileSync(path.join(state, name), "utf8") : "");
  return {
    ...p, state, run, env,
    list: () => JSON.parse(read("stories.json") || '{"items":[]}'),
    facts: () => read("facts.jsonl").split("\n").filter(Boolean).map((line) => JSON.parse(line)),
    /** the command must succeed (its stderr in the failure) */
    ok(...args) { const done = run(...args); if (done.status !== 0) throw new Error(`story ${args.join(" ")}: exit ${done.status}: ${done.stderr}`); return done.stdout; },
    /** the story or Inbox item with this title: the whole item, its derived fields (stage, history, closedBy) read through the store */
    byTitle(title) { return this.derived().find((item) => item.title === title); },
    derived() { return require("../../scripts/story/store").openStore(p.main).read().items; },
    /** a story or Inbox item or main story added by its command; its number */
    id(title) { const item = this.byTitle(title); if (!item) throw new Error(`no item titled "${title}" in stories.json`); return item.id; },
    item(id) { return this.derived().find((item) => item.id === Number(id)); },
  };
}

module.exports = { storyProject, CLI };
