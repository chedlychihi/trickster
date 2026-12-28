// Shared by test/story/inbox-*.test.js (#805): a temp `git init` project whose story list and facts are written directly
// (a "stuck" store, as an older version left it), clone letter `a`, gh the fake node script. Never this repo's store.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./project");
const { story } = require("./simplify");
const { openStore } = require("../../scripts/story/store");

// an agent session's own variables never reach a case or its children
for (const key of ["TRICKSTER_AGENT", "CLAUDE_PROJECT_DIR", "TRICKSTER_HOOK_NOW", "TRICKSTER_LOCKS_DIR"]) delete process.env[key];

const CLI = path.join(ROOT, "bin", "trickster.js");
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const PAST = "2026-01-01T00:00:00.000Z";
const FUTURE = "2999-01-01T00:00:00.000Z";
const WORKED = "2026-10-01T09:00:00.000Z";

/** An Inbox idea as stored */
const idea = (id, fields = {}) => story(id, { kind: "chore", inbox: true, expiresAt: FUTURE, ...fields });
/** One facts.jsonl line (a bare ref is this clone's) */
const line = (ref, kind, data = {}, ts = WORKED) => ({ ts, story: String(ref), kind, by: "hook", data });

/**
 * items and facts written as they are; each item's factsSeen is its own facts' count (already consumed: only a repair can
 * act on them) unless `unseen`. → p.store(), p.raw(), p.item(id), p.facts(), p.cli(...), p.hook(input), p.env
 */
function inbox(t, items, { facts = [], config = {}, unseen = false, list = {}, view, template } = {}) {
  const p = (template || { copy: project }).copy(t, { config: minimalConfig(config) });
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  const file = path.join(state, "stories.json");
  const factsFile = path.join(state, "facts.jsonl");
  const ghFile = path.join(p.dir, "gh prs.json");
  fs.writeFileSync(ghFile, "[]");
  fs.writeFileSync(path.join(state, "clone.json"), JSON.stringify({ cloneId: "a" }));
  const own = (id) => facts.filter((one) => typeof one !== "string" && [String(id), `a-${id}`].includes(one.story)).length;
  if (items) {
    const stored = items.map((one) => (unseen || !own(one.id) ? one : { ...one, factsSeen: own(one.id) }));
    fs.writeFileSync(file, JSON.stringify({ version: 3, next: Math.max(...items.map((one) => one.id)) + 1, foreign: [], items: stored, ...list }, null, 2));
  }
  fs.writeFileSync(factsFile, facts.map((one) => `${typeof one === "string" ? one : JSON.stringify(one)}\n`).join(""));
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: ghFile };
  const store = () => openStore(p.main);
  Object.assign(p, {
    state, file, factsFile, ghFile, env, store,
    raw: () => fs.readFileSync(file, "utf8"),
    saved: () => JSON.parse(fs.readFileSync(file, "utf8")),
    item: (id) => JSON.parse(fs.readFileSync(file, "utf8")).items.find((one) => one.id === id),
    stage: (id) => store().read().items.find((one) => one.id === id).stage,
    facts: () => fs.readFileSync(factsFile, "utf8"),
    view: (fields) => fs.writeFileSync(path.join(state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: {}, branches: {}, ...fields })),
    /** a fact through the store, as a tool or hook writes it; it must be accepted */
    record(ref, kind, data = {}, options) {
      const done = store().record({ story: String(ref), kind, by: "hook", via: "tool", data }, options);
      if (done.error) throw new Error(`${kind} on ${ref}: ${done.error}`);
    },
    cli: (args, extra = {}) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...env, ...extra } }),
    hook: (input, root = p.main) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: root, ...input }), cwd: root, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...env, CLAUDE_PROJECT_DIR: root } }),
    tick: () => require("../../scripts/story/watcher").tick(store(), { env, cwd: p.main }),
  });
  if (view) p.view(view);
  return p;
}

module.exports = { inbox, idea, line, story, CLI, PAST, FUTURE, WORKED };
