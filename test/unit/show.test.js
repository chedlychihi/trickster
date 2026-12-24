// Journey show (#1317, docs/specs/allow-questions.md, value 1): one command reads the settings, changes nothing and
// no ask rule matches it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, templateSet } = require("../helpers/project");

const tpls = templateSet();
test.after(() => { tpls.check(); tpls.dispose(); });
const SHOW = path.join(ROOT, "scripts", "show", "cli.js");

const run = (main, args, cwd) => {
  const seen = { out: [], err: [] };
  const code = main(args, { cwd, out: (line) => seen.out.push(String(line)), err: (line) => seen.err.push(String(line)) });
  return { code, out: seen.out.join("\n").split("\n").map((line) => line.trim()).filter(Boolean), err: seen.err.join("\n") };
};
const show = (args, cwd) => {
  assert.ok(fs.existsSync(SHOW), "scripts/show/cli.js is missing: there is no `trickster show`");
  return run(require(SHOW).main, args, cwd);
};
/** Every file of the checkout, .git included, with its bytes */
const bytes = (dir, rel = "", out = {}) => {
  for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) bytes(dir, name, out); else out[name] = fs.readFileSync(path.join(dir, name)).toString("base64");
  }
  return out;
};

test("show: the lines of switch, work and profile in that order, each under its name, and no file changes", { timeout: 120000 }, (t) => {
  const p = tpls.copy(t);
  const blocks = ["switch", "work", "profile"].map((name) => ({ name, lines: run(require(`../../scripts/${name}/cli`).main, [], p.wt).out }));
  const before = [bytes(p.main), bytes(p.wt)];
  const got = show([], p.wt);
  assert.equal(got.code, 0, got.err);
  let at = 0;
  for (const { name, lines } of blocks) {
    const start = got.out.indexOf(lines[0], at);
    assert.ok(start > 0, `${name}: its lines follow the block before`);
    assert.deepEqual(got.out.slice(start, start + lines.length), lines, name);
    assert.ok(got.out.slice(at, start).some((line) => line.toLowerCase().includes(name)), `${name}: the block stands under its name`);
    at = start + lines.length;
  }
  assert.deepEqual([bytes(p.main), bytes(p.wt)], before);
});

test("show: --story goes to profile, --detect prints what setup --detect prints", { timeout: 120000 }, (t) => {
  const p = tpls.copy(t);
  const story = show(["--story", "999"], p.main);
  assert.match(`${story.err}\n${story.out.join("\n")}`, /unknown story id "999"/);
  const detect = show(["--detect"], p.main);
  assert.equal(detect.code, 0, detect.err);
  const setup = run(require("../../scripts/install/setup").main, ["--detect"], p.main);
  assert.deepEqual(JSON.parse(detect.out.join("\n")), JSON.parse(setup.out.join("\n")));
});

test("show: an unknown argument exits 1 and changes nothing", { timeout: 120000 }, (t) => {
  const p = tpls.copy(t);
  const before = bytes(p.main);
  for (const args of [["x"], ["--nope"], ["--detect", "x"]]) assert.equal(show(args, p.main).code, 1, args.join(" "));
  assert.deepEqual(bytes(p.main), before);
});

test("show: an Away whose time ran out ends", { timeout: 120000 }, (t) => {
  const p = tpls.copy(t);
  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayStarted", new Date(Date.now() - 7200e3).toISOString());
  p.git("config", "trickster.awayUntil", new Date(Date.now() - 3600e3).toISOString());
  const got = show([], p.main);
  assert.equal(got.code, 0, got.err);
  assert.ok(got.out.includes("away: off"), got.out.join("\n"));
  assert.doesNotMatch(p.git("config", "--list"), /trickster\.mode=away/);
});

test("show: trickster.js runs it and the usage names it", { timeout: 120000 }, (t) => {
  const p = tpls.copy(t);
  const cli = require("node:child_process").spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "show"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /profile: standard/);
  assert.match(fs.readFileSync(path.join(ROOT, "scripts", "lib", "usage.js"), "utf8"), /^\s*show \[/m);
});

test("show: no ask rule of setup or of the ship question matches it", { timeout: 120000 }, () => {
  const rules = [...require("../../scripts/install/plugin-settings").ASK, ...require("../../scripts/install/ship-ask").RULES];
  const matches = (rule, command) => {
    const spec = /^\w+\((.*)\)$/.exec(rule)[1].replace(/:\*$/, " *");
    const pattern = spec.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/ \*$/, "( .*)?").replace(/\*/g, ".*");
    return new RegExp(`^${pattern}$`).test(command);
  };
  assert.ok(rules.some((rule) => matches(rule, "trickster switch")), "the matcher sees an asking command");
  for (const program of ["trickster", "trickster.cmd", "node bin/trickster.js"]) {
    for (const words of ["show", "show --detect", "show --story 5"]) assert.deepEqual(rules.filter((rule) => matches(rule, `${program} ${words}`)), [], words);
  }
});
