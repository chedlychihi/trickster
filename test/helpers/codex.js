// Phase 7: only fake Codex runs. Collection uses throwaway full clones, never this repository's index.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./project");
const { put, seed } = require("./lanes");
const { BRIEF, cardFor } = require("./card");
/** A `<runner> --test` lane: collect runs a job's own test files with its runner and flags (#639) */
const testCommand = (...files) => `"${process.execPath}" --test --test-timeout=60000 ${files.join(" ")}`;
const CARD = cardFor(["value.js"], { brief: [["Goal", "Job <script>alert(1)</script>"], ...BRIEF.slice(1)], risk: [] });

// #857: story 1 has a ready spec on its branch (a valid Critique section at an ancestor commit and its Owner line); ready: false leaves it out
function fixture(t, enabled = true, mode = "patches", extra = {}, { ready = true } = {}) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, codex: { enabled },
    lanes: [{ name: "unit", command: testCommand("test/value.test.js"), files: ["test/**"] }], ...extra }) });
  p.config = { lanes: [{ command: testCommand("test/value.test.js") }] };
  p.trust = path.join(p.main, ".git", "trickster");
  seed(p);
  put(p.main, "value.js", "module.exports = 0;\n");
  put(p.main, "obsolete.txt", "remove this file\n");
  if (ready) put(p.main, "docs/specs/value.md", require("./spec-ready").specText(1, { at: p.git("rev-parse", "HEAD").trim().slice(0, 9) }));
  put(p.main, ".gitattributes", "value.js text eol=lf\n");
  if (extra.state) put(p.main, ".gitignore", `.trickster/\n${extra.state.dir}/\n`);
  p.git("add", "-A"); p.git("commit", "-qm", "baseline");
  p.git("branch", "feature/a-1-value");
  p.store = require("../../scripts/story/store").openStore(p.main);
  p.store.setClone("a");
  p.store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Value <script>x</script>", kind: "feature" }));
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: p.git("rev-parse", "HEAD").trim(), failing: 1 } });
  require("../../scripts/story/cards").saveCard(p.store.dir, 1, CARD);
  const jobs = path.join(p.dir, "jobs é");
  const raw = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json")));
  raw.codex.worktreeRoot = jobs;
  put(p.main, "trickster.config.json", JSON.stringify(raw));
  p.git("add", "-A"); p.git("commit", "-qm", "job configuration");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  p.bin = path.join(p.dir, "fake bin");
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const args = process.argv.slice(2);
let input = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', x => input += x);
process.stdin.on('end', () => {
 fs.writeFileSync('.trickster/capture.json', JSON.stringify({args, input, secret: process.env.PHASE7_SECRET, token: process.env.GITHUB_TOKEN}));
 if (${JSON.stringify(mode)} === 'red') { process.exitCode = 7; return; }
 fs.mkdirSync('test', {recursive:true});
 fs.writeFileSync('test/value.test.js', "require('node:assert/strict').equal(require('../value'), 42);\\n");
 const git = (...a) => execFileSync('git', ['-c','core.autocrlf=false', ...a], {encoding:'utf8'});
 if (${JSON.stringify(mode)} === 'patches') {
  git('add','-N','test/value.test.js');
  fs.writeFileSync('.trickster/tests-first.patch',git('diff','--binary','HEAD'));
 }
 fs.writeFileSync('value.js', ${JSON.stringify(mode)} === 'dirty' ? 'module.exports = 42;\\r\\n' : 'module.exports = 42;\\n');
 fs.writeFileSync('new.bin', Buffer.from([0,1,255,13,10]));
 fs.rmSync('obsolete.txt', {force:true});
 if (${JSON.stringify(mode)} === 'patches') fs.writeFileSync('.trickster/implementation.patch',git('diff','--binary','HEAD','--','value.js','obsolete.txt'));
 fs.writeFileSync(args[args.indexOf('-o')+1], 'DONE 1/1 <script>report</script>');
});\n`);
  // A node script on PATH, including on Windows; the resolver must use an argument array, never a shell.
  if (process.platform !== "win32") fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  p.env = { ...process.env, PATH: `${p.bin}${path.delimiter}${process.env.PATH || process.env.Path}`, PHASE7_SECRET: "hidden", GITHUB_TOKEN: "hidden" };
  p.run = (args, timeout = 120000) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), "codex", ...args], {
    cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true, shell: false, timeout,
  });
  return p;
}

module.exports = { fixture, testCommand, CARD };
