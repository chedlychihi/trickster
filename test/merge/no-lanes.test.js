// #1193 part A (docs/specs/never-stuck.md, values 1 to 4): a project without a lane is never green, the line names the way
// out, and that way works: the PR that adds the first lane is proven by it. Real CLI runs, a fake gh, a bare remote.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { templateSet, gitIn, ROOT } = require("../helpers/project");
const { gating, laneOf } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { seed } = require("../helpers/lanes");
const { secured } = require("../helpers/secured");
const { record } = require(path.join(ROOT, "scripts", "lanes", "approval.js"));

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const slow = { timeout: 240000 };
const LINE = /no lane in trickster\.config\.json/;
const CONFIG = "trickster.config.json";
const NONE = { lanes: [], fallbackLane: undefined };
const unlaned = (t, extra = {}) => gating(t, { template: tpls, ...NONE, ...extra });
const withTests = (p) => p.commit("package.json", '{"name":"shop","scripts":{"test":"node --test"}}\n');
const green = (p) => fs.existsSync(`${p.file}.statuses`) && fs.readFileSync(`${p.file}.statuses`, "utf8").includes("success");
/** the PR's own config with `change` on top, committed */
function changeConfig(p, change) {
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, CONFIG), "utf8"));
  return p.commit(CONFIG, `${JSON.stringify({ ...config, ...change }, null, 2)}\n`, "the first lane");
}

test("without a lane every check form and ship are red, post no status and name the project's test command as the lane to add", slow, (t) => {
  const p = unlaned(t);
  withTests(p);
  p.publish();
  fs.rmSync(`${p.file}.statuses`);
  for (const args of [["check"], ["check", "--light"], ["check", "--all"], ["check", "--no-post"], ["check", "--plan"], ["ship", ...p.args]]) {
    const ran = p.run(args[0], args.slice(1));
    assert.notEqual(ran.status, 0, `${args.join(" ")}: ${p.say(ran)}`);
    assert.match(p.say(ran), LINE, args.join(" "));
    assert.ok(p.say(ran).includes('"command":"npm test"'), `${args.join(" ")}: ${p.say(ran)}`);
    assert.equal(green(p), false, `${args.join(" ")} posted a green status`);
  }
});

test("a documents-only project: a docs change is red too, and the example check of the line works", slow, (t) => {
  const p = unlaned(t);
  p.commit("guide é.md", "Guide  \n=====\n\ntext\n\n");
  const ran = p.run("check");
  assert.notEqual(ran.status, 0, p.say(ran));
  const [command] = /git -c core\.whitespace=\S+ diff --check \w+ HEAD/.exec(p.say(ran)) || [];
  assert.ok(command, `the line gives the example: ${p.say(ran)}`);
  const example = () => spawnSync(command, { cwd: p.wt, shell: true, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(example().status, 0, example().stdout);
  p.commit("guide é.md", "Guide\n\n<<<<<<< HEAD\nmine\n");
  assert.notEqual(example().status, 0, "a conflict marker left in a document is found");
});

test("a merge without a lane is refused with the way out, over a green status of before", slow, (t) => {
  const p = unlaned(t);
  withTests(p);
  p.publish();
  const ran = p.merge();
  assert.notEqual(ran.status, 0, p.say(ran));
  assert.match(p.say(ran), LINE);
  assert.equal(p.merged(), false);
});

test("the merge train merges nothing without a lane", slow, (t) => {
  const p = train(t, [{}], { ...NONE, template: tpls });
  const ran = p.train();
  assert.match(p.say(ran), LINE);
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

test("the PR that adds the first lane is proven by its own lane and env.pass: refused unapproved, red when the lane is red, merged when green", slow, (t) => {
  const p = unlaned(t);
  const lane = laneOf("first", "src", ["src/**"]);
  p.commit("src/app.js", "BROKEN\n");
  changeConfig(p, { lanes: [lane], env: { pass: ["GATE_SECRET"] } });
  secured(p, { sha: p.publish() }); // a config change keeps its security review
  p.noApprovals();
  const unapproved = p.merge();
  assert.notEqual(unapproved.status, 0, p.say(unapproved));
  assert.match(p.say(unapproved), /first: .* with env\.pass GATE_SECRET/);
  assert.match(p.say(unapproved), /this PR's checkout/);
  assert.deepEqual(p.ran(), [], "an unapproved command never runs");

  record(p.trust, lane.command, ["GATE_SECRET"]);
  const red = p.merge({ GATE_SECRET: "x" });
  assert.notEqual(red.status, 0, p.say(red));
  assert.match(p.say(red), /lane first failed/);
  assert.equal(p.merged(), false);

  p.commit("src/app.js", "works\n");
  secured(p, { sha: p.publish() });
  const merged = p.merge({ GATE_SECRET: "x" });
  assert.equal(merged.status, 0, p.say(merged));
  assert.equal(p.merged(), true);
  assert.equal(p.logs().at(-1).secret, true, "the lane got the head's env.pass");
  assert.doesNotMatch(merged.stdout, /warning: lane/, "#1345: the PR's own lanes ran, so none is named as not run");
});

test("with only an own local check the merge runs it: refused unapproved or red, merged when green, a PR's first lane does not replace it", slow, (t) => {
  const own = laneOf("own", "src", []).command;
  const p = unlaned(t, { prGate: { localCheck: own } });
  p.commit("src/app.js", "BROKEN\n");
  changeConfig(p, { lanes: [laneOf("first", "none", ["src/**"])] });
  secured(p, { sha: p.publish() }); // a config change keeps its security review
  p.noApprovals();
  const unapproved = p.merge();
  assert.notEqual(unapproved.status, 0, p.say(unapproved));
  assert.match(p.say(unapproved), /approve local-check/);

  seed(p, [own]);
  const red = p.merge();
  assert.notEqual(red.status, 0, p.say(red));
  assert.equal(p.merged(), false, "a red local check stops the merge");

  p.commit("src/app.js", "works\n");
  secured(p, { sha: p.publish() });
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged));
  assert.equal(p.merged(), true);
  assert.deepEqual([...new Set(p.ran())], ["own"], "the base's local check is the proof");
});

test("doctor and the setup check say it early, their exit codes unchanged", slow, (t) => {
  const p = unlaned(t);
  withTests(p);
  const lane = { lanes: [laneOf("first", "src", ["src/**"])] };
  const runs = () => [p.run("doctor"), p.run("doctor", ["--setup"])];
  const [doctor, setup] = runs();
  assert.match(p.say(doctor), /^warning: no lane in /m);
  assert.match(p.say(setup), /^warn no lane in /m);
  changeConfig(p, lane);
  assert.deepEqual([doctor.status, setup.status], runs().map((one) => one.status));
  assert.equal(gitIn(p.wt, "status", "--porcelain").trim(), "");
});
