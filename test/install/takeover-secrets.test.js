// Journey takeover-secrets (#1212): a secret is never printed, one in a file setup writes stops the run, and a hostile
// title is one clean cell, one story and a code span, never a command.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const K = require("../helpers/takeover");

const T = { timeout: 120000 };
const LONG = { timeout: 600000 };
const TOKEN = ["gh", "p_", "A1b2C3d4E5".repeat(4)].join(""); // assembled: this file holds no token
test.after(K.dispose);

const MCP = JSON.stringify({ mcpServers: { "tickets-server": { command: "node", env: { API_TOKEN: TOKEN } } } });
const settingsWith = JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: `node .claude/hooks/block-main.js ${TOKEN}` }] }] } }, null, 2);

function everyForm(p) {
  const file = path.join(p.dir, "plan é.json");
  fs.writeFileSync(file, JSON.stringify({ at: K.AT, parts: [], items: [], broken: [] }));
  return [[], ["--json"], ["--plan", file], ["--check"]].map((args) => p.audit(...args).text).join("\n");
}

test("a token in CLAUDE.md, a hook's command, an MCP env and a pull request title is in no output of any form", LONG, (t) => {
  const p = K.grown(t, { files: { "CLAUDE.md": `# Shop\n\nkey ${TOKEN}\n`, ".claude/settings.json": settingsWith, ".mcp.json": MCP }, prs: [K.pull(1, `use ${TOKEN}`)] });
  const out = everyForm(p);
  assert.match(out, /CLAUDE\.md:3: github-token/);
  assert.ok(!out.includes(TOKEN));
});

test("a token outside the files setup writes: the table is printed, the file is yours and the token is nowhere", LONG, (t) => {
  const p = K.grown(t, { files: { ".mcp.json": MCP, "scripts/sync.sh": `#!/bin/sh\n\n\nTOKEN=${TOKEN}\n` }, prs: [K.pull(1, `use ${TOKEN}`)] });
  const out = everyForm(p);
  assert.ok(!out.includes(TOKEN));
  const table = p.audit();
  assert.equal(table.status, 0, table.text);
  assert.match(table.text, /api-tester/);
  assert.match(table.stdout, /^.*scripts\/sync\.sh.*yours.*$/m);
  assert.match(table.text, /scripts\/sync\.sh:4/);
});

for (const [file, text] of [["CLAUDE.md", `# Shop\nkey ${TOKEN}\n`], [".claude/settings.json", settingsWith]]) {
  test(`a key in ${file} stops the audit before the table and names the place`, T, (t) => {
    const p = K.grown(t, { files: { [file]: text } });
    const run = p.audit();
    assert.ok(run.text.includes(`${file}:`), run.text);
    assert.match(run.text, /github-token/);
    assert.doesNotMatch(run.text, /api-tester/, "no table");
  });
}

test("a false hit marked trickster: allow-secret in CLAUDE.md goes on to the table", T, (t) => {
  const p = K.grown(t, { files: { "CLAUDE.md": `# Shop\nsample ${TOKEN} <!-- -- trickster: allow-secret -->\n` } });
  const run = p.audit();
  assert.equal(run.status, 0, run.text);
  assert.match(run.text, /api-tester/);
});

const HOSTILE = ["a | b", "'; x", "$(node .claude/hooks/format.js)", "fixes #12", "ping @name", "red\u001b[31m\u0007alert", `long ${"x".repeat(5000)}`];

test("hostile titles are one clean cell each, one story each, nothing runs, and the printed table holds them as code", LONG, (t) => {
  const p = K.grown(t, { prs: HOSTILE.map((title, at) => K.pull(at + 1, title)) });
  const table = p.audit();
  assert.equal(table.status, 0, table.text);
  assert.doesNotMatch(table.stdout, /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/, "no control character");
  assert.doesNotMatch(table.stdout, /x{201}/, "200 characters at most");
  assert.ok(table.stdout.includes("a \\| b"), table.stdout);

  const found = K.parts(p);
  const file = path.join(p.dir, "plan é.json");
  fs.writeFileSync(file, JSON.stringify(K.planFor(p, found)));
  const shown = p.audit("--plan", file);
  assert.equal(shown.status, 0, shown.text);
  for (const word of ["fixes #12", "@name"]) {
    assert.ok(shown.stdout.includes(word), `${word} in the table`);
    assert.ok(!shown.stdout.replace(/`[^`\n]*`/g, "").includes(word), `${word} only inside a code span:\n${shown.stdout}`);
  }

  K.startBranch(p, {});
  p.plan.items = HOSTILE.map((title, at) => ({ file: "docs/plan.md", lines: `${at + 1}-${at + 1}`, title }));
  p.savePlan();
  assert.equal(p.cli(["story", "clone", "a"]).status, 0);
  const made = p.audit("--stories");
  assert.equal(made.status, 0, made.text);
  const titles = require("../../scripts/story/store").openStore(p.main).read().items.map((one) => one.title);
  assert.equal(titles.length, HOSTILE.length);
  for (const word of ["'; x", "$(node .claude/hooks/format.js)", "fixes #12"]) assert.ok(titles.includes(word), `${word} kept as words: ${titles}`);
  assert.ok(titles.every((title) => title.length <= 120));
  assert.equal(fs.existsSync(path.join(p.dir, "ran.log")), false, "no title ran");
});

test("audit --json names the docs it could not scan: UTF-16 and a tracked link", T, (t) => {
  const p = K.grown(t);
  K.put(p.main, "docs/wide.md", Buffer.from(`\uFEFFkey ${TOKEN}\n`, "utf16le"));
  K.put(p.main, "docs/linked.md", "../CLAUDE.md");
  p.git("add", "docs/wide.md", "docs/linked.md");
  const blob = p.git("rev-parse", ":docs/linked.md").trim();
  p.git("update-index", "--cacheinfo", `120000,${blob},docs/linked.md`);
  const run = p.audit("--json");
  assert.deepEqual(JSON.parse(run.stdout).unscanned, ["docs/linked.md", "docs/wide.md"], run.text);
});
