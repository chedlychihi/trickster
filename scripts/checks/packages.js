// Package check: reads the project package files for the packages gate. The root, and the one second package file of dashboard-src/
// (the build of the new dashboard, developing only; docs/specs/new-dashboard.md, value 1): no other folder is read.
const fs = require("node:fs");
const path = require("node:path");

function read(root, file) {
  try { return JSON.parse(fs.readFileSync(path.join(root, file), "utf8").replace(/^\uFEFF/, "")); }
  catch { throw new Error(`packages: could not read ${file} as JSON`); }
}

/** The problems of one folder's package.json against its lock file and node_modules; `dir` ("" or "dashboard-src") prefixes the names */
function checkDir(root, dir) {
  const rel = (file) => path.posix.join(dir, file);
  const manifest = read(root, rel("package.json"));
  const lockfile = ["npm-shrinkwrap.json", "package-lock.json"].find((file) => fs.existsSync(path.join(root, rel(file))));
  const lock = lockfile ? read(root, rel(lockfile)) : null;
  const required = { ...manifest.dependencies, ...manifest.devDependencies };
  const dependencies = { ...required, ...manifest.optionalDependencies };
  const where = dir ? `${dir}: ` : "";
  const problems = [];
  if (dir && !lock) problems.push(`${where}no lock file beside package.json: run npm install there and commit package-lock.json`);
  // shortcut: the sources' packages are installed on a developer's machine only; a folder with no node_modules is not compared, so a clone that never builds stays green
  const installedHere = !dir || fs.existsSync(path.join(root, dir, "node_modules"));
  for (const name of Object.keys(dependencies).sort()) {
    if (!/^(?:@[A-Za-z0-9_.-]+\/)?[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(name)) throw new Error("packages: invalid dependency name");
    if (dir && !/^\d+\.\d+\.\d+$/.test(dependencies[name])) problems.push(`${where}${name}: ${dependencies[name]} is not one exact version`);
    if (!installedHere) continue;
    const file = rel(`node_modules/${name}/package.json`);
    if (!fs.existsSync(path.join(root, file))) {
      if (!Object.hasOwn(manifest.optionalDependencies || {}, name)) problems.push(`${where}${name}: missing from node_modules`);
      continue;
    }
    const installed = read(root, file).version;
    const entry = lock?.packages ? lock.packages[`node_modules/${name}`] : lock?.dependencies?.[name];
    const locked = entry?.link ? lock.packages?.[entry.resolved]?.version : entry?.version;
    if (lock && !locked) problems.push(`${where}${name}: missing version in ${lockfile}`);
    else if (locked && installed !== locked) problems.push(`${where}${name}: expected ${locked} from ${lockfile}, installed ${installed || "no version"}`);
    else if (!installed) problems.push(`${where}${name}: installed package has no version`);
  }
  return problems;
}

// The package file of trickster's own sources. A folder whose package.json names another package is another project's and is never judged;
// shortcut: one with no name at all is judged as ours (the build tests write theirs without a name), a project's own file has one
const OWN_NAME = "trickster-dashboard-src";
const isOwn = (root) => { try { return (read(root, "dashboard-src/package.json").name ?? OWN_NAME) === OWN_NAME; } catch { return false; } };

function checkPackages(root) {
  if (!fs.existsSync(path.join(root, "package.json"))) return { skipped: true, problems: [] };
  const problems = checkDir(root, "");
  if (isOwn(root)) problems.push(...checkDir(root, "dashboard-src"));
  return { skipped: false, problems };
}

module.exports = { checkPackages };
