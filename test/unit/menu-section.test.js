// #1197 rules of the section (docs/specs/menu-section.md, Test plan "Rules"; Contract): the menu-section program (part B) and the
// switch hook's one new whole-message pattern (part C). The order of the rows stands in test/unit/agents-band-rules.test.js; the
// widths and words in hooks/band/section-*.test.tsx.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const SCRIPT = path.join(ROOT, "scripts", "hooks", "menu-section.js");
const cli = (cwd, args, input) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, input, encoding: "utf8", windowsHide: true, timeout: 60000 });

/** The one JSON line the program answers to `request` in the project */
function ask(main, request) {
  assert.ok(fs.existsSync(SCRIPT), "scripts/hooks/menu-section.js is missing: part B is not built");
  const ran = cli(main, ["hook", "menu-section"], JSON.stringify(request));
  assert.equal(ran.status, 0, ran.stderr);
  const lines = ran.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 1, ran.stdout);
  return { out: JSON.parse(lines[0]), text: ran.stdout };
}

test("menu-section answers the state of the clone in the contract's shape and never the dashboard key", T, (t) => {
  const p = project(t);
  gitIn(p.main, "remote", "add", "origin", "https://github.com/owner/name.git");
  const added = cli(p.main, ["story", "add", "One section above the message box"]);
  assert.equal(added.status, 0, added.stderr);
  const { stateDir } = require("../../scripts/lib/main-checkout");
  const { loadConfig } = require("../../scripts/lib/config");
  const key = require("../../scripts/dashboard/key").ensureKey(stateDir(p.main, { config: loadConfig(p.main) }));

  const { out, text } = ask(p.main, { do: "state" });
  assert.deepEqual(Object.keys(out).sort(), ["autoMerge", "dir", "night", "nightSince", "repo", "titles"]);
  assert.deepEqual([out.night, out.nightSince, out.autoMerge, out.repo], [null, null, false, "owner/name"]);
  assert.equal(fs.realpathSync.native(out.dir), fs.realpathSync.native(ROOT));
  assert.deepEqual(out.titles, { 1: "One section above the message box" });
  assert.ok(!text.includes(key), "the answer holds the dashboard key");
});

test("menu-section refuses any other request", T, (t) => {
  const p = project(t);
  const { out } = ask(p.main, { do: "end-session" });
  assert.equal(out.ok, false);
  assert.ok(out.reason);
});

test("the switch words end a night with the session only as that whole message", T, () => {
  const { wordsOf } = require("../../scripts/hooks/switch-chat");
  assert.deepEqual(wordsOf("end the session and the night run"), ["nightRun", "off"]);
  for (const text of ["end the session", "end the session and the night run now", "please end the session and the night run",
    "end the session and the night run until 12:00", "end the session and the night run, cap 80", "end the session and the night run\nauto merge on"]) {
    assert.equal(wordsOf(text), null, text);
  }
});
