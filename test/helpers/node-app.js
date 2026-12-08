// The setup tests' fixture (test/journeys/setup.test.js, test/install/setup-sweep.test.js).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { project, gitIn } = require("./project");

const setup = () => require("../../scripts/install/setup");
const ok = 'node -e "process.exit(0)"';

/** A node project with no trickster config: package.json scripts, src/, test/ and test/e2e/, a .gitignore without .trickster/ */
function nodeApp(t, { scripts = { test: ok }, extra = {} } = {}) {
  const p = project(t, { config: null });
  fs.writeFileSync(path.join(p.main, "package.json"), JSON.stringify({ name: "shop-web", scripts, ...extra }, null, 2));
  for (const dir of ["src", "test", path.join("test", "e2e")]) { fs.mkdirSync(path.join(p.main, dir), { recursive: true }); fs.writeFileSync(path.join(p.main, dir, "a.js"), ""); }
  fs.writeFileSync(path.join(p.main, ".gitignore"), "node_modules/\n");
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-q", "-m", "app");
  p.config = path.join(p.main, "trickster.config.json");
  p.settings = path.join(p.main, ".claude", "settings.json");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-home é "));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-bin é "));
  p.home = home; p.bin = bin;
  t.after(() => { for (const rm of [() => fs.rmSync(home, { recursive: true, force: true }), () => fs.rmSync(bin, { recursive: true, force: true })]) { try { rm(); } catch { /* left in temp */ } } });
  p.detect = (env = { PATH: p.bin }) => setup().detect(p.main, { env, home: p.home });
  p.apply = (answers) => { const lines = []; const code = setup().apply(p.main, answers, { out: (line) => lines.push(line), err: (line) => lines.push(line) }); return { code, text: lines.join("\n") }; };
  p.snapshot = () => ["trickster.config.json", ".gitignore", ".claude/settings.json", ".trickster"].map((name) => fs.existsSync(path.join(p.main, name)) && fs.statSync(path.join(p.main, name)).isFile() ? fs.readFileSync(path.join(p.main, name), "utf8") : fs.existsSync(path.join(p.main, name)));
  return p;
}

module.exports = { nodeApp, setup, ok };
