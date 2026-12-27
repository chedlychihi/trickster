// Picked references: the only writer of the reference config keys. Validate first, save the whole config once.
const fs = require("node:fs");
const path = require("node:path");
const { CONFIG_FILE, parseConfig, validateConfig } = require("../lib/config");
const { writeJson } = require("../lib/artifacts");
const { referencePath } = require("../hooks/references-write");

const OPTIONS = { add: ["--link", "--areas"], reject: ["--reason"], list: ["--area", "--story"], researched: [], drop: [] };
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
const today = () => new Date().toISOString().slice(0, 10);

function parse(args) {
  const [verb = "list", ...rest] = args;
  if (!Object.hasOwn(OPTIONS, verb)) throw new Error(`unknown command ${JSON.stringify(verb)} (add, reject, list, researched, drop)`);
  const name = verb === "list" ? undefined : rest.shift();
  if (verb !== "list" && (typeof name !== "string" || !/^[a-z0-9-]{1,40}$/i.test(name))) throw new Error(`name ${JSON.stringify(name)} must be a slug of 1-40 letters, digits or -`);
  const options = {};
  while (rest.length) {
    const flag = rest.shift();
    if (!OPTIONS[verb].includes(flag) || Object.hasOwn(options, flag)) throw new Error(`unexpected option ${JSON.stringify(flag)}`);
    const value = rest.shift();
    if (value === undefined) throw new Error(`${flag}: missing value (${JSON.stringify(value)})`);
    options[flag] = value;
  }
  if (verb === "list" && options["--area"] !== undefined && options["--story"] !== undefined) throw new Error("choose --area or --story, not both");
  return { verb, name, options };
}

function storyArea(root, config, ref) {
  const store = require("../story/store").openStore(root, { config });
  const parsed = require("../story/clone").parseRef(ref.replace(/^#/, ""));
  if (!parsed || (parsed.clone && parsed.clone !== store.clone())) throw new Error(`no local story ${JSON.stringify(ref)}`);
  const list = store.read();
  if (!list.items.some((one) => one.id === parsed.id)) throw new Error(`no story ${JSON.stringify(ref)}`);
  const { activeOf, planOf } = require("../story/tracks");
  return activeOf(planOf(list)).find((track) => track.stories.includes(parsed.id))?.name ?? null;
}

function list(root, config, options, out) {
  const area = options["--story"] !== undefined ? storyArea(root, config, options["--story"]) : options["--area"];
  if (area === "") throw new Error('--area: empty value ""');
  const picks = config.references.filter((one) => area === undefined || one.areas.includes("*") || (area !== null && one.areas.includes(area)));
  const day = Date.parse(today());
  for (const one of picks) {
    const age = one.researched === null ? null : (day - Date.parse(one.researched)) / 864e5;
    const status = age === null ? "not researched" : `${one.researched}${age > config.referenceMaxAgeDays ? " (stale)" : ""}`;
    out(`${one.name} | ${one.link} | areas: ${one.areas.join(", ")} | researched: ${status} | docs/references/${one.name}.md`);
  }
  if (!picks.length) out("No picked references.");
}

function main(args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  try {
    const { verb, name, options } = parse(args);
    const root = require("../../hooks/pinned").gitPaths(cwd)?.top || cwd;
    const file = path.join(root, CONFIG_FILE);
    const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    const config = parseConfig(text);
    if (verb === "list") { list(root, config, options, out); return 0; }
    const raw = JSON.parse(text);
    const picks = structuredClone(config.references);
    const rejected = structuredClone(config.referencesRejected);
    const index = picks.findIndex((one) => sameName(one.name, name));
    const next = { ...raw, references: picks, referencesRejected: rejected };
    let removeFile = null;
    if (verb === "add") {
      const entry = { name, link: options["--link"], areas: options["--areas"]?.split(",").map((one) => one.trim()) ?? [], researched: null };
      if (index >= 0) picks[index] = entry; else picks.push(entry);
      next.referencesRejected = rejected.filter((one) => !sameName(one.name, name));
    } else if (verb === "reject") {
      next.references = picks.filter((one) => !sameName(one.name, name));
      next.referencesRejected = [...rejected.filter((one) => !sameName(one.name, name)), { name, reason: options["--reason"], date: today() }];
    } else if (verb === "researched") {
      if (index < 0) throw new Error(`name ${JSON.stringify(name)} is not a picked reference`);
      const doc = referencePath(root, path.join(root, "docs", "references", `${picks[index].name}.md`));
      if (!doc || !fs.existsSync(doc) || !fs.statSync(doc).isFile()) throw new Error(`name ${JSON.stringify(name)} has no file in docs/references`);
      picks[index].researched = today();
    } else {
      const pickedName = index >= 0 ? picks[index].name : name;
      if (!/^[a-z0-9-]{1,40}$/.test(pickedName)) throw new Error(`name ${JSON.stringify(name)} must be a lowercase slug`);
      removeFile = referencePath(root, path.join(root, "docs", "references", `${pickedName}.md`));
      if (!removeFile) throw new Error(`name ${JSON.stringify(name)}: unsafe path in docs/references`);
      next.references = picks.filter((one) => !sameName(one.name, name));
      next.referencesRejected = rejected.filter((one) => !sameName(one.name, name));
    }
    const errors = validateConfig(next);
    if (errors.length) throw new Error(`${errors.join("; ")}; values: ${JSON.stringify({ name, ...options })}`);
    if (removeFile) fs.rmSync(removeFile, { force: true });
    writeJson(file, next);
    out(`${verb}: ${name}`);
    return 0;
  } catch (error) { err(`trickster references: ${error.message}`); return 1; }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { main };
