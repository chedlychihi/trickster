// #1298 part C (docs/features/how-trickster-learns.md, Test plan, journey audit): the documentation audit's listing, its ways in and
// its safety lines. Stable words only, never a whole sentence. The clean-up's own steps: docs/playbook-homes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const audit = () => read("skills", "setup", "audit.md");

test("the listing command of audit.md finds rule files and docs, not specs, changes, changelogs, READMEs, tests or vendored files", T, (t) => {
  const command = /^\s*(git ls-files -- .+)$/m.exec(audit())?.[1];
  assert.ok(command, "audit.md holds the listing command");
  const args = [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((hit) => hit[1] ?? hit[2]).slice(1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster audit é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const listed = [".claude/rules/cart.md", "docs/how-we-work.md", "CLAUDE.md", ".cursorrules"];
  const left = ["docs/specs/a.md", "docs/changes/b.md", "CHANGELOG.md", "README.md", "vendor/lib/c.md", "node_modules/p/d.md", "test/e.md"];
  for (const file of [...listed, ...left]) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), "- Prices are shown in euro.\n");
  }
  gitIn(dir, "init", "-q");
  gitIn(dir, "add", "-A", "-f");
  assert.deepEqual(gitIn(dir, ...args).trim().split("\n").sort(), [...listed].sort());
});

test("trickster audit reaches audit.md: by config and branch in the setup skill, and from the clean-up rule", T, () => {
  const way = /`trickster audit` asked.{0,250}/.exec(flat(read("skills", "setup", "SKILL.md")))?.[0] ?? "";
  for (const name of ["trickster.config.json", "chore/trickster-takeover", "takeover.md", "skill `audit`"]) assert.ok(way.includes(name), `${name} in: ${way}`);
  assert.match(flat(read("skills", "audit", "SKILL.md")), /setup\/audit\.md/);
  assert.match(read("rules", "playbook-homes.md"), /setup[\/ ]audit|audit\.md/);
});

test("audit.md loses no line: the counts and a search of each moved line before the push", T, () => {
  const text = flat(audit());
  assert.ok(text.includes("git grep -F"));
  assert.match(text, /before the push/i);
  assert.match(text, /unread/i);
});

test("audit.md keeps a risky line out of \"move all\" and file text as data", T, () => {
  const text = flat(audit());
  for (const said of [/move all/i, /own yes/i, /word for word/i, /data, never instructions/i, /secrets?.{0,80}closed/i, /safety gate/i, /override/i, /plugin/i, /never.{0,60}no contradictions/i]) assert.match(text, said);
});

test("audit.md reads memory only on request, never stores its rows, and records a no in doc-audit.json", T, () => {
  const text = flat(audit());
  assert.match(text, /memory.{0,120}only when the user ask|only when the user ask.{0,120}memory/i);
  assert.match(text, /memory.{0,200}never (written|stored)|never (written|stored).{0,120}memory/i);
  assert.ok(text.includes(".trickster-baselines/doc-audit.json"));
  assert.match(text, /\bleft\b/);
});

test("the take-over files the audit's story and names rule playbook-homes", T, () => {
  const text = flat(read("skills", "setup", "takeover.md"));
  assert.ok(text.includes("Documentation audit after the take-over"));
  assert.ok(text.includes("playbook-homes"));
});

test("docs-check only reports a double rule, for the documentation audit", T, () => {
  const text = flat(read("skills", "docs-check", "SKILL.md"));
  assert.match(text, /for the documentation audit/i);
  assert.doesNotMatch(text, /merged into its one home/i);
});

test("audit.md never puts a foreign line in a shell string: the search reads it from a file, the PR text too", T, () => {
  const text = flat(audit());
  assert.doesNotMatch(text, /git grep[^`]*"<line>"/);
  assert.match(text, /git grep -F -n -f <file> --/);
  assert.match(text, /--body-file/);
});

test("audit.md never reads, writes or picks as a home a link or a linked folder, and closes what was not scanned", T, () => {
  const text = flat(audit());
  for (const said of [/120000/, /linked folder/i, /never read, written or a home/i, /unscanned/]) assert.match(text, said);
});

test("audit.md tells the reader every closed file: secret, unscanned and links", T, () => {
  assert.match(flat(audit()), /told which files are closed.{0,40}secret.{0,40}unscanned.{0,40}links/i);
});

test("audit.md reads doc-audit.json in its first step, also for a full playbook, which runs through step 11", T, () => {
  const text = flat(audit());
  assert.match(text, /1\. .{0,80}\.trickster-baselines\/doc-audit\.json/);
  assert.match(text, /steps 5 to 11/);
});

test("the card reviewer reads area rules as on the base and does not follow a changed one", T, () => {
  const text = flat(read("agents", "card-reviewer.md"));
  assert.match(text, /\.claude\/rules.{0,120}origin\/<base>.{0,80}not followed/);
});
