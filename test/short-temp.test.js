// #636 (docs/specs/one-ci-loop.md): config `runtime.shortTemp` (boolean, default false) makes `trickster check`'s lanes run with
// TEMP and TMP set to the 8.3 short form of the temp folder on win32; and this repo's CI is one Ubuntu loop the merge gate waits for.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, PIN } = require("./helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", name));
const errorsOf = (raw) => lib("lib/config").validateConfig({ version: 1, trickster: PIN, ...raw });

test("config accepts runtime.shortTemp true and false", () => {
  assert.deepEqual(errorsOf({ runtime: { shortTemp: true } }), []);
  assert.deepEqual(errorsOf({ runtime: { shortTemp: false } }), []);
});

test("config refuses a non-boolean runtime.shortTemp, naming the key", () => {
  const errors = errorsOf({ runtime: { shortTemp: "yes" } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /runtime.shortTemp/);
  assert.doesNotMatch(errors[0], /unknown key/);
});

test("config defaults runtime.shortTemp to false", () => {
  assert.equal(lib("lib/config").withDefaults({ version: 1, trickster: PIN }).runtime.shortTemp, false);
});

function tempWithSpaces(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trk é temp "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}

test("shortTemp on win32 sets TEMP and TMP to the folder's short form", { skip: process.platform !== "win32" && "the 8.3 short form exists on Windows only" }, (t) => {
  const dir = tempWithSpaces(t);
  const lines = [];
  const env = lib("lanes/short-temp").shortTempEnv({ TEMP: dir, TMP: dir, PATH: "x" }, { platform: "win32", log: (line) => lines.push(line) });
  assert.equal(fs.realpathSync.native(env.TEMP), fs.realpathSync.native(dir));
  assert.equal(env.TMP, env.TEMP);
  assert.equal(env.PATH, "x");
  if (lines.length === 0) assert.doesNotMatch(env.TEMP, /[ é]/); // a short name was made
  else assert.equal(lines.length, 1); // no short name on this volume: the long one stays, one note line
});

test("shortTemp off leaves the environment unchanged", () => {
  const dir = os.tmpdir();
  const input = { TEMP: dir, TMP: dir, PATH: "x" };
  const env = lib("lanes/short-temp").shortTempEnv(input, { platform: "win32", enabled: false });
  assert.deepEqual(env, input);
});

test("shortTemp does nothing off win32", () => {
  const input = { TEMP: "/tmp/a b", TMP: "/tmp/a b" };
  assert.deepEqual(lib("lanes/short-temp").shortTempEnv(input, { platform: "linux" }), input);
});

test("CI runs Ubuntu and Windows; this repo's merge gate requires only the Ubuntu run", () => {
  const yml = fs.readFileSync(path.join(ROOT, ".github", "workflows", "trickster-ci.yml"), "utf8");
  // the plan names the systems (#957); by default a pull request runs Ubuntu only (#705), one job per system (#870)
  const job = (name) => new RegExp(`\\n  ${name}:\\r?\\n(?:    .*\\r?\\n|\\r?\\n)+`).exec(yml)?.[0] ?? "";
  assert.match(job("lanes-windows"), /if: contains\(needs\.plan\.outputs\.systems, 'windows'\)/);
  assert.match(yml, /\(github\.event_name == 'pull_request' && '\["linux"\]' \|\| '\["linux","windows"\]'\)/);
  assert.match(job("lanes-windows"), /runs-on: windows-latest/);
  assert.match(yml, /name: check \(ubuntu-latest\)/);
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  assert.equal(config.prGate.ci, "github");
  assert.deepEqual(config.prGate.requiredChecks, ["check (ubuntu-latest)"]);
});
