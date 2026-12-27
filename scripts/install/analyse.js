// What `trickster setup --detect` reads before Claude asks (spec Flow 1): the project's languages, its test commands (the proposed
// lanes), branches, whether it has a UI, Codex and the personal tools on this PC. Files, git refs and PATH only: no
// project command runs here. Tests: test/install/setup.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { claudeHome } = require("../lib/claude-home");

const UI_PACKAGES = ["react", "vue", "svelte", "next", "nuxt", "@angular/core", "solid-js", "preact", "astro", "vite"];
const LANGUAGES = [["package.json", "JavaScript"], ["pyproject.toml", "Python"], ["setup.py", "Python"], ["requirements.txt", "Python"],
  ["go.mod", "Go"], ["Cargo.toml", "Rust"], ["pom.xml", "Java"], ["build.gradle", "Java"]];

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8").trimStart()); } catch { return null; } }; // trimStart: a BOM
const gitText = (root, ...args) => { try { return execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
/** The tracked and untracked files git does not ignore */
const projectFiles = (root) => gitText(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0");
const depsOf = (pkg) => ({ ...pkg?.dependencies, ...pkg?.devDependencies });
const hasUiPackage = (pkg) => UI_PACKAGES.some((name) => depsOf(pkg)[name]);
const urlOf = (pkg) => depsOf(pkg).vite ? "http://localhost:5173" : "http://localhost:3000";

/** The file `name` runs as on this PATH (PATHEXT on Windows), or null */
function onPath(name, env = process.env) {
  // Windows: PATHEXT first (npm's sh shim `codex` sits beside `codex.cmd`), the bare name last (a node script)
  const exts = process.platform === "win32" ? [...String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean), ""] : [""];
  for (const dir of String(env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) if (fs.existsSync(path.join(dir, `${name}${ext.toLowerCase()}`))) return path.join(dir, `${name}${ext.toLowerCase()}`);
  }
  return null;
}

// npm init's `test` script always fails: not a test command
const realScript = (text) => Boolean(text) && !String(text).includes("no test specified");

/** The lanes proposed from the project's test commands: package.json `test` and `test:<x>` scripts, else pytest */
function proposeLanes(root, pkg, languages) {
  const files = ["src", "lib", "app", "test", "tests"].filter((dir) => fs.existsSync(path.join(root, dir))).map((dir) => `${dir}/**`);
  const covered = files.length ? files : ["**"];
  const lanes = [];
  for (const script of Object.keys(pkg?.scripts || {})) {
    if (script === "test" && !realScript(pkg.scripts.test)) continue;
    const name = script === "test" ? "unit" : /^test:([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(script)?.[1];
    // test:<x> with its own test/<x>/ (or tests/<x>/) folder covers that folder only
    const own = script === "test" ? null : ["test", "tests"].map((dir) => `${dir}/${name}`).find((dir) => fs.existsSync(path.join(root, dir)));
    if (name && !lanes.some((lane) => lane.name === name)) lanes.push({ name, command: script === "test" ? "npm test" : `npm run ${script}`, files: own ? [`${own}/**`] : covered });
  }
  // beside the JavaScript lanes too, unless one of the scripts already runs pytest
  if (languages.includes("Python") && !Object.values(pkg?.scripts || {}).some((script) => String(script).includes("pytest")) && !lanes.some((lane) => lane.name === "python")) {
    lanes.push({ name: lanes.length ? "python" : "unit", command: "python -m pytest", files: ["**/*.py"] });
  }
  return lanes;
}

/** The UI folders one level down, by name (docs/specs/setup-flow.md, value 1). The name goes into a command, so only
 * plain characters. shortcut: one level only, the owner adds an apps/<name> frontend by hand */
function frontends(root) {
  return projectFiles(root).map((file) => /^([A-Za-z0-9._-]+)\/package\.json$/.exec(file)?.[1]).filter(Boolean).sort()
    .map((dir) => ({ dir, pkg: readJson(path.join(root, dir, "package.json")) })).filter((one) => hasUiPackage(one.pkg));
}

function branchNames(root) {
  try {
    return execFileSync("git", ["for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/remotes"], { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] })
      .split(/\r?\n/).filter(Boolean).map((name) => name.replace(/^origin\//, ""));
  } catch {
    return []; // no commit yet: the defaults below
  }
}

/** What files and git say about the work (docs/specs/setup-sweep.md, value 1). Names only: no value of an MCP server
 * leaves this function. Repo text, so it is data: cut, never followed. */
function sweep(root) {
  const cut = (list, most = 50) => list.filter(Boolean).slice(0, most).map((text) => String(text).slice(0, 200));
  const folder = path.join(root, ".claude", "skills");
  const skills = fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory() ? fs.readdirSync(folder, { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name) : [];
  const plugins = readJson(path.join(root, ".claude", "settings.json"))?.enabledPlugins || {};
  return {
    commits: cut(gitText(root, "log", "-20", "--format=%s").split(/\r?\n/), 20),
    todoFiles: cut(projectFiles(root).filter((file) => /(^|\/)todos?(\.(md|txt|org|rst))?$/i.test(file))),
    mcpServers: cut(Object.keys(readJson(path.join(root, ".mcp.json"))?.mcpServers || {})),
    plugins: cut(Object.keys(plugins).filter((name) => plugins[name] && !name.startsWith("trickster@"))),
    skills: cut(skills),
  };
}

/** The personal tools this PC has: a skill folder, an installed plugin or a program on PATH */
function installedTools(names, { home, env }) {
  const claude = claudeHome({ env, home });
  const plugins = Object.keys(readJson(path.join(claude, "plugins", "installed_plugins.json"))?.plugins || {});
  return names.filter((name) => fs.existsSync(path.join(claude, "skills", name))
    || plugins.some((plugin) => plugin.split("@")[0] === name) || onPath(name, env));
}

/** What setup proposes: { languages, name, lanes, base, live, ui, codex, tools: { installed, missing } } */
function analyse(root, { env = process.env, home, suggested = [], onOrigin = [] } = {}) {
  const pkg = readJson(path.join(root, "package.json"));
  const languages = [...new Set(LANGUAGES.filter(([file]) => fs.existsSync(path.join(root, file))).map(([, language]) => language))];
  const branches = branchNames(root);
  const found = require("./repo-state").defaultBase(root, env);
  // never simply live = found: origin's default may be dev, develop or a stale master beside a main that must stay protected
  // not fetched (single-branch or shallow clone) or no commit yet: still there, so still the one to guard
  const current = gitText(root, "symbolic-ref", "--quiet", "--short", "HEAD").trim();
  const live = ["main", "master"].find((name) => branches.includes(name)) || ["main", "master"].find((name) => onOrigin.includes(name) || current === name) || found;
  const hasUi = hasUiPackage(pkg) || fs.existsSync(path.join(root, "index.html")) || fs.existsSync(path.join(root, "public", "index.html"));
  const server = pkg?.scripts?.dev ? "npm run dev" : pkg?.scripts?.start ? "npm start" : "";
  const subfolders = hasUi ? [] : frontends(root);
  let ui = hasUi ? { command: server, url: urlOf(pkg) } : null;
  if (subfolders.length) {
    const [{ dir, pkg: first }] = subfolders;
    const script = ["dev", "start"].find((name) => first.scripts?.[name]);
    // screen types only: a server or config file in the folder asks no Look OK
    ui = { command: script ? `npm --prefix ${dir} run ${script}` : "", url: urlOf(first), files: [`${dir}/**/*.{html,css,scss,jsx,tsx,vue,svelte,astro}`] };
  }
  const lanes = [...proposeLanes(root, pkg, languages), ...subfolders.filter((one) => realScript(one.pkg.scripts?.test))
    .map(({ dir }) => ({ name: `test-${dir}`, command: `npm --prefix ${dir} test`, files: [`${dir}/**`] }))];
  const installed = installedTools(suggested, { home, env });
  return {
    languages, name: pkg?.name || path.basename(root), lanes,
    base: branches.includes("dev") ? "dev" : found, live, ui,
    codex: Boolean(onPath("codex", env)),
    tools: { installed, missing: suggested.filter((name) => !installed.includes(name)) },
  };
}

module.exports = { analyse, sweep, onPath, proposeLanes, installedTools };
