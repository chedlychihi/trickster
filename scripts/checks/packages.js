// Package check: reads the project package files for the packages gate.
const fs = require("node:fs");
const path = require("node:path");

function read(root, file) {
  try { return JSON.parse(fs.readFileSync(path.join(root, file), "utf8").replace(/^\uFEFF/, "")); }
  catch { throw new Error(`packages: could not read ${file} as JSON`); }
}

function checkPackages(root) {
  if (!fs.existsSync(path.join(root, "package.json"))) return { skipped: true, problems: [] };
  const manifest = read(root, "package.json");
  const lockfile = ["npm-shrinkwrap.json", "package-lock.json"].find((file) => fs.existsSync(path.join(root, file)));
  const lock = lockfile ? read(root, lockfile) : null;
  const required = { ...manifest.dependencies, ...manifest.devDependencies };
  const dependencies = { ...required, ...manifest.optionalDependencies };
  const problems = [];
  for (const name of Object.keys(dependencies).sort()) {
    if (!/^(?:@[A-Za-z0-9_.-]+\/)?[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(name)) throw new Error("packages: invalid dependency name");
    const file = `node_modules/${name}/package.json`;
    if (!fs.existsSync(path.join(root, file))) {
      if (!Object.hasOwn(manifest.optionalDependencies || {}, name)) problems.push(`${name}: missing from node_modules`);
      continue;
    }
    const installed = read(root, file).version;
    const entry = lock?.packages ? lock.packages[`node_modules/${name}`] : lock?.dependencies?.[name];
    const locked = entry?.link ? lock.packages?.[entry.resolved]?.version : entry?.version;
    if (lock && !locked) problems.push(`${name}: missing version in ${lockfile}`);
    else if (locked && installed !== locked) problems.push(`${name}: expected ${locked} from ${lockfile}, installed ${installed || "no version"}`);
    else if (!installed) problems.push(`${name}: installed package has no version`);
  }
  return { skipped: false, problems };
}

module.exports = { checkPackages };
