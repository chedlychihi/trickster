// Story #379 (docs/specs/switch-part-e.md): `doctor --audit` counts code smells (silent-catch, import-cycle,
// window-child, duplicate-key) against the codeSmells ratchet, and the docs hygiene findings (dead-path, agent-prompt,
// no-header). Each case is a throwaway project; the CLI runs from it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const HEAD = "// a fixture script\n";

function audited(t, files, { scanRoots = ["src"] } = {}) {
  const p = project(t, { config: minimalConfig({ runtime: { scanRoots } }) });
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true });
    fs.writeFileSync(path.join(p.main, name), text);
  };
  for (const [name, text] of Object.entries(files)) put(name, text);
  const run = (...args) => spawnSync(process.execPath, [CLI, "doctor", "--audit", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  return { p, put, run };
}
const flagged = (out, file, kind) => new RegExp(`${file.replace(/[./]/g, "\\$&")}[^\\n]*${kind}`).test(out);

test("silent-catch: an empty catch, a comment-only catch and .catch(() => {}) are counted; a catch with a statement is not", (t) => {
  const { run } = audited(t, {
    "src/bad.js": `${HEAD}try { a(); } catch {}\ntry { b(); } catch (error) { /* ignore */ }\nwork().catch(() => {});\n`,
    "src/ok.js": `${HEAD}try { a(); } catch (error) { console.error(error.message); }\ntry { b(); } catch { return null; }\n`,
  });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "src/bad.js", "silent-catch"), out.stdout);
  assert.match(out.stdout, /src\/bad\.js: 3 silent-catch, baseline 0/);
  assert.ok(!flagged(out.stdout, "src/ok.js", "silent-catch"), out.stdout);
});

test("import-cycle: two files requiring each other are one cycle; a one-way require is none", (t) => {
  const { run } = audited(t, {
    "src/a.js": `${HEAD}const b = require("../b");\n`, "src/b.js": `${HEAD}const a = require("../a.js");\n`,
    "src/c.js": `${HEAD}const a = require("../a");\n`,
  });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stdout, /src\/a\.js: 1 import-cycle/);
  assert.ok(!flagged(out.stdout, "src/c.js", "import-cycle"), out.stdout);
});

test("window-child: a child process call without windowsHide is counted; one with windowsHide: true is not", (t) => {
  const { run } = audited(t, {
    "src/shown.js": `${HEAD}const cp = require("node:child_process");\ncp.spawn("git", ["status"]);\ncp.execFileSync("git", ["log"], { encoding: "utf8" });\n`,
    "src/hidden.js": `${HEAD}const cp = require("node:child_process");\ncp.spawn("git", ["status"], { windowsHide: true });\n`,
  });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stdout, /src\/shown\.js: 2 window-child/);
  assert.ok(!flagged(out.stdout, "src/hidden.js", "window-child"), out.stdout);
});

test("duplicate-key: a key twice in one JSON object is counted; the same key in two objects is not", (t) => {
  const { run } = audited(t, {
    "src/twice.json": '{ "a": 1, "b": 2, "a": 3 }\n',
    "src/apart.json": '{ "one": { "a": 1 }, "two": { "a": 2 } }\n',
  });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stdout, /src\/twice\.json: 1 duplicate-key/);
  assert.ok(!flagged(out.stdout, "src/apart.json", "duplicate-key"), out.stdout);
});

test("ratchet: --update-baseline records the smells; one more fails; lowered, adding it back fails", (t) => {
  const { put, run } = audited(t, { "src/a.js": `${HEAD}try { a(); } catch {}\n` });
  assert.equal(run().status, 1);
  assert.equal(run("--update-baseline").status, 0);
  assert.equal(run().status, 0, "at its baseline");
  put("src/a.js", `${HEAD}try { a(); } catch {}\ntry { b(); } catch {}\n`);
  const raised = run();
  assert.equal(raised.status, 1, raised.stdout);
  assert.match(raised.stdout, /src\/a\.js: 2 silent-catch, baseline 1/);
  put("src/a.js", `${HEAD}a();\n`);
  assert.equal(run("--update-baseline").status, 0);
  put("src/a.js", `${HEAD}try { a(); } catch {}\n`);
  const back = run();
  assert.equal(back.status, 1, back.stdout);
  assert.match(back.stdout, /src\/a\.js: 1 silent-catch, baseline 0/);
});

test("ratchet: --update-baseline never raises a recorded count; the raised file stays a finding", (t) => {
  const { p, put, run } = audited(t, { "src/a.js": `${HEAD}try { a(); } catch {}\n` });
  assert.equal(run("--update-baseline").status, 0);
  put("src/a.js", `${HEAD}try { a(); } catch {}\ntry { b(); } catch {}\n`);
  run("--update-baseline");
  const recorded = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster-baselines", "code-smells.json"), "utf8"));
  assert.equal(recorded["src/a.js:silent-catch"], 1);
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stdout, /src\/a\.js: 2 silent-catch, baseline 1/);
});

test("window-child: a parameter named exec is no child process call; a spawn taken from child_process is", (t) => {
  const { run } = audited(t, {
    "src/param.js": `${HEAD}function dir(root, { exec = (r) => r } = {}) { return exec(root); }\nmodule.exports = dir;\n`,
    "src/taken.js": `${HEAD}const { spawn } = require("node:child_process");\nspawn("git", ["status"]);\n`,
  });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stdout, /src\/taken\.js: 1 window-child/);
  assert.ok(!flagged(out.stdout, "src/param.js", "window-child"), out.stdout);
});

test("merge gate: judged by the base's baselines folder (none recorded there), a smell is a finding in its file", (t) => {
  const { p, run } = audited(t, { "src/a.js": `${HEAD}try { a(); } catch {}\n` });
  assert.equal(run("--update-baseline").status, 0);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "trickster base é ü "));
  t.after(() => { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const config = lib("lib", "config.js").withDefaults(JSON.parse(minimalConfig({ runtime: { scanRoots: ["src"] } })));
  const { findings } = lib("audit", "run.js").audit(p.main, config, { baselines: folder });
  assert.ok(findings.some((one) => one.file === "src/a.js" && /silent-catch/.test(one.text)), JSON.stringify(findings));
});

test("dead-path: a dead backticked path and a dead link are found; live, dot-folder, shorthand and docs/specs paths are not", (t) => {
  const { run } = audited(t, {
    "scripts/here.js": HEAD, "docs/other.md": "# other\n",
    "docs/guide.md": "Run `scripts/gone.js:1-9` and read [the guide](missing.md).\nAlso `scripts/here.js`, `.trickster/state.json`, `assets/look.css` and [other](other.md).\n",
    "README.md": "See `docs/nowhere.md`.\n",
    "docs/specs/plan.md": "Builds `scripts/planned.js`.\n",
  }, { scanRoots: [] });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "docs/guide.md", "dead-path[^\\n]*scripts/gone\\.js"), out.stdout);
  assert.ok(flagged(out.stdout, "docs/guide.md", "dead-path[^\\n]*missing\\.md"), out.stdout);
  assert.ok(flagged(out.stdout, "README.md", "dead-path[^\\n]*docs/nowhere\\.md"), out.stdout);
  for (const live of ["scripts/here.js", ".trickster/state.json", "assets/look.css", "other.md", "scripts/planned.js"])
    assert.doesNotMatch(out.stdout, new RegExp(`dead-path[^\\n]*${live.replace(/[./]/g, "\\$&")}`), live);
});

test("agent-prompt: 'You are' and a two-line 'Do not' block under docs/ are found; one 'Do not' line and skills/ are not", (t) => {
  const prompt = "You are the reviewer.\n\n- Do not push.\n- Do not merge.\n";
  const { run } = audited(t, {
    "docs/prompt.md": `# Notes\n\n${prompt}`, "docs/rule.md": "# Rule\n\nDo not commit on main.\n",
    "skills/x/SKILL.md": `# Skill\n\n${prompt}`, "agents/a.md": `# Agent\n\n${prompt}`,
  }, { scanRoots: [] });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stdout, /docs\/prompt\.md[^\n]*agent-prompt/);
  assert.equal(out.stdout.match(/docs\/prompt\.md[^\n]*agent-prompt/g).length, 2, "the 'You are' line and the 'Do not' block");
  for (const file of ["docs/rule.md", "skills/x/SKILL.md", "agents/a.md"]) assert.ok(!flagged(out.stdout, file, "agent-prompt"), file);
});

test("no-header: a script whose first line is not a comment is found; //, /* and #! + comment are not", (t) => {
  const { run } = audited(t, {
    "src/bare.js": "const x = 1;\n", "src/line.js": "// does x\nconst x = 1;\n",
    "src/block.js": "/* does x */\nconst x = 1;\n", "src/bin.js": "#!/usr/bin/env node\n// does x\nconst x = 1;\n",
  });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "src/bare.js", "no-header"), out.stdout);
  for (const file of ["src/line.js", "src/block.js", "src/bin.js"]) assert.ok(!flagged(out.stdout, file, "no-header"), file);
});

test("no-header: a blank first line before the comment is no header (the header is the first line)", (t) => {
  const { run } = audited(t, { "src/late.js": "\n// does x\nconst x = 1;\n" });
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "src/late.js", "no-header"), out.stdout);
});
