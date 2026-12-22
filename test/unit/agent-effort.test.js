"use strict";
// #361: every agent names its own model and effort, so none inherits the session's (xhigh when orchestrating).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "..", "agents");
const front = (file) => {
  const text = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  return Object.fromEntries((m ? m[1] : "").split("\n").map((l) => /^(\w+):\s*(.*)$/.exec(l)).filter(Boolean).map((x) => [x[1], x[2].trim()]));
};

test("every agent file names a model and an effort below xhigh", { timeout: 10000 }, () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));
  assert.ok(files.length > 5);
  for (const f of files) {
    const fm = front(f);
    assert.match(fm.model || "", /^(haiku|sonnet|opus)$/, `${f}: model`);
    assert.match(fm.effort || "", /^(low|medium|high)$/, `${f}: effort`);
  }
});

test("owner's efforts (29-11): builder medium, docs-checker and retro low, only security-reviewer high", { timeout: 10000 }, () => {
  const want = { builder: "medium", "spec-reviewer": "medium", "ci-fixer": "medium", "docs-checker": "low", retro: "low", "security-reviewer": "high" };
  for (const [name, effort] of Object.entries(want)) assert.strictEqual(front(`${name}.md`).effort, effort, name);
  const high = fs.readdirSync(dir).filter((f) => f.endsWith(".md") && front(f).effort === "high");
  assert.deepStrictEqual(high, ["security-reviewer.md"]);
});
