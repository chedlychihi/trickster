// #996: the cheap known reds, one table; a check is the `mechanical(root, files)` a source test exports. #1002: run in one child, 60 s.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { changedFiles } = require("../lanes/plan");
const { git } = require("../ship/context");

const isTest = (file) => /\.test\.js$/.test(file) && !/^test\/(helpers|fixtures)\//.test(file);
// #1149: a source is its candidate paths, the lane-folder one first, the old one second (transitional: drop the old after #1135)
const TABLE = {
  docs: { source: ["test/docs/phase4b-docs.test.js", "test/phase4b-docs.test.js"], touched: (file) => /^(skills|docs)\//.test(file) },
  lane: { source: ["test/unit/lane-guard.test.js", "test/lane-guard.test.js"], touched: isTest },
  budget: { source: ["test/unit/fixture-budget.test.js", "test/fixture-budget.test.js"], touched: isTest },
  refusal: { source: ["test/unit/hook-refusal-texts.test.js"], touched: (file) => /^scripts\/(hooks|story)\//.test(file) },
};

/** The checks a changed file touches, or whose source test it is (deleted too) */
const select = (files) => Object.keys(TABLE).filter((name) => files.some((file) => TABLE[name].touched(file) || TABLE[name].source.includes(file)));

/** One check here: { name, status: ok | red | not applicable, problems } */
function one(root, name, files) {
  const { touched } = TABLE[name];
  const source = TABLE[name].source.find((file) => fs.existsSync(path.join(root, file)));
  const result = (status, problems = []) => ({ name, status, problems });
  if (!source) {
    const gone = TABLE[name].source.find((file) => files.includes(file));
    return gone ? result("red", [{ problem: `${gone} was deleted by this branch`, fix: `restore ${gone}` }]) : result("not applicable");
  }
  const found = require(path.join(root, source)).mechanical; // a project's own test of that name may export none
  if (typeof found !== "function") return result("not applicable");
  const problems = found(root, files.filter(touched));
  return result(problems.length ? "red" : "ok", problems);
}

/** The checks in one child `node`; a hang or crash is a red naming the file */
function run(root, files) {
  const names = select(files);
  if (!names.length) return [];
  const done = spawnSync(process.execPath, [path.join(__dirname, "mechanical-child.js")], { input: JSON.stringify({ root, files }), cwd: root, encoding: "utf8", timeout: 60000, windowsHide: true, maxBuffer: 1 << 26 });
  const results = String(done.stdout || "").split("\n").filter((line) => line.startsWith("done ")).map((line) => JSON.parse(line.slice(5)));
  const stuck = names.find((name) => !results.some((result) => result.name === name));
  if (stuck) {
    const why = done.error?.code === "ETIMEDOUT" ? "timed out after 60 s" : `crashed: ${String(done.stderr || done.error?.message).trim().split("\n")[0]}`;
    const file = TABLE[stuck].source.find((one) => fs.existsSync(path.join(root, one))) || TABLE[stuck].source[0];
    results.push({ name: stuck, status: "red", problems: [{ problem: `the ${stuck} check ${why} in ${file}`, fix: `${file}: make mechanical() return at once` }] });
  }
  return results;
}

/** { shown: status lines, reds: texts with their `fix:` line }; an untracked test file is red */
function step(root, files) {
  const shown = [], reds = [];
  const fresh = git(root, "ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(isTest); // lane-guard reads git ls-files
  for (const file of fresh) reds.push(`${file} is not tracked yet, so the lane check cannot see it\nfix: git add -N '${file.replaceAll("'", "'\\''")}', then run again`);
  if (fresh.length) return { shown, reds };
  for (const { name, status, problems } of run(root, files)) {
    shown.push(`${name}: ${status}`);
    for (const found of problems) reds.push(`${found.problem}\nfix: ${found.fix}`);
  }
  return { shown, reds };
}

/** `trickster check --mechanical`: prints, returns the exit code */
function main(ctx) {
  const { shown, reds } = step(ctx.root, changedFiles(ctx.root, ctx.config.branches.base));
  shown.forEach((line) => console.log(line));
  reds.forEach((text) => console.log(`red: ${text}`));
  return reds.length ? 1 : 0;
}

module.exports = { main, step, one, select };
