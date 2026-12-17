// The project of the import map's journeys (#677, test/unit/import-map.test.js and test/unit/affected-check.test.js):
// lanes lib (5 tests), web (2), tool (not a --test list; red when `.trickster-count-red` exists) and the fallback rest (1).
// Each lane test file appends its name to `.trickster-count-ran` (ignored by git), so a test reads which files ran.
// In the project: `.trickster-count-fail` makes the lane tests throw, `.trickster-count-touch` makes them edit a source.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");
const { put } = require("./lanes");
const { gating } = require("./merge-gate");
const { keys, readSaved } = require("../../scripts/lanes/approval");

const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const LOG = ".trickster-count-ran";
const body = (...requires) => `${requires.map((one) => `require("../../${one}");`).join("\n")}
require("node:test")("t", () => {
  const fs = require("node:fs");
  fs.appendFileSync("${LOG}", require("node:path").basename(__filename) + "\\n");
  if (fs.existsSync(".trickster-count-touch")) fs.appendFileSync("src/lib/data.json", " ");
  if (fs.existsSync(".trickster-count-fail")) throw new Error("red on purpose");
});
`;
const listed = (folder, names) => `${HEAD} ${names.map((name) => `test/${folder}/${name}.test.js`).join(" ")}`;
const edit = (...files) => Object.fromEntries(files.map((file) => [file, "// changed\n"]));

/**
 * A pushed base with the lanes' sources and tests. `glob`: web is a testGlob lane; `cache`: lib has the file cache.
 * `commit(files)` commits and pushes them on the branch (→ sha); `light(args)` runs check; `change(files)` is both, green,
 * with the affected block; `took()` is the test files run since the last call; `entry(sha)` its checks.json entry.
 */
function journey(t, { libTests = ["a", "b", "c", "d", "e"], imports = {}, prGate = { profiles: { strict: { local: "affected" } } }, glob = false, cache = false } = {}) {
  const lane = (name, command, folders, extra) => ({ name, command, files: folders.map((folder) => `${folder}/**`), ...extra });
  const lanes = [lane("lib", listed("lib", libTests), ["src/lib", "test/lib", "test/helpers"], cache ? { cache: true } : {}),
    glob ? lane("web", HEAD, ["src/web", "test/web", "test/helpers"], { testGlob: "test/web/*.test.js" })
      : lane("web", listed("web", ["f", "g"]), ["src/web", "test/web", "test/helpers"]),
    lane("tool", `"${process.execPath}" "A.js"`, ["tool"]),
    lane("rest", listed("rest", ["r"]), ["test/rest"])];
  const p = gating(t, { lanes, fallbackLane: "rest", prGate });
  if (glob) put(p.trust, "approvals.json", JSON.stringify({ ...readSaved(p.trust), ...Object.fromEntries(keys(HEAD, [], "test/web/*.test.js").map((key) => [key, true])) }));
  const uses = { a: ["src/lib/one", "src/lib/wide", "test/helpers/h"], b: ["src/lib/mid", "src/lib/wide"], c: ["src/lib/wide"], ...imports };
  const files = { "src/lib/one.js": "", "src/lib/wide.js": "", "src/lib/lonely.js": "", "src/lib/deep.js": "",
    "src/lib/mid.js": 'require("./deep");', "src/lib/dyn.js": "module.exports = (name) => req" + "uire(name);",
    "src/lib/data.json": "{}", "src/web/page.js": "", "src/web/notes.md": "one", "tool/t.js": "", "test/helpers/h.js": "",
    "A.js": 'if (require("node:fs").existsSync(".trickster-count-red")) process.exitCode = 1;\n',
    "test/web/f.test.js": body("src/web/page", "test/helpers/h"), "test/web/g.test.js": body(), "test/rest/r.test.js": body() };
  for (const name of libTests) files[`test/lib/${name}.test.js`] = body(...(uses[name] || []));
  for (const [file, text] of Object.entries(files)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "map fixtures"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");

  p.commit = (changed) => {
    for (const [file, text] of Object.entries(changed)) put(p.wt, file, text);
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
    p.push(); // a status can only be posted for a pushed commit
    return gitIn(p.wt, "rev-parse", "HEAD").trim();
  };
  p.light = (args = ["--light"]) => {
    const run = p.run("check", args);
    return { status: run.status, out: `${run.stdout}\n${run.stderr}`.replace(/\r/g, "") };
  };
  p.change = (changed) => {
    p.commit(changed);
    const { status, out } = p.light();
    const block = out.match(/^affected: .*(?:\n {2}.*)*/m)?.[0];
    assert.equal(status, 0, out);
    assert.ok(block, `no affected block:\n${out}`);
    return { out, block };
  };
  p.took = () => {
    const file = path.join(p.wt, LOG);
    if (!fs.existsSync(file)) return [];
    const names = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).sort();
    fs.rmSync(file, { force: true, maxRetries: 10, retryDelay: 200 });
    return names;
  };
  p.flag = (name) => put(p.wt, `.trickster-count-${name}`, "");
  p.checksFile = path.join(p.trust, "checks.json");
  p.entry = (sha) => {
    if (!fs.existsSync(p.checksFile)) return undefined;
    const saved = JSON.parse(fs.readFileSync(p.checksFile, "utf8"));
    return { ...saved.greens, ...saved.laneGreens }[sha];
  };
  /** the commit statuses posted so far */
  p.posted = () => p.calls().filter((args) => args[0] === "api" && args[1].includes("/statuses/") && args.includes("POST"));
  p.lanesOf = (name) => JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8")).lanes.find((one) => one.name === name);
  return p;
}

module.exports = { journey, body, listed, edit };
