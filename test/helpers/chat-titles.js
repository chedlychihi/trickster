// Shared by the titles line tests (#988, docs/specs/chat-titles.md): a throwaway project with a story list and the real
// hook run as Claude Code runs it (one event on stdin). While the hook is missing every call fails here with its own words.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { ROOT, templateSet, minimalConfig } = require("./project");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");

const HOOK = path.join(ROOT, "scripts", "hooks", "chat-titles.js");
const LONG = "Show the price of every product on the start page before the visitor signs in";
/** ids 1, 2, 3: story 2 has PR 34; story 3 has no short title */
const STORIES = [{ title: "People can sign in", short: "login form" }, { title: "A new start page", short: "start page", pr: 34 }, { title: LONG }];

// one git fixture per config, built once per file and copied per test (#711)
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

/** The four profiles with the titles line on: it is off by default (#1139); a test that wants the default passes work: null */
const TITLES_ON = { profiles: Object.fromEntries(["light", "normal", "turbo", "night"].map((n) => [n, { chatTitles: "on" }])) };

function titlesProject(t, { work = TITLES_ON, stories = STORIES } = {}) {
  const p = tpls.copy(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...(work ? { work } : {}) }) });
  p.store = openStore(p.main);
  p.store.change((list) => {
    const added = stories.reduce((all, one) => addStory(all, { title: one.title, kind: "chore" }).list, list);
    return { status: 200, list: { ...added, items: added.items.map((item, at) => ({ ...item, ...(stories[at].short ? { short: stories[at].short } : {}), ...(stories[at].pr ? { link: { pr: stories[at].pr } } : {}) })) } };
  });
  p.listFile = path.join(p.main, ".trickster", "stories.json");
  return p;
}

/** The hook run once on `event`: what it printed, parsed ({} when nothing); it always exits 0 */
function hook(p, event, { dir = p.main } = {}) {
  assert.ok(fs.existsSync(HOOK), "hook missing: scripts/hooks/chat-titles.js");
  const done = spawnSync(process.execPath, [HOOK], {
    cwd: dir, input: typeof event === "string" ? event : JSON.stringify({ session_id: "s1", cwd: dir, ...event }), encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, TRICKSTER_LOAD_FACTOR: "3" },
  });
  assert.equal(done.status, 0, done.stderr);
  return done.stdout.trim() ? JSON.parse(done.stdout) : {};
}

/** The end of a turn whose reply is `text` */
const reply = (p, text, extra = {}, opts) => hook(p, { hook_event_name: "Stop", stop_hook_active: false, last_assistant_message: text, ...extra }, opts);
/** The question tool with these questions */
const ask = (p, questions, extra = {}) => hook(p, { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: { questions }, ...extra });

module.exports = { titlesProject, hook, reply, ask, LONG };
