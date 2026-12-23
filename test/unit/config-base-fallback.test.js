// #1193 part C (docs/specs/never-stuck.md, value 9): GitHub's default branch `main` has no config yet, the base `dev` has
// one. The commands that read the base config pass over a ref without the file; a broken config is still an error.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, ROOT } = require("../helpers/project");

const CONFIG = "trickster.config.json";

/** main (origin/HEAD) without a config; dev, the base, with one */
function beforeTheFirstRelease(t) {
  const p = project(t, { config: null });
  bareRemote(p);
  p.git("switch", "-q", "-c", "dev");
  const lanes = [{ name: "unit", command: "npm test", files: ["**"] }];
  fs.writeFileSync(path.join(p.main, CONFIG), minimalConfig({ branches: { base: "dev", live: "main" }, lanes }));
  p.git("add", "-A"); p.git("commit", "-qm", "config"); p.git("push", "-q", "-u", "origin", "dev");
  p.git("remote", "set-head", "origin", "main");
  p.run = (...args) => {
    const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    return { status: ran.status, text: `${ran.stdout}\n${ran.stderr}` };
  };
  return p;
}

test("a default branch without a config: the switch, the profile and the check plan read the base's config", { timeout: 120000 }, (t) => {
  const p = beforeTheFirstRelease(t);
  for (const args of [["switch", "autoMerge", "on"], ["profile", "standard"], ["check", "--all", "--plan"]]) {
    const ran = p.run(...args);
    assert.equal(ran.status, 0, `${args.join(" ")}: ${ran.text}`);
  }
  assert.match(p.run("switch", "autoMerge").text, /auto merge: on/i);
});

test("a broken config on the default branch stops, the base's is never read in its place", { timeout: 120000 }, (t) => {
  const p = beforeTheFirstRelease(t);
  assert.equal(p.run("profile").status, 0, "the base's config is read while the default branch has none");
  p.git("switch", "-q", "main");
  fs.writeFileSync(path.join(p.main, CONFIG), "{ broken");
  p.git("add", "-A"); p.git("commit", "-qm", "broken"); p.git("push", "-q", "origin", "main");
  p.git("switch", "-q", "dev");
  const ran = p.run("profile");
  assert.notEqual(ran.status, 0, ran.text);
  assert.match(ran.text, /origin\/main:trickster\.config\.json/);
});
