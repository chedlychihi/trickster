// #1265 values 7 and 8 (docs/specs/risk-follows-change.md and its data file). Interfaces: the head comment of
// test/merge/risk-follows.test.js. `mayMerge` is called in process: the caller is ctx.caller, `got` is what `ready` found.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { template } = require("../helpers/carry-repo");
const { carrying } = require("../helpers/carry-merge");
const { lanesOf } = require("../helpers/merge-gate");
const { say } = require("../helpers/merge-train");
const { chatProject, row } = require("../helpers/switch-chat");
const { cli } = require("../helpers/switch");
const { PIN, gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const AC = require("../../scripts/ship/approval-carry");
const AM = require("../../scripts/ship/auto-merge");
const { openStore } = require("../../scripts/story/store");
const { appendFact } = require("../../scripts/story/facts");
const { parseConfig, loadConfig } = require("../../scripts/lib/config");

const T = { timeout: 60000 };
const tpl = template();
test.after(tpl.dispose);
const SETTINGS = "trickster.config.json";

const base = () => ({ version: 22, trickster: PIN,
  lanes: [{ name: "unit", command: "node --test test/unit/**/*.test.js test/extra/a.test.js", files: ["src/**", "test/unit/old.test.js"], testGlob: "test/glob/**/*.test.js" },
    { name: "e2e", command: "node --test test/e2e/a.test.js", files: ["e2e/**"] }],
  fallbackLane: "unit" });
const text = (change = () => {}) => { const config = base(); change(config); return `${JSON.stringify(config, null, 2)}\n`; };
const addFile = (...files) => (config) => config.lanes[0].files.push(...files);
const NEW = "test/unit/new.test.js";

/** main holds the settings file; the branch merged it in and holds a risky file, approved at A */
function approved(t, first = text()) {
  const r = tpl.copy(t);
  r.onMain("settings", { [SETTINGS]: text() }); r.mergeIn();
  r.put("app/hooks/guard.js", "// guard\n"); r.put(SETTINGS, first);
  const A = r.commit("risky work");
  const carried = (sha, config = {}) => AC.carryOf({ root: r.work, config }, { base: "main", headSha: sha, pr: r.pr(sha), role: "security", verdictShas: { security: A }, local: true });
  const head = (settings) => { r.git("reset", "-q", "--hard", A); r.put(SETTINGS, settings); r.git("commit", "-q", "-am", "settings"); return r.git("rev-parse", "HEAD"); };
  return { r, A, carried, head };
}

test("value 7: a moved version and test files the lane runs are ordinary, main's own change left out", T, (t) => {
  const { r, carried, head } = approved(t);
  const rows = {
    "a test file the command runs": text(addFile(NEW)),
    "a test file the testGlob runs": text(addFile("test/glob/new.test.js")),
    "a test file added to testGlob that the command runs": text((c) => { c.lanes[0].testGlob = [c.lanes[0].testGlob, "test/extra/a.test.js"]; }),
    "version up": text((c) => { c.version = 23; }),
    "version up and a test file": text((c) => { c.version = 23; addFile(NEW)(c); }),
  };
  const wrong = [];
  for (const [name, settings] of Object.entries(rows)) {
    parseConfig(settings, name); // the fixture is a config the reader takes
    const got = carried(head(settings));
    if (!got.carried) wrong.push(`${name}: ${got.why}`);
  }
  assert.deepEqual(wrong, []);
  head(text(addFile(NEW)));
  r.onMain("main changes a command", { [SETTINGS]: text((c) => { c.lanes[1].command = "node --test test/e2e/b.test.js"; }) });
  const got = carried(r.mergeIn());
  assert.equal(got.carried, true, `main's own change merged in: ${got.why}`);
});

test("value 7: every other settings change is risky (guard)", T, (t) => {
  const { r, carried, head } = approved(t);
  const lane = (name) => ({ name, command: "node x.js", files: [`${name}/**`] });
  const changes = {
    "a source file added": addFile("web/app.js"),
    "** added": addFile("**"),
    "a test pattern added": addFile("test/more/**"),
    "a test file nothing of the lane runs": addFile("test/other/x.test.js"),
    "a test file only another lane runs": addFile("test/e2e/a.test.js"),
    "an entry moved": (c) => c.lanes[0].files.reverse(),
    "an entry removed": (c) => c.lanes[0].files.pop(),
    "an entry doubled": addFile("test/unit/old.test.js"),
    "an entry renamed": (c) => { c.lanes[0].files[1] = NEW; },
    "a lane added": (c) => c.lanes.push(lane("more")),
    "a lane removed": (c) => c.lanes.pop(),
    "a lane renamed": (c) => { c.lanes[1].name = "other"; },
    "lanes moved": (c) => c.lanes.reverse(),
    "a lane doubled": (c) => c.lanes.push(c.lanes[1]),
    "command": (c) => { c.lanes[0].command = "node -e 0"; },
    "parts": (c) => { c.lanes[0].parts = 2; },
    "timeoutMinutes": (c) => { c.lanes[0].timeoutMinutes = 1; },
    "fallbackLane": (c) => { c.fallbackLane = "e2e"; },
    "a lane under extensions": (c) => { c.extensions = [{ kind: "lane", ...lane("more") }]; },
    "version down": (c) => { c.version = 21; },
  };
  const rows = { ...Object.fromEntries(Object.entries(changes).map(([name, change]) => [name, text(change)])),
    "unreadable": "{ not json\n",
    "a change hidden in a key written twice": text().replace('"command": "node --test test/unit', '"command": "node -e 0",\n      "command": "node --test test/unit') };
  const wrong = Object.entries(rows).filter(([, settings]) => carried(head(settings)).carried).map(([name]) => name);
  assert.deepEqual(wrong, [], "stayed");
  const ordinary = head(text(addFile(NEW)));
  for (const config of [{ runtime: { protected: [SETTINGS] } }, { prGate: { router: { riskyPaths: [SETTINGS] } } }]) assert.equal(carried(ordinary, config).carried, false, JSON.stringify(config));
  const broken = approved(t, "{ not json\n");
  assert.equal(broken.carried(broken.head(text())).carried, false, "unreadable on the approved side");
});

// the fixture lanes are no `node --test` runners, which a testGlob needs: lane A names its test files in its command
const testGlobbed = () => lanesOf().map((lane) => (lane.name === "A" ? { ...lane, command: `${lane.command} "A/**/*.test.js"` } : lane));
const RISKY_GOT = { story: { route: { path: "risky" } }, profile: { knobs: { review: "risky" } } };
const NORMAL_GOT = { story: { route: { path: "normal" } }, profile: { knobs: { review: "normal" } } };

/** PR 1 changes the settings file, PR 2 a risky file, PR 3 a workflow, PR 4 a permission file; autoMerge on */
function merges(t) {
  const p = carrying(t, { prs: 4, lanes: testGlobbed(), files: { 1: { "A/one.txt": "one\n" }, 2: { "app/hooks/g.js": "// g\n" }, 3: { ".github/workflows/x.yml": "a: 1\n" }, 4: { ".claude/settings.json": "{}\n" } } });
  p.env.TRICKSTER_AGENT = "";
  p.switch = (name, value, env = {}) => cli(["switch", name, value], p.wt, { ...p.env, ...env });
  assert.equal(p.switch("autoMerge", "on").status, 0);
  p.settings = (change) => p.onBranch(1, () => {
    const config = JSON.parse(fs.readFileSync(path.join(p.wt, SETTINGS), "utf8"));
    change(config);
    put(p.wt, SETTINGS, `${JSON.stringify(config, null, 2)}\n`);
    gitIn(p.wt, "commit", "-qam", "settings");
  });
  /** mayMerge as merge calls it → null (may merge) or the refusal's words */
  p.may = (number, got, { caller = null, head = p.heads[number - 1] } = {}) => {
    const config = loadConfig(p.main);
    try { AM.mayMerge({ root: p.main, config, caller }, { config }, { number, headRefOid: head, headRefName: `feature/pr${number}`, baseRefName: "main", title: `PR ${number} change` }, got); return null; } catch (error) { return error.message; }
  };
  p.away = (on) => {
    if (!on) { p.git("config", "--local", "--unset", "trickster.mode"); p.git("config", "--local", "--unset", "trickster.awayUntil"); return; }
    p.git("config", "--local", "trickster.mode", "away");
    p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  };
  return p;
}

test("value 7: a pull request with an ordinary settings change may merge by itself, not in Away or a train, and is read again at a new head", T, (t) => {
  const p = merges(t);
  const head = p.settings((c) => c.lanes[1].files.push("A/new.test.js"));
  p.away(true);
  assert.notEqual(p.may(1, NORMAL_GOT, { head }), null, "Away");
  p.away(false);
  assert.equal(p.may(1, NORMAL_GOT, { head }), null);
  const moved = p.settings((c) => { c.lanes[1].command = "node -e 0"; });
  assert.match(String(p.may(1, NORMAL_GOT, { head: moved })), /trickster\.config\.json/);
});

test("value 7: merge --auto takes it end to end without a security review", T, (t) => {
  const p = merges(t);
  const head = p.settings((c) => c.lanes[1].files.push("A/new.test.js"));
  p.verdict(1, "card-reviewer", "APPROVED", head);
  p.train(["--auto"]);
  assert.equal(p.states()[1], "OPEN", "a merge train still leaves it out");
  p.asked("1 --auto");
  const run = p.run("merge", ["1", "--auto"]);
  assert.equal(run.status, 0, say(run));
  assert.equal(p.states()[1], "MERGED");
});

test("value 8: riskyMerge lets a risky PR merge by day; every stop of the user's stays", T, (t) => {
  const p = merges(t);
  assert.match(String(p.may(2, RISKY_GOT)), /risky/, "off by default");
  assert.notEqual(p.switch("riskyMerge", "on", { TRICKSTER_AGENT: "builder" }).status, 0, "an agent never sets it");
  const on = p.switch("riskyMerge", "on");
  assert.equal(on.status, 0, say(on));
  assert.equal(p.may(2, RISKY_GOT), null, "on, by day");
  assert.match(String(p.may(2, RISKY_GOT, { caller: "builder" })), /main conversation/, "asked by an agent");
  for (const number of [3, 4]) assert.match(String(p.may(number, RISKY_GOT)), /never merges a config or workflow change/);
  openStore(p.wt).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === 2 ? { ...one, route: { path: "risky", by: "owner" }, link: { pr: 2, branch: "feature/pr2" } } : one)) } }));
  put(p.state, "view.json", JSON.stringify({ at: new Date().toISOString(), prs: { 2: { state: "OPEN", branch: "feature/pr2" } }, branches: {} }));
  appendFact(path.join(p.state, "facts.jsonl"), { story: "2", kind: "approved", by: "hook", data: { sha: p.heads[1] } });
  const next = () => { const run = p.run("next", ["2"]); assert.equal(run.status, 0, say(run)); return run.stdout; };
  assert.match(next(), /trickster merge 2[^]*Yours: nothing/, "on, by day: next agrees with the gate");
  p.away(true);
  assert.notEqual(p.may(2, RISKY_GOT), null, "never in Away");
  assert.match(next(), /say yes to the merge/, "Away: next agrees with the gate");
  p.away(false);
  const tagged = p.run("story", ["set", "2", "--tag", "ship-blocker"]);
  assert.equal(tagged.status, 0, say(tagged));
  assert.match(String(p.may(2, RISKY_GOT)), /ship-blocker/);
  assert.equal(p.run("story", ["set", "2", "--tag", "none"]).status, 0);
  assert.equal(p.may(2, RISKY_GOT), null);
  assert.equal(p.switch("riskyMerge", "off").status, 0);
  assert.match(String(p.may(2, RISKY_GOT)), /risky/, "turned off during the wait: the second call refuses");
  assert.equal(p.switch("riskyMerge", "on").status, 0);
  assert.equal(p.switch("autoMerge", "off").status, 0);
  assert.throws(() => AM.enabled({ root: p.main }), /autoMerge is off/);
});

test("value 8: riskyMerge is off by default, the user's only, and set by the chat words alone", T, (t) => {
  const p = chatProject(t);
  const own = row("riskyMerge");
  assert.ok(own, "no riskyMerge switch");
  assert.deepEqual([own.type, own.default, own.owner, Boolean(own.awayOk)], ["onoff", "off", true, false]);
  p.say("please turn risky merge on when you are done");
  p.unchanged("a longer message");
  p.away();
  p.say("risky merge on");
  p.unchanged("held in Away");
  p.git("config", "--local", "--unset", "trickster.mode"); p.git("config", "--local", "--unset", "trickster.awayUntil");
  assert.match(p.say("risky merge on").context, /risky merge: on/i);
  assert.equal(p.saved().riskyMerge.value, "on");
  p.say("risky merge off");
  assert.notEqual(p.saved()?.riskyMerge?.value, "on");
});
