// #337 (docs/features/install-and-update.md): optional files, unreadable copies and fresh reads of hand edits.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { temp } = require("../helpers/dev-pin");

const put = (dir, file, value) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), value); };
function copies(t) {
  const state = temp(t, "reload copies é ");
  const dirs = ["1.0.0", "1.0.1"].map((version) => path.join(state, "pkg", `v${version}`));
  for (const dir of dirs) put(dir, ".claude-plugin/plugin.json", '{"name":"trickster","version":"1.0.0","config":{"a":1,"b":2}}');
  return { state, dirs, compare: () => require("../../scripts/lib/reload-needed").reloadNeeded(state, "1.0.0", "1.0.1") };
}

test("plugin JSON ignores key order and only the top-level version; absent optional areas match", { timeout: 60000 }, (t) => {
  const p = copies(t);
  put(p.dirs[1], ".claude-plugin/plugin.json", '{"config":{"b":2,"a":1},"version":"1.0.1","name":"trickster"}');
  assert.deepEqual(p.compare(), { needed: false, area: null });
  put(p.dirs[1], ".claude-plugin/plugin.json", '{"name":"trickster","config":{"a":1,"b":2,"version":"nested"}}');
  assert.deepEqual(p.compare(), { needed: true, area: "plugin" });
});

test("added and removed optional trees and MCP files name their area in either direction", { timeout: 60000 }, (t) => {
  const p = copies(t);
  for (const [file, area] of [["agents/new.md", "agents"], ["hooks/new.js", "hooks"], [".mcp.json", "plugin"]]) {
    put(p.dirs[1], file, "new file\n");
    assert.deepEqual(p.compare(), { needed: true, area });
    const reverse = require("../../scripts/lib/reload-needed").reloadNeeded(p.state, "1.0.1", "1.0.0");
    assert.deepEqual(reverse, { needed: true, area });
    fs.rmSync(path.join(p.dirs[1], file));
  }
});

test("malformed or unreadable watched files ask for reload with unknown, without throwing", { timeout: 60000 }, (t) => {
  const p = copies(t);
  const compare = require("../../scripts/lib/reload-needed").reloadNeeded;
  put(p.dirs[1], ".claude-plugin/plugin.json", "{broken");
  assert.deepEqual(p.compare(), { needed: true, area: "unknown" });
  t.mock.method(fs, "readFileSync", () => { throw Object.assign(new Error("unreadable"), { code: "EACCES" }); });
  assert.deepEqual(compare(p.state, "1.0.0", "1.0.1"), { needed: true, area: "unknown" });
});

test("every compare sees later hand edits; even equal version names require a readable saved copy", { timeout: 60000 }, (t) => {
  const p = copies(t);
  assert.equal(p.compare().needed, false);
  put(p.dirs[0], "skills/a/SKILL.md", "edited by hand\n");
  assert.deepEqual(p.compare(), { needed: true, area: "skills" });
  fs.rmSync(path.join(p.dirs[0], "skills"), { recursive: true });
  assert.equal(p.compare().needed, false);
  fs.rmSync(p.dirs[0], { recursive: true });
  assert.deepEqual(require("../../scripts/lib/reload-needed").reloadNeeded(p.state, "1.0.0", "1.0.0"), { needed: true, area: "unknown" });
});
