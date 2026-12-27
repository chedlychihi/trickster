// #863 (docs/specs/builder-check-profile.md, Test plan 2, 4, 7, 8): the builder's own check follows the work profile.
// The card's rules (`trickster story card rules builder`, cards.js rules()) print one `Before you finish` line per
// builderCheck value; the line and the proof list are read from the text, never run. Choices of this test (the spec
// leaves them open): the profile comes from config.work (work.default, no clone setting), the story id stays the
// literal `<id>` like the other card placeholders, and the OS line in the proof list reads `OS: <os>; lanes not run on linux`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN, projectTemplate, minimalConfig } = require("../helpers/project");

const T = { timeout: 60000 };
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
const template = projectTemplate({ config: minimalConfig({ project: { name: "x", owner: "t", brief: "A shop." }, branches: { base: "main" }, prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] } }) });
test.after(() => { template.check(); template.dispose(); });

/** the builder card's rules for a project whose normal profile has this builderCheck */
function card(t, builderCheck, builderCheckOn = "pc") {
  const p = template.copy(t);
  const { FORMAT, withDefaults } = lib("lib", "config");
  const config = withDefaults({ version: FORMAT, trickster: PIN, project: { name: "x", brief: "A shop." }, prGate: { ci: "github" }, work: { default: "normal", profiles: { normal: { builderCheck, builderCheckOn } } } });
  return lib("story", "cards").rules("builder", { root: p.main, config, scratchpad: "/s" });
}

test("a related profile's card asks for the early-tests and area check after the last commit (#1306 value 4)", T, (t) => {
  const text = card(t, "related");
  assert.doesNotMatch(text, /\{\{/, "every placeholder is replaced");
  assert.match(text, /after your last commit[^\n]*trickster check --no-post --story <id>/);
  assert.match(text, /early tests and the area check only, no lane, on GitHub and PC routes/);
  assert.match(text, /`--here` runs the larger check on this PC once/);
  assert.doesNotMatch(text, /check --light/);
  assert.match(text, /only the affected test files/);
  assert.match(text, /touched lanes: not required by profile/i);
});

test("a touched profile's card prints `trickster check --no-post --story <id>`, the only check a builder runs", T, (t) => {
  const text = card(t, "touched");
  assert.match(text, /trickster check --no-post --story <id>/);
  assert.doesNotMatch(text, /check --all/);
  assert.doesNotMatch(text, /check --light/);
  assert.doesNotMatch(text, /Never run `npm test` or `trickster check` while building/);
  assert.match(text, /touched lanes:/);
});

test("an all profile's card prints `trickster check --all --no-post --story <id>` (#904: the row needs the story)", T, (t) => {
  const text = card(t, "all");
  assert.match(text, /trickster check --all --no-post --story <id>/);
  assert.doesNotMatch(text, /check --light/);
});

test("the touched card says the builder fixes a red lane, never reports DONE red, names a lane red on main and lists failing test names", T, (t) => {
  const text = card(t, "touched");
  assert.match(text, /fix(es)? (a|the) red (touched )?lane/i);
  assert.match(text, /never (report )?DONE (with a )?red/i);
  assert.match(text, /red on main/i);
  assert.match(text, /failing test names/i);
});

test("agents/builder.md fixes a red touched lane, never reports DONE red, and forbids check --light for a builder", () => {
  const builder = read("agents", "builder.md");
  assert.match(builder, /fix(es)? (a|the) red (touched )?lane/i);
  assert.match(builder, /never (report )?DONE (with a )?red/i);
  assert.match(builder, /never[^\n]{0,80}check --light/i);
  assert.doesNotMatch(builder, /Run `trickster check --light --story <id>` yourself/);
});

test("a new profile's card prints the end check and says it runs only the added or changed test files (#973)", T, (t) => {
  const text = card(t, "new");
  assert.match(text, /trickster check --no-post --story <id>/);
  assert.match(text, /only the test files (your|the) branch added or changed/i);
  assert.doesNotMatch(text, /every lane your changed files select/);
});

test("a new profile's card says where the end check runs: GitHub or this PC (#1260)", T, (t) => {
  assert.match(card(t, "new", "github"), /end check: on GitHub/);
  assert.match(card(t, "new", "pc"), /end check: on this PC/);
});

test("a none profile's card has no check command and says built needs only the commit (#973)", T, (t) => {
  const text = card(t, "none");
  assert.doesNotMatch(text, /trickster check --(no-post|all)/);
  assert.match(text, /needs only the commit/i);
  assert.match(text, /touched lanes: not required by profile/i);
});

test("the card's proof list names the OS and the lanes this OS cannot run", T, (t) => {
  assert.match(card(t, "touched"), /OS: [^;\n]+; lanes not run on linux/);
});

test("both settings name the PC first; GitHub names its duration and the sole Windows run", T, (t) => {
  for (const where of ["pc", "github"]) {
    const text = card(t, "touched", where);
    assert.match(text, /affected test files.*PC.*first/i);
    assert.match(text, /only run on Windows before the merge/i);
    assert.match(text, where === "github" ? /GitHub.*3 to 8 minutes/ : /PC.*time.*lanes/i);
  }
});

// transitional (spec Test plan 8): removed once the wording is stable
test("no doc line says 'only the affected test files' without the profile condition", () => {
  const lines = [["agents", "builder.md"], ["skills", "orchestrate", "job-card.md"], ["skills", "feature-build", "SKILL.md"], ["rules", "feature-spec.md"], ["CLAUDE.md"]]
    .flatMap((file) => read(...file).split("\n").map((line) => ({ file: file.join("/"), line })))
    .filter(({ line }) => /only the affected test|locally only the affected tests|run only the affected test files|affected test files only/i.test(line));
  const bare = lines.filter(({ line }) => !/profile|builderCheck/i.test(line));
  assert.deepEqual(bare.map(({ file, line }) => `${file}: ${line.trim()}`), []);
});
