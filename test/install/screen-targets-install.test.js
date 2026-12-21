// Screen targets in one sitting, part 1a (docs/specs/screen-targets-values.md, Spec values "Setup's ui write path" and
// "Reference pictures"; Test plan "Install"): setup writes the `docs/references/*/` ignore line once, `doctor --setup`
// warns when it is missing, and the answers' `extras.ui` has the new write semantics.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, saveCopy, minimalConfig, tryGit, ROOT } = require("../helpers/project");

const own = (...parts) => require(path.join(ROOT, ...parts));
const IGNORE = "docs/references/*/";
const readConfig = (p) => JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));

/** A repository with no trickster config yet, and setup's detect / apply run in-process */
function fresh(t, config = null) {
  const p = project(t, { config });
  const setup = own("scripts", "install", "setup.js");
  p.detect = () => setup.detect(p.main, { env: { PATH: p.dir }, home: p.dir });
  p.apply = (extras, base = p.detect().answers) => {
    const lines = [];
    const code = setup.apply(p.main, { ...base, extras: { ...base.extras, ...extras } }, { out: (line) => lines.push(line), err: (line) => lines.push(line) });
    return { code, text: lines.join("\n") };
  };
  /** extras without a `ui` key at all */
  p.applyNoUi = () => { const base = p.detect().answers; const { ui, ...extras } = base.extras; return p.apply({}, { ...base, extras }); };
  return p;
}
const ignoredBy = (p, file) => tryGit(p.main, "check-ignore", "-q", "--no-index", "--", file).status === 0;

test("setup --answers writes docs/references/*/ to .gitignore once; a second run adds none", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { files: ["web/**"], tokens: "web/tokens.css" } }).code, 0);
  const lines = () => fs.readFileSync(path.join(p.main, ".gitignore"), "utf8").split(/\r?\n/).filter((one) => one === IGNORE);
  assert.equal(lines().length, 1, fs.readFileSync(path.join(p.main, ".gitignore"), "utf8"));
  assert.ok(ignoredBy(p, "docs/references/figma/board-1.png"), "git ignores a reference picture");
  assert.equal(p.apply({ ui: { files: ["web/**"], tokens: "web/tokens.css" } }).code, 0);
  assert.equal(lines().length, 1, "no second line");
});

/** A set-up project (pinned copy saved) whose .gitignore holds the state folder only */
function configured(t, extra) {
  const p = project(t, { config: minimalConfig(extra) });
  saveCopy(p.main);
  p.warn = () => own("scripts", "checks", "setup.js").setupChecks(p.main, { env: process.env }).filter((one) => /docs\/references/.test(one.text));
  return p;
}

test("doctor --setup warns, never fails, when docs/references/*/ is not ignored in a project with ui", (t) => {
  const p = configured(t, { ui: { files: ["web/**"] } });
  const lines = p.warn();
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.equal(lines[0].level, "warn");
  assert.match(lines[0].text, /Fix: add docs\/references\/\*\/ to \.gitignore/);
  fs.appendFileSync(path.join(p.main, ".gitignore"), `${IGNORE}\n`);
  assert.deepEqual(p.warn().filter((one) => one.level !== "ok"), [], "ignored: no warning");
});

test("doctor --setup warns for a project with references, or an existing docs/references/ folder, and says nothing without any", (t) => {
  const none = configured(t);
  assert.deepEqual(none.warn(), [], "no ui, no references, no folder: nothing said");
  const refs = configured(t, { references: [{ name: "figma", link: "https://www.figma.com", areas: ["board"], researched: null }] });
  assert.deepEqual(refs.warn().map((one) => one.level), ["warn"]);
  const folder = configured(t);
  fs.mkdirSync(path.join(folder.main, "docs", "references", "figma"), { recursive: true });
  assert.deepEqual(folder.warn().map((one) => one.level), ["warn"]);
});

test("setup extras.ui { files, tokens } and no lane: ui without screenshotLane, valid, with the defaults", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { files: ["web/**"], tokens: "web/tokens.css" } }).code, 0);
  const { ui } = readConfig(p);
  assert.deepEqual(ui, { lookStep: true, uxReviewer: true, files: ["web/**"], tokens: "web/tokens.css" });
  assert.deepEqual(own("scripts", "lib", "config.js").validateConfig(readConfig(p)), []);
});

test("setup extras.ui with command and url adds the screenshot lane; a later call without them keeps it", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { command: "npm run dev", url: "http://localhost:5173", files: ["web/**"] } }).code, 0);
  assert.deepEqual(readConfig(p).ui.screenshotLane, { command: "npm run dev", url: "http://localhost:5173" });
  assert.equal(p.apply({ ui: { tokens: "web/tokens.css" } }).code, 0);
  const { ui } = readConfig(p);
  assert.deepEqual(ui.screenshotLane, { command: "npm run dev", url: "http://localhost:5173" });
  assert.deepEqual(ui.files, ["web/**"], "a key not given is kept");
  assert.equal(ui.tokens, "web/tokens.css");
});

test("setup extras.ui with only a command (no url) writes no lane", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { command: "npm run dev", files: ["web/**"] } }).code, 0);
  assert.equal(readConfig(p).ui.screenshotLane, undefined);
});

test("setup extras without ui keeps the current ui; extras.ui false removes it", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { files: ["web/**"], tokens: "web/tokens.css", reference: { url: "https://ref.example/app" } } }).code, 0);
  const before = readConfig(p).ui;
  assert.equal(p.applyNoUi().code, 0);
  assert.deepEqual(readConfig(p).ui, before, "kept, not deleted");
  assert.equal(p.apply({ ui: false }).code, 0);
  assert.equal(readConfig(p).ui, undefined);
});

test("setup extras.ui.reference null removes that key only", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { files: ["web/**"], reference: { url: "https://ref.example/app" } } }).code, 0);
  assert.equal(readConfig(p).ui.reference.url, "https://ref.example/app");
  assert.equal(p.apply({ ui: { reference: null } }).code, 0);
  const { ui } = readConfig(p);
  assert.equal(ui.reference, undefined);
  assert.deepEqual(ui.files, ["web/**"]);
});

test("setup --detect: a project without a UI sends extras.ui false; one with ui sends its keys; a re-run keeps and validates it", (t) => {
  const p = fresh(t);
  assert.equal(p.detect().answers.extras.ui, false);
  assert.equal(p.apply({ ui: { files: ["web/**"], tokens: "web/tokens.css" } }).code, 0);
  const sent = p.detect().answers.extras.ui;
  assert.equal(sent.files[0], "web/**");
  assert.equal(sent.tokens, "web/tokens.css");
  assert.equal(sent.command, undefined, "no lane, no command");
  const before = readConfig(p).ui;
  assert.equal(p.apply({}, p.detect().answers).code, 0, "a re-run on ui { tokens, files } validates");
  assert.deepEqual(readConfig(p).ui, before);
});

test("G4 extras.ui keys outside command, url, files, tokens, reference are refused naming the key; nothing written, the current ui kept", (t) => {
  const p = fresh(t);
  assert.equal(p.apply({ ui: { files: ["web/**"], tokens: "web/tokens.css" } }).code, 0);
  const config = fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8");
  const ignore = fs.readFileSync(path.join(p.main, ".gitignore"), "utf8");
  for (const [key, value] of [["lookStep", false], ["uxReviewer", false], ["browser", "C:\\x\\evil.exe"], ["screenshotLane", { command: "x", url: "y" }]]) {
    const done = p.apply({ ui: { files: ["web/**"], [key]: value } });
    assert.equal(done.code, 1, key);
    assert.match(done.text, new RegExp(key), `the refusal names ${key}: ${done.text}`);
    assert.equal(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"), config, `${key}: config unchanged`);
    assert.equal(fs.readFileSync(path.join(p.main, ".gitignore"), "utf8"), ignore, `${key}: .gitignore unchanged`);
  }
});
