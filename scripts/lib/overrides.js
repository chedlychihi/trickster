// Overrides (spec "Spec values", "Overrides"): an `override` extension replaces a core agent, skill or process rule by
// name with the project's own file; the project file wins and the core one is not used. Safety gates cannot be
// overridden (they change only through their config keys): an override naming one is refused at load, named, and the
// core gate runs. The core files live in this package: agents/<name>.md, skills/<name>/SKILL.md (a skill's other files
// beside it), rules/<name>.md. `trickster doctor` lists every override with the core version it replaced; the session
// start (hook welcome) names them. Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PACKAGE = path.join(__dirname, "..", "..");
// The gates code enforces (git-guard, the pinned copy's SHA, the secret scan, the card and merge gates): never a file
const GATES = ["protected-branches", "no-verify", "hooks-path", "secret-scan", "pinned-sha", "tests-first", "merge-gate", "look-ok"];
const KINDS = { agent: "agents", skill: "skills", rule: "rules" };

/** The core file of agent|skill|rule <name> (a skill's `<name>/<file>`: that file of its folder), whether or not it exists */
function coreFile(kind, name, coreRoot = PACKAGE) {
  if (kind !== "skill") return path.join(coreRoot, KINDS[kind], `${name}.md`);
  const [skill, part] = name.split("/");
  return path.join(coreRoot, "skills", skill, `${part || "SKILL"}.md`);
}

/** { active: [{ kind, name, file, core }], refused: [{ replaces, why }] } of the config's override extensions */
function loadOverrides(root, config, { coreRoot = PACKAGE } = {}) {
  const active = [];
  const refused = [];
  for (const extension of (config?.extensions || []).filter((one) => one.kind === "override")) {
    const [kind, name] = extension.replaces.split(":");
    const refuse = (why) => refused.push({ replaces: extension.replaces, why });
    const file = path.join(root, extension.file);
    if (GATES.includes(name)) refuse(`${name} is a safety gate: it changes only through its config keys, the core gate runs`);
    else if (!fs.existsSync(coreFile(kind, name, coreRoot))) refuse(`no core ${kind} ${name} to replace`);
    else if (!fs.existsSync(file)) refuse(`no file ${extension.file}`);
    else if (active.some((one) => one.kind === kind && one.name === name)) refuse(`${extension.replaces} is overridden twice: the first one counts`);
    else active.push({ kind, name, file, relative: extension.file.replace(/\\/g, "/"), core: coreFile(kind, name, coreRoot) });
  }
  return { active, refused };
}

/**
 * The file a session uses for agent|skill|rule <name>: the project's override, else the core one; null when neither
 * exists. A skill's other file (`orchestrate/job-card`) comes from the override's folder when it has it there.
 */
function resolve(root, config, kind, name, { coreRoot = PACKAGE } = {}) {
  const [own, part] = name.split("/");
  const override = loadOverrides(root, config, { coreRoot }).active.find((one) => one.kind === kind && one.name === own);
  if (override && !part) return override.file;
  if (override) {
    const beside = path.join(path.dirname(override.file), `${part}.md`);
    if (fs.existsSync(beside)) return beside;
  }
  const core = coreFile(kind, name, coreRoot);
  return fs.existsSync(core) ? core : null;
}

const shaOf = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12);

/** doctor's lines: each active override with the core version it replaced, each refused one as a problem */
function overrideLines(loaded, version, { coreRoot = PACKAGE } = {}) {
  return [
    ...loaded.active.map((one) => `override ${one.kind}:${one.name}: ${one.relative} replaces trickster ${version} ${path.relative(coreRoot, one.core).replace(/\\/g, "/")} (sha256 ${shaOf(one.core)})`),
    ...loaded.refused.map((one) => `problem: override ${one.replaces} refused: ${one.why}`),
  ];
}

module.exports = { GATES, coreFile, loadOverrides, resolve, overrideLines, PACKAGE };
