// `trickster import` command line: read a project export and publish its stories.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createHash } = require("node:crypto");
const { loadConfig, isInside } = require("../lib/config");
const { stateDir, trustDir, mainCheckout } = require("../lib/main-checkout");
const { git } = require("../ship/context");
const { validate, countsOf, countLine } = require("./shape");
const { publish } = require("./publish");

function options(args) {
  let from;
  let dryRun = false;
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    if (arg === "--dry-run" && !dryRun) dryRun = true;
    else if (arg === "--from" && !from && args[at + 1] && !args[at + 1].startsWith("--")) from = args[++at];
    else throw new Error(`${arg.startsWith("--") ? "unknown flag" : "unexpected argument"} ${arg}; import --from <adapter> [--dry-run]`);
  }
  if (!from) throw new Error("import --from <adapter> [--dry-run]: --from is required");
  return { from, dryRun };
}

function moduleFile(root, relative) {
  if (!isInside(relative)) throw new Error(`module must be a relative file inside the project: ${relative}`);
  const file = fs.realpathSync.native(path.resolve(root, relative));
  const inside = path.relative(fs.realpathSync.native(root), file);
  if (!inside || !isInside(inside)) throw new Error(`module must resolve inside the project: ${relative}`);
  return file;
}

const canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object"
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value;

async function main(args, cwd = process.cwd()) {
  let parsed;
  try { parsed = options(args); } catch (error) { console.error(`trickster import: ${error.message}`); return 2; }
  const { from, dryRun } = parsed;
  try {
    const root = git(cwd, "rev-parse", "--show-toplevel");
    const config = loadConfig(root);
    if (!config) throw new Error("no trickster.config.json");
    const adapters = config.extensions.filter((extension) => extension.kind === "importer" && extension.name === from);
    if (!adapters.length) throw new Error("unknown adapter");
    if (adapters.length !== 1) throw new Error("adapter is configured more than once");
    const module = await import(pathToFileURL(moduleFile(root, adapters[0].module)).href);
    const read = module.read || module.default?.read;
    if (typeof read !== "function") throw new Error("module must export read(projectRoot)");
    const source = await read(root);
    const data = validate(source, config);
    const counts = countsOf(data);
    const sourceHash = createHash("sha256").update(JSON.stringify(canonical(source))).digest("hex");
    // maxId kept in import.json: a list rebuilt by doctor --restore still floors the next id past the ids left out
    const marker = { version: 1, adapter: from, sourceHash, counts, ...(data.maxId === undefined ? {} : { maxId: data.maxId }) };
    if (dryRun) { console.log(`Dry run ${from}: ${countLine(counts)}`); return 0; }
    const dir = stateDir(root, { config });
    const queue = path.join(trustDir(root), "ship-queue.json");
    const imported = publish(mainCheckout(root), config, dir, queue, data, marker);
    console.log(`${from}: ${imported ? "imported" : "already imported"}; ${countLine(counts)}`);
    return 0;
  } catch (error) {
    console.error(`trickster import ${from}: ${error.message}`);
    return 1;
  }
}

module.exports = { main };
