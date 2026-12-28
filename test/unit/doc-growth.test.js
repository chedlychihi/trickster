// #910 (docs/specs/docs-size-check.md, Test plan): docs stop growing. Choices of this test (the spec leaves them open):
// the entry is `docGrowth(root, { base })` of scripts/checks/doc-growth.js -> `{ ok, lines }` (lines = what the check
// prints: refusals, warnings or the one "did not run" line; ok is false only for a block profile with a refusal);
// it reads trickster.config.json itself. The size in a refusal is any number in KB; the base is named `main`.
// Fixtures: origin/main is made with update-ref (no remote); the branch is committed, never left dirty.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, minimalConfig, projectTemplate, gitIn } = require("../helpers/project");

const KB = 1024;
const cfg = (extra = {}) => minimalConfig({ project: { name: "x", owner: "t", brief: "A shop." }, branches: { base: "main" }, ...extra });
const template = projectTemplate({ config: cfg() });
test.after(() => { template.check(); template.dispose(); });
const grow = () => require(path.join(ROOT, "scripts", "checks", "doc-growth.js"));
/** exactly n ASCII bytes */
const text = (n, mark = "x") => { const full = `${mark.repeat(19)}\n`.repeat(Math.floor(n / 20)); return full + mark.repeat(n - full.length); };
const tail = (critique = 4000) => `\n## Critique\n${text(critique, "c")}\nOwner: agreed 12-12 values abc\n\n## Status\nagreed 12-12\n`;

/** a fixture: `base` files committed and taken as origin/main, then `branch` files (null = removed, `moves` = git mv pairs) committed */
function repo(t, { base = {}, branch = {}, moves = [], config } = {}) {
  const p = template.copy(t), wt = p.wt, g = (...args) => gitIn(wt, ...args);
  const put = (files) => {
    for (const [file, data] of Object.entries(files)) {
      const full = path.join(wt, file);
      if (data === null) { fs.rmSync(full, { force: true }); continue; }
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
    }
  };
  if (config) fs.writeFileSync(path.join(wt, "trickster.config.json"), config);
  put({ "notes.txt": "one\n", ...base });
  g("add", "-A"); g("commit", "-q", "-m", "base");
  g("update-ref", "refs/remotes/origin/main", "HEAD");
  for (const [from, to] of moves) { fs.mkdirSync(path.dirname(path.join(wt, to)), { recursive: true }); g("mv", from, to); }
  put(branch);
  g("add", "-A"); g("commit", "-q", "--allow-empty", "-m", "branch");
  return { wt, g, put, run: () => grow().docGrowth(wt, { base: "main" }) };
}
const refused = (r) => { assert.equal(r.ok, false, `refused, said: ${r.lines.join(" | ")}`); return r.lines.join("\n"); };
const quiet = (r) => { assert.equal(r.ok, true); assert.deepEqual(r.lines, []); };

test("says nothing about a short new doc", { timeout: 120000 }, (t) => {
  quiet(repo(t, { branch: { "docs/specs/a.md": text(2 * KB) }, base: { "docs/specs/b.md": "# b\n" } }).run());
});

test("refuses a long spec made 401 bytes longer, with the size, the limit and the growth", { timeout: 120000 }, (t) => {
  const out = refused(repo(t, { base: { "docs/specs/long.md": text(16000) }, branch: { "docs/specs/long.md": text(16401) } }).run());
  assert.match(out, /^docs\/specs\/long\.md: [\d.]+ KB, limit 15 KB, [\d.]+ KB longer than on (origin\/)?main: shorten it or move a part to its own file$/m);
});

test("passes a long spec that got shorter, changed in place or 400 bytes longer", { timeout: 120000 }, (t) => {
  const base = { "docs/specs/a.md": text(16000), "docs/specs/b.md": text(16000), "docs/specs/c.md": text(16000) };
  quiet(repo(t, { base, branch: { "docs/specs/a.md": text(15500), "docs/specs/b.md": text(16000, "y"), "docs/specs/c.md": text(16400) } }).run());
});

test("says nothing when the local main is old and main's own growth came in by a merge", { timeout: 120000 }, (t) => {
  const r = repo(t, { base: { "docs/specs/long.md": text(16000) } });
  r.g("switch", "-q", "-c", "side"); r.put({ "docs/specs/long.md": text(18000) });
  r.g("commit", "-q", "-am", "main grows it"); r.g("update-ref", "refs/remotes/origin/main", "HEAD");
  r.g("switch", "-q", "feature/x"); r.put({ "notes.txt": "two\n" }); r.g("commit", "-q", "-am", "own work");
  r.g("merge", "-q", "--no-edit", "side");
  quiet(r.run());
});

test("passes a long spec that gets critique, owner and status lines", { timeout: 120000 }, (t) => {
  const body = text(15200);
  quiet(repo(t, { base: { "docs/specs/long.md": body }, branch: { "docs/specs/long.md": body + tail() } }).run());
});

test("measures the base without its critique, status and owner line too", { timeout: 120000 }, (t) => {
  const out = refused(repo(t, { base: { "docs/specs/long.md": text(14800) + tail(4000) }, branch: { "docs/specs/long.md": text(15800) } }).run());
  assert.match(out, /docs\/specs\/long\.md/);
});

test("refuses a new spec over the limit", { timeout: 120000 }, (t) => {
  assert.match(refused(repo(t, { base: { "docs/specs/b.md": "# b\n" }, branch: { "docs/specs/new.md": text(15 * KB + 1) } }).run()), /docs\/specs\/new\.md/);
});

test("passes a long spec that was moved and not made longer", { timeout: 120000 }, (t) => {
  quiet(repo(t, { base: { "docs/specs/old.md": text(16000) }, moves: [["docs/specs/old.md", "docs/specs/new.md"]] }).run());
});

test("refuses a moved long spec that grew by more than 400 bytes", { timeout: 120000 }, (t) => {
  const r = repo(t, { base: { "docs/specs/old.md": text(16000) }, moves: [["docs/specs/old.md", "docs/specs/new.md"]], branch: { "docs/specs/new.md": text(16500) } });
  assert.match(refused(r.run()), /docs\/specs\/new\.md/);
});

test("says nothing about a long spec the branch did not touch", { timeout: 120000 }, (t) => {
  quiet(repo(t, { base: { "docs/specs/long.md": text(20 * KB) }, branch: { "notes.txt": "two\n" } }).run());
});

test("counts a Windows line end as one byte", { timeout: 120000 }, (t) => {
  const lf = "abcdefgh\n".repeat(1800); // 16200 bytes; CRLF would add 1800
  quiet(repo(t, { base: { "docs/specs/long.md": lf }, branch: { "docs/specs/long.md": lf.replace(/\n/g, "\r\n") } }).run());
});

test("names a file with a space and an accent as it is", { timeout: 120000 }, (t) => {
  const name = "docs/specs/été spec.md";
  assert.ok(refused(repo(t, { base: { [name]: text(16000) }, branch: { [name]: text(16401) } }).run()).includes(`${name}: `));
});

test("judges each kind by its limit: a new doc one byte over is refused, at the limit passes", { timeout: 120000 }, (t) => {
  const kinds = { "docs/rules/r.md": 6, "skills/s/SKILL.md": 6, "agents/a.md": 6, "docs/specs/s.md": 15, "docs/guides/g.md": 15 };
  const config = cfg({ docs: { homes: ["docs", "skills", "agents"] } });
  const sized = (more) => Object.fromEntries(Object.entries(kinds).map(([file, kb]) => [file, text(kb * KB + more)]));
  const lines = refused(repo(t, { config, base: { "docs/specs/b.md": "# b\n" }, branch: sized(1) }).run());
  for (const file of Object.keys(kinds)) assert.ok(lines.includes(`${file}: `), `${file} refused`);
  quiet(repo(t, { config, base: { "docs/specs/b.md": "# b\n" }, branch: sized(0) }).run());
});

test("keeps CLAUDE.md at 8 KB", { timeout: 120000 }, (t) => {
  assert.match(refused(repo(t, { base: { "CLAUDE.md": text(7000) }, branch: { "CLAUDE.md": text(8 * KB + 1) } }).run()), /CLAUDE\.md: /);
});

test("does not judge the changelog, docs/changes or a test folder", { timeout: 120000 }, (t) => {
  quiet(repo(t, {
    base: { "docs/specs/b.md": "# b\n", "CHANGELOG.md": text(20 * KB) },
    branch: { "CHANGELOG.md": text(30 * KB), "docs/changes/f.md": text(20 * KB), "test/fixtures/big.md": text(20 * KB) },
  }).run());
});

test("refuses a new doc in a folder without docs and names the places", { timeout: 120000 }, (t) => {
  const out = refused(repo(t, { base: { "docs/specs/a.md": "# a\n", "docs/rules/r.md": "# r\n" }, branch: { "stuff/new.md": "# n\n" } }).run());
  assert.match(out, /stuff\/new\.md/);
  assert.match(out, /docs\/specs/);
});

test("with docs.homes only those folders count", { timeout: 120000 }, (t) => {
  const config = cfg({ docs: { homes: ["guides"] } });
  const base = { "docs/specs/a.md": "# a\n" };
  assert.match(refused(repo(t, { config, base, branch: { "docs/specs/n.md": "# n\n" } }).run()), /docs\/specs\/n\.md/);
  quiet(repo(t, { config, base, branch: { "guides/deep/n.md": "# n\n" } }).run());
});

test("passes a new skill's folder under a home named skills", { timeout: 120000 }, (t) => {
  const config = cfg({ docs: { homes: ["skills", "docs/specs"] } });
  quiet(repo(t, { config, base: { "skills/old/SKILL.md": "# o\n" }, branch: { "skills/fresh/SKILL.md": "# f\n", "skills/fresh/notes/more.md": "# m\n" } }).run());
});

test("with docs.homes set, a new area rule and a new own agent still pass", { timeout: 120000 }, (t) => {
  const config = cfg({ docs: { homes: ["guides"] } });
  quiet(repo(t, { config, base: { "guides/a.md": "# a\n" }, branch: { ".claude/rules/cart.md": "# cart\n", ".claude/agents/shopper.md": "# s\n" } }).run());
});

test("passes a README anywhere",{ timeout: 120000 }, (t) => {
  quiet(repo(t, { base: { "docs/specs/a.md": "# a\n" }, branch: { "odd/place/README.md": "# r\n" } }).run());
});

test("passes the first doc of a project without docs", { timeout: 120000 }, (t) => {
  quiet(repo(t, { branch: { "notes/first.md": "# first\n" } }).run());
});

test("warn prints the refusal and passes", { timeout: 120000 }, (t) => {
  const config = cfg({ work: { profiles: { normal: { docs: { growth: "warn" } } } } });
  const r = repo(t, { config, base: { "docs/specs/long.md": text(16000) }, branch: { "docs/specs/long.md": text(17000) } }).run();
  assert.equal(r.ok, true);
  assert.match(r.lines.join("\n"), /docs\/specs\/long\.md: [\d.]+ KB, limit 15 KB/);
});

test("off says nothing and passes", { timeout: 120000 }, (t) => {
  const config = cfg({ work: { profiles: { normal: { docs: { growth: "off" } } } } });
  quiet(repo(t, { config, base: { "docs/specs/long.md": text(16000) }, branch: { "docs/specs/long.md": text(17000) } }).run());
});

test("takes a limit from the profile's sizes", { timeout: 120000 }, (t) => {
  const config = cfg({ work: { profiles: { normal: { docs: { sizes: { spec: 20 } } } } } });
  quiet(repo(t, { config, base: { "docs/specs/long.md": text(16000) }, branch: { "docs/specs/long.md": text(17000) } }).run());
});

test("passes with one line naming the fetch when there is no merge base", { timeout: 120000 }, (t) => {
  const r = repo(t, { base: { "docs/specs/long.md": text(16000) } });
  r.g("switch", "-q", "--orphan", "lone"); r.put({ "docs/specs/long.md": text(17000) });
  r.g("add", "-A"); r.g("commit", "-q", "-m", "unrelated");
  const out = r.run();
  assert.equal(out.ok, true);
  assert.equal(out.lines.length, 1);
  assert.match(out.lines[0], /did not run/);
  assert.match(out.lines[0], /git fetch/);
});

test("the real cheap check goes red for a refusal", { timeout: 120000 }, (t) => {
  const r = repo(t, { base: { "docs/specs/long.md": text(16000) }, branch: { "docs/specs/long.md": text(17000) } });
  const { cheapGates } = require(path.join(ROOT, "scripts", "checks", "cheap-gates.js"));
  const { loadConfig } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  const errors = [], real = console.error;
  console.error = (...args) => errors.push(args.join(" "));
  try { assert.equal(cheapGates({ root: r.wt, config: loadConfig(r.wt), branch: "feature/x" }, ["docs/specs/long.md"], { base: "main" }), false); }
  finally { console.error = real; }
  assert.match(errors.join("\n"), /docs\/specs\/long\.md: [\d.]+ KB, limit 15 KB/);
});
