// What `trickster setup --detect` reads before Claude asks (spec Flow 1): the project's languages, its test commands (the proposed
// lanes), branches, whether it has a UI, Codex and the personal tools on this PC. Files, git refs and PATH only: no
// project command runs here. Tests: test/journeys/installer.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const UI_PACKAGES = ["react", "vue", "svelte", "next", "nuxt", "@angular/core", "solid-js", "preact", "astro", "vite"];
const LANGUAGES = [["package.json", "JavaScript"], ["pyproject.toml", "Python"], ["setup.py", "Python"], ["requirements.txt", "Python"],
  ["go.mod", "Go"], ["Cargo.toml", "Rust"], ["pom.xml", "Java"], ["build.gradle", "Java"]];

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8").trimStart()); } catch { return null; } }; // trimStart: a BOM

/** The file `name` runs as on this PATH (PATHEXT on Windows), or null */
function onPath(name, env = process.env) {
  // Windows: PATHEXT first (npm's sh shim `codex` sits beside `codex.cmd`), the bare name last (a node script)
  const exts = process.platform === "win32" ? [...String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean), ""] : [""];
  for (const dir of String(env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) if (fs.existsSync(path.join(dir, `${name}${ext.toLowerCase()}`))) return path.join(dir, `${name}${ext.toLowerCase()}`);
  }
  return null;
}

/** The lanes proposed from the project's test commands: package.json `test` and `test:<x>` scripts, else pytest */
function proposeLanes(root, pkg, languages) {
  const files = ["src", "lib", "app", "test", "tests"].filter((dir) => fs.existsSync(path.join(root, dir))).map((dir) => `${dir}/**`);
  const covered = files.length ? files : ["**"];
  const lanes = [];
  for (const script of Object.keys(pkg?.scripts || {})) {
    const name = script === "test" ? "unit" : /^test:([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(script)?.[1];
    // test:<x> with its own test/<x>/ (or tests/<x>/) folder covers that folder only
    const own = script === "test" ? null : ["test", "tests"].map((dir) => `${dir}/${name}`).find((dir) => fs.existsSync(path.join(root, dir)));
    if (name && !lanes.some((lane) => lane.name === name)) lanes.push({ name, command: script === "test" ? "npm test" : `npm run ${script}`, files: own ? [`${own}/**`] : covered });
  }
  if (!lanes.length && languages.includes("Python")) lanes.push({ name: "unit", command: "python -m pytest", files: ["**/*.py"] });
  return lanes;
}

function branchNames(root) {
  try {
    return execFileSync("git", ["for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/remotes"], { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] })
      .split(/\r?\n/).filter(Boolean).map((name) => name.replace(/^origin\//, ""));
  } catch {
    return []; // no commit yet: the defaults below
  }
}

/** The personal tools this PC has: a skill folder, an installed plugin or a program on PATH */
function installedTools(names, { home, env }) {
  const plugins = Object.keys(readJson(path.join(home, ".claude", "plugins", "installed_plugins.json"))?.plugins || {});
  return names.filter((name) => fs.existsSync(path.join(home, ".claude", "skills", name))
    || plugins.some((plugin) => plugin.split("@")[0] === name) || onPath(name, env));
}

/** What setup proposes: { languages, name, lanes, base, live, ui, codex, tools: { installed, missing } } */
function analyse(root, { env = process.env, home, suggested = [] } = {}) {
  const pkg = readJson(path.join(root, "package.json"));
  const languages = [...new Set(LANGUAGES.filter(([file]) => fs.existsSync(path.join(root, file))).map(([, language]) => language))];
  const branches = branchNames(root);
  const live = ["main", "master"].find((name) => branches.includes(name)) || "main";
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const hasUi = UI_PACKAGES.some((name) => deps[name]) || fs.existsSync(path.join(root, "index.html")) || fs.existsSync(path.join(root, "public", "index.html"));
  const server = pkg?.scripts?.dev ? "npm run dev" : pkg?.scripts?.start ? "npm start" : "";
  const installed = installedTools(suggested, { home, env });
  return {
    languages, name: pkg?.name || path.basename(root), lanes: proposeLanes(root, pkg, languages),
    base: branches.includes("dev") ? "dev" : live, live,
    ui: hasUi ? { command: server, url: deps.vite ? "http://localhost:5173" : "http://localhost:3000" } : null,
    codex: Boolean(onPath("codex", env)),
    tools: { installed, missing: suggested.filter((name) => !installed.includes(name)) },
  };
}

module.exports = { analyse, onPath, proposeLanes, installedTools };
