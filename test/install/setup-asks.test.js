// #1211 (docs/features/install-and-update.md and docs/features/install-and-update.md, Test plan, journey setup-asks): setup reads its questions from
// `trickster settings --ready --json`, doctor and `trickster work` say how the clone works, the skill asks and names `how`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { cli } = require("../helpers/switch");
const { settingsProject } = require("../helpers/session-settings");

const ok = (done) => { assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); return done.stdout; };
const questionsOf = (data) => data.topics.flatMap((topic) => topic.questions);
const marked = (data, mark) => Object.fromEntries(questionsOf(data).map((one) => [one.id, one.options.filter((option) => option[mark]).map((option) => option.id).join()]));
const lineOf = (data, id) => data.sets.find((set) => set.id === id).line;

test("in an empty folder, without git or config, --ready --json gives every question with the shipped values", { timeout: 120000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü empty "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const data = JSON.parse(ok(cli(["settings", "--ready", "--json"], dir)));
  assert.deepEqual(data.sets.map((set) => set.id), ["balanced", "careful", "fast"]);
  assert.deepEqual(data.topics.map((topic) => topic.id), ["pace", "control", "agents", "messages"]);
  assert.deepEqual(marked(data, "now"), { pace: "few", stop: "85", refine: "ask", looks: "3", build: "sonnet", review: "sonnet", lines: "6", recap: "auto", cleanup: "on", runTokens: "off" });
  assert.match(lineOf(data, "balanced"), /2 jobs side by side.*85%/);
  assert.deepEqual(fs.readdirSync(dir), [], "reading writes nothing");
});

test("the Balanced line and the recommended answers follow the project and the set", { timeout: 120000 }, (t) => {
  const three = settingsProject(t, { work: { profiles: { normal: { builders: 3 } } } });
  assert.match(lineOf(JSON.parse(ok(three.settings(["--ready", "--json"]))), "balanced"), /3 jobs side by side/);
  const none = settingsProject(t, { work: { profiles: { normal: { builders: 0 } } } });
  const data = JSON.parse(ok(none.settings(["--ready", "fast", "--json"])));
  assert.match(lineOf(data, "balanced"), /the main conversation builds, one job at a time/);
  assert.equal(marked(data, "recommended").pace, "many");
  assert.ok(!questionsOf(data).some((one) => one.id === "looks"), "a config without ui has no screen question");
  const refused = none.set(["--ready", "looks=1"]);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /pace/, "names the valid ids");
});

test("doctor --setup and `work <profile>` say the profile and the number of own values that apply to it", { timeout: 120000 }, (t) => {
  const p = settingsProject(t);
  for (const [key, value] of [["work.profiles.turbo.messageLines", "3"], ["modes.usageCap", "75"], ["work.profiles.normal.recap", "ask"]]) ok(p.set([key, value]));
  const LINE = "works as: turbo, 2 values of your own (change it: /trickster:settings)";
  const work = ok(cli(["work", "turbo"], p.wt, { TRICKSTER_AGENT: "" }));
  assert.ok(work.split(/\r?\n/).includes(LINE), work);
  const doctor = cli(["doctor", "--setup"], p.wt).stdout;
  assert.ok(doctor.split(/\r?\n/).includes(`ok   ${LINE}`), doctor);
  assert.doesNotMatch(ok(cli(["work"], p.wt)), /works as/);
});

test("the setup questions come from --ready --json and are written with set --ready; the old question is gone, the description no longer", { timeout: 120000 }, () => {
  const read = (file) => fs.readFileSync(path.join(ROOT, "skills", "setup", file), "utf8");
  const skill = read("SKILL.md"), all = `${skill}\n${read("reference.md")}\n${read(path.join("..", "settings", "SKILL.md"))}`;
  assert.match(all, /settings --ready[^\n]*--json/);
  assert.match(all, /set --ready/);
  assert.match(skill, /skill `settings`/);
  assert.doesNotMatch(all, /^## How trickster works for you$[^]*^## How trickster works for you$/m, "one copy");
  assert.doesNotMatch(all, /speed or safety first\?/i);
  const description = /^description: "(.*)"/m.exec(skill)[1];
  assert.match(description, /or how it works/);
  assert.ok(description.length <= 182, `${description.length} characters: it was 182`);
});

test("the README keeps both ways to install, the release and the newest development version, each with --sparse", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  for (const version of ["stable", "main"]) assert.match(readme, new RegExp(`plugin marketplace add chedlychihi/trickster#${version} [^\\n]*--sparse \\.claude-plugin agents bin hooks rules scripts skills$`, "m"));
});

test("the change list of the spec's example, word for word", { timeout: 120000 }, (t) => {
  const p = settingsProject(t, { ui: { lookStep: true } });
  assert.deepEqual(ok(p.settings(["--ready", "fast", "lines=12"])).trim().split(/\r?\n/), [
    "After this: Fast, with your own message length",
    "jobs at once / stories: 2 / 6 -> 3 / 8 (work profile turbo)",
    "better versions of a screen: 3 -> 1",
    "message length: 6 -> 12 lines",
    "7 answers stay as they are",
  ]);
});

test("/trickster:settings is a skill of its own, listed, and no user text sends people to `setup how`", { timeout: 120000 }, () => {
  const read = (...file) => fs.readFileSync(path.join(ROOT, ...file), "utf8");
  const skill = read("skills", "settings", "SKILL.md");
  for (const word of ["/trickster:settings", "settings profile", "change how trickster works", "make trickster faster", "shorter messages"]) assert.ok(skill.includes(word), word);
  for (const file of [["skills", "where", "SKILL.md"], ["README.md"]]) assert.match(read(...file), /\/trickster:settings/, file.join("/"));
  assert.ok(require("../../scripts/story/workflow-map").ENTRIES.some((one) => one.id === "settings" || one.skill === "settings"), "the workflow map knows it");
  const texts = ["README.md"];
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach((one) => (one.isDirectory() ? walk(`${dir}/${one.name}`) : texts.push(`${dir}/${one.name}`)));
  for (const dir of ["skills", "rules", "agents", "hooks", "scripts", "bin", "docs/changes"]) walk(dir);
  assert.deepEqual(texts.filter((file) => /setup how\b/.test(read(file))), []);
});

test("#1260: where agents test is asked while nothing is set and the base checks on GitHub; the answer ends the question", { timeout: 120000 }, (t) => {
  const github = { prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] } };
  const placeOf = (p, ...set) => JSON.parse(ok(p.settings(["--ready", ...set, "--json"])));
  const p = settingsProject(t, github);
  for (const set of [[], ["careful"]]) {
    const data = placeOf(p, ...set);
    assert.equal(data.place?.question, "Where do agents test their finished work?");
    assert.deepEqual(data.place.options.map((one) => [one.id, one.recommended]), [["github", true], ["pc", false]]);
    assert.ok(!data.topics.some((topic) => topic.questions.some((one) => one.id === "place")), "apart from the topics");
  }
  assert.match(ok(p.settings(["--ready", "balanced"])), /^Nothing changes/, "no set carries a value for it");
  assert.match(ok(p.set(["--ready", "balanced", "place=pc"])), /where agents test: not chosen -> pc: in effect/);
  assert.equal(p.values()["work.profiles.normal.builderCheckOn"], "pc");
  ok(p.set(["--ready", "fast"]));
  assert.equal(p.values()["work.profiles.turbo.builderCheckOn"], "pc", "a later set keeps the answer");
  assert.equal(placeOf(p).place, undefined);

  assert.equal(placeOf(settingsProject(t, { prGate: { ci: "local" } })).place, undefined, "no GitHub checks");
  assert.equal(placeOf(settingsProject(t, { ...github, work: { profiles: { normal: { builderCheckOn: "github" } } } })).place, undefined, "the project chose");
});
