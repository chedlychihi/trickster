// Fixtures of the "updates without a chore PR" tests (docs/features/install-and-update.md): a stable-channel project in a
// temp folder with spaces and non-ASCII letters, release packages tagged in a temp repository (no network), the CLI of a
// package run as a child process.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT } = require("./project");
const { devPackage } = require("./dev-pin");

const FORMAT = Number(/const FORMAT = (\d+);/.exec(fs.readFileSync(path.join(ROOT, "scripts", "lib", "config.js"), "utf8"))[1]);
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const bytes = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const PR_LINE = /commit trickster\.config\.json/;

/** The CLI of package `pkg` in `cwd`; { status, stdout, stderr } */
const cli = (pkg, cwd, args, env = {}) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], {
  cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env },
});

/** A project of today's shape: an exact pin of a release (config format 1 keeps every migration in play) */
const pinned = (t, version = "0.1.4") => project(t, { config: minimalConfig({ trickster: version, channel: "release", branches: { base: "main" } }) });

/** A project of the new shape (config at the current format, state marked as migrated): channel and floor, no version */
function stable(t, extra = {}) {
  const p = project(t, { config: JSON.stringify({ version: FORMAT, channel: "stable", minVersion: "0.1.0", branches: { base: "main" }, ...extra }, null, 2) });
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "format.json"), JSON.stringify({ format: FORMAT, version: "0.1.4" }));
  p.config = path.join(p.wt, "trickster.config.json");
  p.settings = path.join(p.wt, ".claude", "settings.json");
  p.currentFile = path.join(p.main, ".trickster", "pkg", "current.json");
  return p;
}

/** Package `version` (a release) tagged in its own repository: it is the running plugin and the --source */
const release = (t, version) => devPackage(t, version);

module.exports = { FORMAT, read, bytes, PR_LINE, cli, pinned, stable, release, ROOT };
