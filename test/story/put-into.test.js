// docs/specs/story-three-things.md, values 3 and 7, journey put-into (#1192): a wish put into another story is never
// lost. The real CLI and hook in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject } = require("../helpers/story-mgmt");
const { ROOT, templateSet } = require("../helpers/project");
const { specText, readySpec, critic } = require("../helpers/spec-ready");
const { train, say } = require("../helpers/merge-train");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 300000 };
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

function world(t, ...titles) {
  const p = storyProject(t, { branches: { base: "main" } });
  for (const title of titles) p.ok("add", title, "--kind", "docs");
  p.file = path.join(p.state, "stories.json");
  p.lines = (id) => (p.item(id).steps || []).filter((step) => step.from !== undefined && !step.resolution);
  /** refused for a reason of its own (never "unknown command"), the list byte for byte the same */
  p.refused = (args, env = {}, message) => {
    const before = fs.readFileSync(p.file, "utf8");
    Object.assign(p.env, env);
    const done = p.run(...args);
    for (const key of Object.keys(env)) delete p.env[key];
    assert.equal(done.status, 1, `story ${args.join(" ")} must be refused: ${done.stdout}${done.stderr}`);
    assert.doesNotMatch(done.stderr, /unknown command/, args.join(" "));
    if (message) assert.match(done.stderr, message, args.join(" "));
    assert.equal(fs.readFileSync(p.file, "utf8"), before, `story ${args.join(" ")}: a refusal writes nothing`);
  };
  return p;
}

test("journey put-into: X into Y ends X and leaves one line in Y, also run twice; a spec's yes is refused while a grouped story stands alone", T, (t) => {
  const p = world(t);
  p.ok("add", "Cart totals é", "--kind", "feature", "--branch", "feature/x"); // #1
  p.ok("add", "Round the cents é", "--kind", "docs"); // #2
  p.ok("add", "Show the tax é", "--kind", "docs"); // #3
  p.ok("put", "2", "into", "1");
  p.run("put", "2", "into", "1");
  assert.deepEqual(p.lines(1).map((step) => [step.from, step.text]), [[2, "from #2: Round the cents é"]]);
  assert.equal(p.item(2).resolution?.kind, "put into");
  assert.equal(p.item(2).title, "Round the cents é", "X stays readable");

  const spec = (at, more) => specText(1, { at, ...more }).replace("Not included: a dashboard view", "Not included: a dashboard view\nGrouped in: #2, #3");
  const at = p.git("rev-parse", "main").trim().slice(0, 9);
  const draft = readySpec(p, 1, { branch: "feature/x", text: spec(at, { critique: false }) });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  readySpec(p, 1, { branch: "feature/x", text: spec(draft.sha.slice(0, 9), { owner: null }) });
  const refused = p.run("spec-ready", "1", "--agreed");
  assert.equal(refused.status, 1, `the yes waits for #3: ${refused.stdout}${refused.stderr}`);
  assert.match(`${refused.stdout}${refused.stderr}`, /story put 3 into 1\b/);
  p.ok("put", "3", "into", "1");
  p.ok("spec-ready", "1", "--agreed");
});

test("journey put-into: a running X and an ended Y are refused, a subagent is refused by hook and command, and in Away each is a proposal", T, (t) => {
  const p = world(t, "One é", "Busy é", "Shipping é", "Gone é", "Host é"); // #1 … #5
  p.ok("idea", "A wish é", "--why", "It helps."); // #6
  p.ok("set", "2", "--agent", "builder");
  p.ok("set", "3", "--branch", "feature/s3", "--pr", "7");
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/s3" } }, branches: {} }));
  p.ok("set", "5", "--done-when", "it works");
  p.ok("step", "add", "5", "task", "A line é", "--serves", "1");
  p.ok("end", "4", "dropped", "--why", "not needed é");
  for (const args of [["put", "2", "into", "1"], ["put", "3", "into", "1"], ["put", "1", "into", "4"], ["put", "1", "into", "6"], ["put", "1", "into", "1"]]) p.refused(args);

  const verbs = [["end", "1", "dropped", "--why", "mine é"], ["put", "1", "into", "5"], ["accept", "6"], ["step", "move", "5.1", "--to", "1"]];
  for (const args of verbs) p.refused(args, { TRICKSTER_AGENT: "builder" });

  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
  const proposals = () => p.derived().flatMap((one) => one.log || []).filter((entry) => entry.type === "proposal").length;
  for (const args of verbs.slice(0, 3)) { // value 7 names an end, a put and an accept
    const before = proposals();
    p.ok(...args);
    assert.equal(proposals(), before + 1, `${args.join(" ")}: a proposal`);
  }
  assert.deepEqual([p.item(1).resolution ?? null, p.item(6).inbox, p.lines(5).length], [null, true, 0], "nothing was done");

  const hook = (args, more) => spawnSync(process.execPath, [GUARD], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main },
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: `trickster story ${args.join(" ")}` }, ...more }) });
  for (const args of verbs) {
    const agent = hook(args, { agent_id: "a1", agent_type: "trickster:builder" });
    assert.equal(agent.status, 2, `the hook refuses a subagent: story ${args.join(" ")}: ${agent.stderr}`);
    assert.equal(hook(args, {}).status, 0, `the main conversation passes: ${args.join(" ")}`);
  }
});

test("journey put-into: when Y merges while X is put into it, one of the two is refused", T, async (t) => {
  const p = train(t, [{}], { template: tpls });
  const added = p.run("story", ["add", "A wish é", "--kind", "chore"]);
  assert.equal(added.status, 0, say(added));
  p.asked("1");
  const [merge, put] = await Promise.all([p.start("merge", ["1"]).done, p.start("story", ["put", "2", "into", "1"]).done]);
  assert.doesNotMatch(put.output, /unknown command/);
  assert.equal([merge, put].filter((one) => one.code !== 0).length, 1, `one of the two is refused:\n${merge.output}\n${put.output}`);
  const items = openStore(p.main).read().items;
  const line = (items.find((one) => one.id === 1).steps || []).some((step) => step.from === 2);
  const wish = items.find((one) => one.id === 2);
  if (merge.code === 0) assert.deepEqual([p.states()[1], line, wish.resolution ?? null], ["MERGED", false, null], "the wish stays open");
  else assert.deepEqual([p.states()[1], line, wish.resolution?.kind], ["OPEN", true, "put into"], "the wish is a line of the open story");
});

test("journey put-into: a drop of Y names every wish it holds, and reopening X takes its line out of Y", T, (t) => {
  const p = world(t, "Host é", "Wish one é", "Wish two é", "Elsewhere é"); // #1 … #4
  p.ok("put", "2", "into", "1");
  p.ok("put", "3", "into", "1");
  p.refused(["end", "1", "dropped", "--why", "not needed é"], {}, /(?=[\s\S]*#2)(?=[\s\S]*#3)/);
  const line = (from) => p.lines(1).find((step) => step.from === from);
  p.refused(["step", "drop", `1.${line(2).id}`, "--why", "mine é"]); // never a line "from #x"
  p.ok("reopen", "2", "wanted after all é");
  assert.equal(line(2), undefined, "the reopened wish stands alone again");
  assert.equal(p.item(2).resolution ?? null, null);
  p.ok("step", "move", `1.${line(3).id}`, "--to", "4");
  assert.ok(p.lines(4).some((step) => step.from === 3), "the other wish moved with its number");
  p.ok("end", "1", "dropped", "--why", "not needed é");
});

test("journey put-into: a taken-in wish never goes to a track's still to do: the refusal names how it stands alone again", T, (t) => {
  const p = world(t, "Host é", "A wish é"); // #1, #2
  p.ok("track", "add", "Shop", "--direction", "go é");
  p.ok("set", "1", "--track", "shop");
  p.ok("put", "2", "into", "1");
  p.refused(["step", "move", `1.${p.lines(1)[0].id}`, "--to", "track"], {}, /trickster story reopen 2 "<why>"/);
});
