// spec story-list-line, values 4, 6 and 7, journey next-start (#1191): why a story above the line does not start,
// no start below the line, and what happens when the line is reached. The story CLI, the real hooks and a Codex job with a
// fake codex, in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, CARD } = require("../helpers/facts-kept");
const { fixture, CARD: JOB_CARD } = require("../helpers/codex");
const { ROOT } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { saveCard } = require("../../scripts/story/cards");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { seedState, entry, ghEnv } = require("../helpers/switch");
const SR = require("../helpers/spec-ready");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 180000 };

/** What the main conversation reads: the line, the status and the orchestrator's check */
const report = (p) => [p.ok("line"), p.ok("status", "--no-file"), p.ok("orchestrate", "--no-status")].join("\n");
/** One line of the report names the story and says `reason` */
const says = (text, id, reason) => assert.ok(text.split("\n").some((line) => new RegExp(`#${id}(?!\\d)`).test(line) && line.includes(reason)), `#${id} says "${reason}":\n${text}`);
const shared = (p, ...ids) => ids.forEach((id) => saveCard(p.state, id, JOB_CARD.replace("`value.js`", "`docs/shared.md`")));
const started = (p, id, role = "builder") => { const done = p.start(role, CARD(id)); assert.equal(done.status, 0, done.stderr); };
const below = (p, result, id) => {
  assert.equal(result.status, 2, `#${id} started below the line: ${result.stdout}${result.stderr}`);
  assert.ok(result.stderr.includes(`#${id} is below the line: trickster story move ${id} above --why "<reason>"`), result.stderr);
};

test("journey next-start: held, waiting, without spec and sharing a file each keep their place and say the first reason; the next one starts", T, (t) => {
  const p = world(t, { n: 4 }); // #1 held, #2 shares a file, #3 free, #4 waits for #7
  p.ok("add", "Runs é", "--kind", "docs"); // #5
  p.ok("add", "No spec é", "--kind", "feature"); // #6
  p.ok("add", "Later é", "--kind", "docs"); // #7, below the line
  p.ok("set", "4", "--after", "7");
  shared(p, 1, 2, 5);
  p.ok("line", "after", "6", "--goal", "Safe agents");
  started(p, 5);
  p.ok("hold", "1", "the owner said wait é", "--ask");
  const text = report(p);
  says(text, 1, "on hold: the owner said wait é"); // held comes before the shared file
  says(text, 2, "shares docs/shared.md with");
  says(text, 4, "waits for");
  says(text, 6, "no agreed spec");
  assert.match(text, /next: #3(?!\d)/, "the third starts");
  started(p, 3);
});

/** #1 held, #2 waits for #5 below the line, #3 has no spec, #4 builds */
function turns(t) {
  const p = world(t, { n: 3, kind: "feature" });
  for (const title of ["Runs é", "Later é"]) p.ok("add", title, "--kind", "docs"); // #4, #5
  p.ok("set", "2", "--after", "5");
  p.ok("line", "after", "4");
  started(p, 4);
  p.ok("hold", "1", "the owner said wait é", "--ask");
  return p;
}

test("#1492 A: by day the turn's story without a spec is next for its question rounds, also while another builds", T, (t) => {
  const p = turns(t);
  for (const text of [p.ok("line"), p.ok("orchestrate", "--no-status")]) assert.match(text, /next: #3 Story 3 é: its question rounds\r?$/m, text);
});

test("#1492 A: with no place free no story is next for its question rounds; a free place brings the line", T, (t) => {
  const p = turns(t), file = path.join(p.main, "trickster.config.json");
  const cap = (inFlight) => fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), stories: { caps: { inFlight } } }));
  cap(1);
  assert.doesNotMatch(p.ok("line"), /question rounds/);
  cap(2); // a place is free again
  assert.match(p.ok("line"), /next: #3 Story 3 é: its question rounds/);
});

test("journey next-start: a prepared story (a branch, no work on it) takes no place, is next and reads ready", T, (t) => {
  const p = world(t, { n: 2 });
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), stories: { caps: { inFlight: 1 } } }));
  p.ok("line", "after", "2");
  const stories = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(stories, "utf8"));
  list.items[0].link = { pr: null, branch: "feature/a-1-spec" };
  fs.writeFileSync(stories, JSON.stringify(list));
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ prs: {}, branches: { "feature/a-1-spec": { head: "a".repeat(40), ahead: 1 } } }));
  assert.match(report(p), /next: #1(?!\d)/);
  assert.match(p.ok("orchestrate", "--ready"), /^#1 \([^)]*\): ready\b/m);
});

test("journey next-start: with every place taken a ready story says so", T, (t) => {
  const p = world(t, { n: 2 });
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), stories: { caps: { inFlight: 1 } } }));
  p.ok("line", "after", "2");
  started(p, 1);
  says(report(p), 2, "all places taken");
});

test("journey next-start: below the line a builder, a test writer and a resumed agent are refused with the command; a hotfix and a story with its own open PR start", T, (t) => {
  const p = world(t, { n: 5 });
  // the hotfix kind as the hotfix skill makes it: like a chore, so the spec gate asks #6 nothing, as it asks the docs stories #3 and #5
  const config = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), extensions: [{ kind: "kind", name: "hotfix", like: "chore" }] }));
  const store = openStore(p.main);
  p.ok("add", "Live is broken é", "--kind", "fix"); // #6, made a hotfix as the hotfix skill's list holds it
  const file = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...list, items: list.items.map((item) => (item.id === 6 ? { ...item, kind: "hotfix" } : item)) }));
  store.record({ story: "5", kind: "pr", by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ prs: { 7: { state: "OPEN", branch: "feature/x" } }, branches: {} }));
  p.ok("line", "after", "1");
  for (const role of ["builder", "test-writer"]) below(p, p.start(role, CARD(2)), 2);
  below(p, p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "builder", resume: "b-1", prompt: CARD(2) } }), 2);
  assert.equal(p.factsOf("agent-started", 2).length, 0);
  for (const [id, role] of [[6, "test-writer"], [5, "builder"]]) started(p, id, role);
  p.ok("move", "2", "above", "--why", "asked for é");
  started(p, 2);
});

test("journey next-start: a Codex job below the line is refused with the command and starts nothing", T, (t) => {
  const p = fixture(t);
  const cli = (...args) => require("node:child_process").spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  p.store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Above é", kind: "docs" })); // #2
  for (const args of [["move", "2", "first"], ["line", "after", "2"]]) { const done = cli(...args); assert.equal(done.status, 0, done.stderr); }
  const done = p.run(["run", "1"]);
  assert.notEqual(done.status, 0, done.stdout);
  assert.ok((done.stdout + done.stderr).includes('#1 is below the line: trickster story move 1 above --why "<reason>"'), done.stdout + done.stderr);
  assert.equal(openStore(p.main).read().facts.filter((fact) => fact.kind === "codex-started").length, 0);
});

/** Stories 1 and 2 (above the line), 3 … 9 below it */
function reached(t) {
  const p = world(t, { n: 9 });
  p.ok("line", "after", "2");
  return p;
}

test("journey next-start: line reached by day names the next five stories with their estimates, and not while one still runs", T, (t) => {
  const p = reached(t);
  p.ok("end", "1", "answered", "--why", "built é");
  started(p, 2);
  assert.doesNotMatch(p.ok("orchestrate", "--no-status"), /Line reached/, "#2 still runs");
  p.ok("end", "2", "answered", "--why", "built é");
  const text = p.ok("orchestrate", "--no-status");
  const line = /Line reached: 2 of 2 done\. Next in the list: (.+)/.exec(text);
  assert.ok(line, text);
  assert.deepEqual([...line[1].matchAll(/#(\d+)/g)].map((found) => Number(found[1])), [3, 4, 5, 6, 7]);
  assert.equal((line[1].match(/\d+ min/g) || []).length, 5, `an estimate each: ${line[1]}`);
});

for (const away of ["night run", "Away"]) {
  test(`journey next-start: ${away}, when nothing above the line can start: no new build and the gaps, no specs to write`, T, (t) => {
    const p = world(t, { n: 2 }); // #1 will be held
    for (const n of [3, 4, 5, 6]) p.ok("add", `Feature ${n} é`, "--kind", "feature"); // no agreed spec
    p.ok("line", "after", "3"); // #3: at its turn, without a spec
    p.ok("end", "2", "answered", "--why", "built é");
    p.ok("hold", "1", "waits for a key é", "--ask");
    p.ok("idea", "Gap lost note é", "--gap"); // #7
    if (away === "Away") {
      p.git("config", "trickster.mode", "away");
      p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
    } else {
      const trust = require(path.join(ROOT, "scripts", "lib", "main-checkout.js")).trustDir(p.main);
      fs.mkdirSync(trust, { recursive: true });
      fs.writeFileSync(path.join(trust, "switches.json"), JSON.stringify({ nightRun: { value: "12:00", at: new Date().toISOString(), by: "owner" } }));
    }
    const text = p.ok("orchestrate", "--no-status");
    assert.match(text, /^Line reached: no new build\. Open workflow gaps: Gap lost note é \(#7\)\.( Gaps: [^\n]*list\.)?\r?$/m, text);
    assert.doesNotMatch(text, /question rounds/, "by day only");
    below(p, p.start("builder", CARD(4)), 4);
  });
}

test("an idea is refused with today's command to take it in, and that command works", T, (t) => {
  const p = world(t, { n: 1 });
  p.ok("line", "after", "1");
  p.ok("idea", "A wish é"); // #2
  const held = p.start("builder", CARD(2));
  assert.equal(held.status, 2, held.stderr);
  assert.match(held.stderr, /#2 is below the line: trickster story accept 2(?! --why)/);
  p.ok("accept", "2");
});

test("a format that shipped is no clash, also when the config's version stays behind", T, (t) => {
  const p = world(t, { n: 2 });
  const file = path.join(p.main, "trickster.config.json");
  const { FORMAT } = require("../../scripts/lib/config");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), version: FORMAT - 2 }));
  const claims = (id) => saveCard(p.state, id, require("../helpers/card").cardFor([`own${id}.js`], { risk: [] }).replace(/rounds once/g, `adds FORMAT ${FORMAT}`));
  claims(1); claims(2);
  p.ok("line", "after", "2");
  started(p, 1);
  assert.doesNotMatch(report(p), /config FORMAT/);
});

const HELD = "risky: its spec needs your yes";

/** Story #1: an agreed risky feature above the line, its spec's Owner line as `owner` says; the night run on */
function risky(t, owner) {
  const env = {};
  const p = storyProject(t, {}, env);
  Object.assign(env, ghEnv(p.dir));
  p.ok("add", "Risky é", "--kind", "feature");
  p.ok("line", "after", "1");
  const spec = SR.readySpec(p, 1, { owner, parts: { Touches: "- `src/s1.js`" } });
  // read as its builder too, so nothing but the Owner line can hold it
  const read = require("../../scripts/story/store").openStore(p.main).record({ story: 1, kind: "critiqued", data: { branch: spec.branch, commit: spec.sha, spec: spec.file, pass: "builder", findings: 0 } });
  assert.equal(read.error, undefined);
  const file = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items[0] = { ...list.items[0], route: { path: "risky" }, agreed: true };
  fs.writeFileSync(file, JSON.stringify(list));
  seedState(trustDir(p.main), { nightRun: entry("12:00") });
  p.dayAgain = () => seedState(trustDir(p.main), {});
  p.next = () => {
    const done = require("node:child_process").spawnSync(process.execPath, [CLI, "next"], { cwd: p.main, env: { ...process.env, ...env }, encoding: "utf8", windowsHide: true, timeout: 120000 });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout;
  };
  return p;
}

test("journey night-start: in a night run the owner-agreed risky story is next and reads ready; Away or no night run holds it", T, (t) => {
  const p = risky(t, "agreed");
  assert.match(p.ok("line"), /next: #1(?!\d)/);
  assert.match(p.ok("orchestrate", "--ready"), /#1 \([^)]*\): ready, (done about \d\d:\d\d|spare)$/m);
  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
  says(p.ok("line"), 1, "risky route");
  p.git("config", "--unset", "trickster.mode");
  p.git("config", "--unset", "trickster.awayUntil");
  p.dayAgain();
  assert.match(p.ok("orchestrate", "--ready"), /#1 \([^)]*\): ready$/m, "by day the agreed spec counts too");
});

test("journey night-start: a spec with recommended answers holds the risky story: no call, and the start hook refuses both roles", T, (t) => {
  const p = risky(t, "unattended");
  says(p.ok("line"), 1, HELD); // the list's agreed mark is not the owner's yes
  assert.doesNotMatch(p.next(), /Start trickster:(test-writer|builder)/);
  for (const role of ["test-writer", "builder"]) {
    const started = SR.start(p, role);
    assert.ok(started.blocked && started.text.includes(HELD), `${role}: ${started.text}`);
  }
  p.dayAgain();
  assert.match(p.next(), /Start trickster:test-writer/, "by day the same spec is work to start");
});

test("journey night-start: a Codex job on a risky story without the owner's yes is refused", T, (t) => {
  const p = fixture(t, true, "patches", {}, { ready: false });
  put(p.main, "docs/specs/value.md", SR.specText(1, { at: p.git("rev-parse", "HEAD").trim().slice(0, 9), owner: "unattended" }));
  p.git("add", "-A"); p.git("commit", "-qm", "spec");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  fs.rmSync(p.store.factsFile, { force: true }); // no tests-written fact: the work has not begun
  const recorded = p.store.record({ story: 1, kind: "critiqued", data: { branch: "feature/a-1-value", spec: "docs/specs/value.md", pass: "builder", commit: p.git("rev-parse", "HEAD").trim(), findings: 0 } });
  assert.equal(recorded.error, undefined);
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, route: { path: "risky" } })) } }));
  seedState(trustDir(p.main), { nightRun: entry("12:00") });
  const done = p.run(["run", "1"]);
  assert.notEqual(done.status, 0, done.stdout);
  assert.ok((done.stdout + done.stderr).includes(HELD), done.stdout + done.stderr);
});
