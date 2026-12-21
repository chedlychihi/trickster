// A local trickster repository with version tags: what `trickster update --source <folder>` fetches in the tests, so
// no test touches the network. Tag v<PIN> holds this package; `next` adds tag v<NEXT>: a later version whose config
// format is 2 (dashboard.port renamed dashboard.listenPort), with the given migrations file, a changed rule and a
// changed core skill (the override warning).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, PIN, copyTree, gitIn } = require("./project");

const NEXT = PIN.replace(/^(\d+)\.(\d+)\..*$/, (_, major, minor) => `${major}.${Number(minor) + 1}.0`);
const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"];
// the config format this package reads; the next version's fixture is one past it (story management moved it to 2)
const FORMAT_NOW = Number(/const FORMAT = (\d+);/.exec(fs.readFileSync(path.join(ROOT, "scripts", "lib", "config.js"), "utf8"))[1]);
const RULE_LINE = `New in trickster ${NEXT}: specs name their screens.`;

// The migration N+1 ships: the config key renamed with a notice, a state file renamed
const MIGRATION = `const fs = require("node:fs");
const path = require("node:path");
const MIGRATIONS = [{
  to: ${FORMAT_NOW + 1},
  notice: "dashboard.port is now dashboard.listenPort",
  config: (raw) => { if (raw.dashboard && raw.dashboard.port !== undefined) { raw.dashboard.listenPort = raw.dashboard.port; delete raw.dashboard.port; } return raw; },
  state: (dir) => { const from = path.join(dir, "seen-users.json"); if (fs.existsSync(from)) fs.renameSync(from, path.join(dir, "users-seen.json")); },
}];
module.exports = { MIGRATIONS, REPAIRS: [] };
`;
// The same, throwing after it has renamed the state file (halfway)
const THROWING = MIGRATION.replace(`path.join(dir, "users-seen.json")); },`, `path.join(dir, "users-seen.json")); throw new Error("migration 2 broke halfway"); },`);

/** text with every `from` replaced; throws when one is not there (the fixture must not drift from the code) */
function patch(file, pairs) {
  let text = fs.readFileSync(file, "utf8");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`fixture patch: ${from} not in ${file}`);
    text = text.split(from).join(to);
  }
  fs.writeFileSync(file, text);
}

function makeNext(dir, migrations) {
  for (const file of ["package.json", path.join(".claude-plugin", "plugin.json")]) patch(path.join(dir, file), [[`"version": "${PIN}"`, `"version": "${NEXT}"`]]);
  patch(path.join(dir, "scripts", "lib", "config.js"), [
    [`const FORMAT = ${FORMAT_NOW};`, `const FORMAT = ${FORMAT_NOW + 1};`],
    ["dashboard: obj({ port: { type: \"nullable\", item: int(1, 65535) },", "dashboard: obj({ listenPort: { type: \"nullable\", item: int(1, 65535) },"],
    ["dashboard: { port: null }", "dashboard: { listenPort: null }"],
  ]);
  fs.writeFileSync(path.join(dir, "scripts", "lib", "migrations.js"), migrations);
  fs.appendFileSync(path.join(dir, "rules", "feature-spec.md"), `\n${RULE_LINE}\n`);
  fs.appendFileSync(path.join(dir, "skills", "hotfix", "SKILL.md"), `\nA hotfix names its live commit (${NEXT}).\n`);
}

/** { dir, git, commitOf(tag), cleanup }: tag v<PIN>, and with `next` (a migrations file) tag v<NEXT> checked out */
function sourceRepo(t, { next, change } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-source é "));
  const cleanup = () => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };
  if (t) t.after(cleanup);
  for (const part of PARTS) copyTree(path.join(ROOT, part), path.join(dir, part));
  if (change) change(dir); // tag v<PIN> made to differ from the running package (the plugin copy)
  const git = (...args) => gitIn(dir, ...args);
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  git("config", "commit.gpgsign", "false");
  git("add", "-A");
  git("commit", "-q", "-m", `trickster ${PIN}`);
  git("tag", "-a", `v${PIN}`, "-m", `v${PIN}`);
  if (next) {
    makeNext(dir, next);
    git("add", "-A");
    git("commit", "-q", "-m", `trickster ${NEXT}`);
    git("tag", "-a", `v${NEXT}`, "-m", `v${NEXT}`);
  }
  const commitOf = (tag) => git("rev-parse", `${tag}^{commit}`).trim();
  return { dir, git, commitOf, cleanup };
}

module.exports = { sourceRepo, NEXT, MIGRATION, THROWING, RULE_LINE };
