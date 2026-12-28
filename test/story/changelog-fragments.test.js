// #668 changelog fragments (docs/features/install-and-update.md, Test plan 1-8). Interfaces the tests fix:
//   scripts/story/changelog.js: join(root, { version, config, out, err }) -> exit code; out/err are line writers
//     (functions taking one string); config is a loaded config (withDefaults), its changelog.fragments the folder
//   trickster changelog join [--version <text>]; scripts/story/cloud.js: statusOnly(file, folder); config key changelog.fragments
// Temp git repos (spaces, non-ASCII), real git with a fixed author; nothing outlives its call.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, minimalConfig } = require("../helpers/project");
const { join, cfg, g, repo, snap, ENV, INTRO, BASE } = require("../helpers/changelog-repo");

test("1. fragments land newest commit first under the first heading, above older entries, below the intro; files go, README stays", (t) => {
  const r = repo(t);
  r.add({ [r.d("3-zeta.md")]: "Zeta entry (#3).\n" }, "first");
  r.add({ [r.d("1-alpha.md")]: "Alpha entry (#1) ü.\n\nSecond paragraph.\n" }, "second");
  r.add({ [r.d("2-mid.md")]: "Mid entry (#2).\n" }, "third");
  const done = r.run(cfg());
  assert.equal(done.code, 0, done.text);
  assert.equal(r.read(), `${INTRO}## 0.1.0\n\nMid entry (#2).\n\nAlpha entry (#1) ü.\n\nSecond paragraph.\n\nZeta entry (#3).\n\nEarlier entry.\n`);
  assert.deepEqual(fs.readdirSync(path.join(r.root, "docs", "changes")), ["README.md"]);
  for (const name of ["3-zeta.md", "1-alpha.md", "2-mid.md"]) assert.ok(done.text.includes(name), `a line names ${name}`);
  assert.match(done.text, /3/);
});

test("1b. a CRLF CHANGELOG.md with LF fragments (one with a BOM) ends all CRLF, trailing blank lines trimmed", (t) => {
  const r = repo(t, { changelog: BASE.replace(/\n/g, "\r\n") });
  r.add({ [r.d("1-a.md")]: "﻿One.\nSame paragraph.\n\n\n", [r.d("2-b.md")]: "Two.\n" }, "both");
  assert.equal(r.run(cfg()).code, 0);
  const text = r.read();
  assert.ok(!/(^|[^\r])\n/.test(text), "no bare LF is left");
  assert.equal(text.replace(/\r\n/g, "\n"), `${INTRO}## 0.1.0\n\nOne.\nSame paragraph.\n\nTwo.\n\nEarlier entry.\n`);
  assert.ok(!text.includes("﻿"), "BOM dropped");
});

test("1c. two fragments added by one commit come out by file name, ascending", (t) => {
  const r = repo(t);
  r.add({ [r.d("4-b.md")]: "Bee.\n", [r.d("4-a.md")]: "Ay.\n" }, "both");
  assert.equal(r.run(cfg()).code, 0);
  assert.match(r.read(), /## 0\.1\.0\n\nAy\.\n\nBee\.\n\nEarlier entry\./);
});

test("2. --version with a new heading goes before the first heading and after the intro; the same text adds under it", (t) => {
  const r = repo(t);
  r.add({ [r.d("1-a.md")]: "New one.\n" }, "a");
  assert.equal(r.run(cfg(), "0.2.0").code, 0);
  assert.equal(r.read(), `${INTRO}## 0.2.0\n\nNew one.\n\n## 0.1.0\n\nEarlier entry.\n`);
  const s = repo(t);
  s.add({ [s.d("1-a.md")]: "Under it.\n" }, "a");
  assert.equal(s.run(cfg(), "0.1.0").code, 0);
  assert.equal(s.read(), `${INTRO}## 0.1.0\n\nUnder it.\n\nEarlier entry.\n`);
});

test("2b. trickster changelog join --version works through the CLI and prints one line per fragment and the count", (t) => {
  const r = repo(t);
  r.add({ "trickster.config.json": minimalConfig(), [r.d("7-cli.md")]: "By CLI.\n" }, "cli");
  const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "changelog", "join", "--version", "0.3.0"], { cwd: r.root, env: ENV, encoding: "utf8", windowsHide: true });
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /7-cli\.md/);
  assert.match(r.read(), /## 0\.3\.0\n\nBy CLI\.\n\n## 0\.1\.0/);
});

test("3. each refusal names its cause and leaves the tree unchanged", (t) => {
  const cases = [
    ["no CHANGELOG.md", { changelog: null }, (r) => r.add({ [r.d("1-a.md")]: "x\n" }, "a"), /CHANGELOG\.md/],
    ["not UTF-8 text", {}, (r) => r.add({ [r.d("1-a.md")]: Buffer.from([0xc3, 0x28, 0x0a]) }, "a"), /1-a\.md.*UTF-8|UTF-8.*1-a\.md/is],
    ["a # heading line", {}, (r) => r.add({ [r.d("1-a.md")]: "Text.\n# Title\n" }, "a"), /1-a\.md.*heading|heading.*1-a\.md/is],
    ["over 40 lines", {}, (r) => r.add({ [r.d("1-a.md")]: `${"line\n".repeat(41)}` }, "a"), /1-a\.md.*40|40.*1-a\.md/is],
    ["uncommitted CHANGELOG.md", {}, (r) => { r.add({ [r.d("1-a.md")]: "x\n" }, "a"); r.write("CHANGELOG.md", `${BASE}edit\n`); }, /CHANGELOG\.md/],
    ["an uncommitted fragment", {}, (r) => { r.write(r.d("1-a.md"), "x\n"); }, /1-a\.md|uncommitted/i],
  ];
  for (const [label, options, arrange, message] of cases) {
    const r = repo(t, options);
    arrange(r);
    const before = snap(r.root);
    const done = r.run(cfg());
    assert.notEqual(done.code, 0, `${label}: refused (${done.text})`);
    assert.match(done.text, message, label);
    assert.equal(snap(r.root), before, `${label}: tree unchanged`);
  }
});

test("3b. a fragment that is a link is refused, naming it (skipped where the OS refuses links)", (t) => {
  const r = repo(t);
  r.add({ "real.txt": "x\n" }, "real");
  try { fs.symlinkSync(path.join(r.root, "real.txt"), path.join(r.root, r.d("1-a.md"))); } catch { t.skip("this OS refuses file links here"); return; }
  g(r.root, "add", "-A"); g(r.root, "commit", "-q", "-m", "link");
  const done = r.run(cfg());
  assert.notEqual(done.code, 0);
  assert.match(done.text, /1-a\.md/);
});

test("3c. a 40-line CRLF fragment is accepted: a CRLF counts as one line end", (t) => {
  const r = repo(t);
  r.add({ [r.d("1-a.md")]: "line\r\n".repeat(40) }, "a");
  assert.equal(r.run(cfg()).code, 0, r.err.join("\n"));
});

test("4. no fragments: the message, exit 0, nothing changed", (t) => {
  const r = repo(t);
  const before = snap(r.root);
  const done = r.run(cfg());
  assert.equal(done.code, 0);
  assert.match(done.text, /No fragments to join/);
  assert.equal(snap(r.root), before);
});
