// A builder's work folder lies in the main checkout's devEnv.worktreeRoot: a temp clean-up emptied about a hundred of
// them in the scratchpad on 2026-12-29.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN, project } = require("../helpers/project");
const { rules } = require("../../scripts/story/cards");
const { FORMAT, withDefaults } = require("../../scripts/lib/config");

const slashes = (text) => text.replaceAll("\\", "/");

test("the builder's card names a folder in the main checkout, also when asked from a worktree", { timeout: 60000 }, (t) => {
  const { main, wt } = project(t);
  const config = (devEnv) => withDefaults({ version: FORMAT, trickster: PIN, project: { name: "x", brief: "A shop." }, ...(devEnv ? { devEnv } : {}) });
  const folder = `${slashes(fs.realpathSync.native(main))}/.claude/worktrees/<short-name>`;
  for (const root of [main, wt]) assert.ok(slashes(rules("builder", { root: fs.realpathSync.native(root), config: config() })).includes(folder), `from ${root}: ${folder}`);
  const own = slashes(path.resolve(main, "..", "work"));
  assert.ok(slashes(rules("builder", { root: main, config: config({ worktreeRoot: own }) })).includes(`${own}/<short-name>`), "the setting moves it");
});

test("no agent, skill or rule sends a work folder to the scratchpad", () => {
  const files = ["agents", "skills", "rules"].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter((name) => name.endsWith(".md")).map((name) => path.join(dir, name)));
  const wrong = files.flatMap((file) => fs.readFileSync(path.join(ROOT, file), "utf8").split(/\r?\n/)
    .filter((line) => /\b(worktrees?|checkout of a branch)\b.*scratchpad/i.test(line)).map((line) => `${file}: ${line}`));
  assert.deepEqual(wrong, []);
});
