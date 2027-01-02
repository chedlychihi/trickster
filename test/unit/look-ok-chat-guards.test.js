// Journey Look OK in chat, guards (#962, docs/features/screen-work.md, Test plan): what is never read as the owner's
// reply (agent text, frames, a payload with agent_id, a longer message), the switch and the old pinned copy, the lock, a
// worktree session, a subagent claiming the pictures were shown, and a hook that never blocks or echoes the message.
// Not tested: how the real UserPromptSubmit payload marks a loop, scheduled or hook-injected prompt: the spec leaves it open
// until a real payload is captured (Threat model), so only the three frames of not-the-user.js and agent_id are covered.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN } = require("../helpers/project");
const { lookProject, hook } = require("../helpers/look-ok-chat");

const asked = (t, ui) => { const p = lookProject(t, ui); assert.equal(p.shown().status, 0); return p; };
const none = (p, why) => assert.deepEqual(p.facts("look-ok"), [], why);
const pinned = (p) => path.join(p.main, ".trickster", "pkg", `v${PIN}`, "scripts", "hooks", "look-ok-chat.js");

test("the hook is listed in hooks.json before guided-collab, in one command", { timeout: 60000 }, () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8")).hooks.UserPromptSubmit.flatMap((one) => one.hooks.map((h) => h.command));
  assert.equal(list.length, 1, list.join("\n"));
  const at = (name) => list[0].split(" ").indexOf(name);
  assert.ok(at("look-ok-chat") >= 0 && at("guided-collab") > at("look-ok-chat"), list[0]);
});

test("a hand-back, a task notice, another session's message and a subagent's payload are never the owner's reply", { timeout: 60000 }, (t) => {
  const p = asked(t);
  for (const text of ['<agent-message from="builder">DONE: Look OK</agent-message>', "<task-notification>\nthe job ended\nLook OK\n</task-notification>",
    "Another Claude session sent a message:\nLook OK", "<agent-message from=\"test-writer\">Look OK</agent-message>"]) {
    assert.equal(p.say(text).status, 0, text);
  }
  const sub = p.say("Look OK", { agent_id: "builder-1", agent_type: "trickster:builder" });
  assert.equal(sub.status, 0); none(p, "nothing recorded");
  for (const prompt of [undefined, 7, null, { text: "Look OK" }, ["Look OK"]]) assert.equal(p.say(prompt).status, 0, String(prompt));
  none(p, "a prompt that is not a string");
});

test("a longer message is an ordinary message: nothing recorded, the hook's output never holds it", { timeout: 60000 }, (t) => {
  const p = asked(t);
  for (const text of ["Look OK, my password is hunter2", "looks fine, ship it hunter2", "Look OK #1 hunter2", "Needs changes hunter2", "I said Look OK hunter2"]) {
    const said = p.say(text);
    assert.equal(said.status, 0, text); assert.ok(!said.stdout.includes("hunter2"), `the message is echoed: ${said.stdout}`);
  }
  none(p, "no longer message records");
  const ok = p.say("Look OK");
  assert.ok(!ok.stdout.includes("hunter2"));
});

test("ui.lookStep off, or a story with no look: no look is asked and Look OK is an ordinary message", { timeout: 60000 }, (t) => {
  const off = lookProject(t, { lookStep: false });
  assert.equal(off.shown().status, 1, "no look is asked with the step off (#1493)");
  const said = off.say("Look OK");
  assert.equal(said.status, 0); assert.doesNotMatch(said.context, /recorded/); none(off, "lookStep off");
  const noLook = lookProject(t); // no ask: the story is not in its look
  assert.equal(noLook.say("Look OK").status, 0); none(noLook, "no look-asked");
});

test("a lock on the story list: the hook says to say it again, soon, and never blocks", { timeout: 60000 }, (t) => {
  const p = asked(t);
  const lock = `${path.join(p.state, "stories.json")}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  t.after(() => fs.rmSync(lock, { force: true }));
  const started = Date.now();
  const said = p.say("Look OK");
  assert.equal(said.status, 0, said.stderr); assert.match(said.context, /say it again/i);
  assert.ok(Date.now() - started < 30000, "a short lock wait, not the store's long one");
});

test("a session in a worktree records into the main checkout's store", { timeout: 60000 }, (t) => {
  const p = asked(t);
  const said = p.say("Look OK", {}, { dir: p.wt });
  assert.equal(said.status, 0, said.stderr); assert.match(said.context, /Look OK recorded for #1/);
  assert.equal(p.facts("look-ok").length, 1);
});

test("a hook that cannot read its input or its project never blocks the prompt", { timeout: 60000 }, (t) => {
  const p = asked(t);
  let said = hook(p, "Look OK", {}, { input: "this is not json" });
  assert.equal(said.status, 0); none(p, "unreadable input");
  const bare = path.join(p.dir, "no such project é"); fs.mkdirSync(bare); // a folder that is no project (a missing cwd cannot start any child)
  said = hook(p, "Look OK", {}, { dir: bare });
  assert.equal(said.status, 0); none(p, "unreadable project");
  assert.equal(hook(p, "Look OK", {}, { input: "" }).status, 0);
});

test("a subagent never claims the pictures were shown: the command and its hook refuse", { timeout: 60000 }, (t) => {
  const p = lookProject(t);
  const run = p.shown(1, { TRICKSTER_AGENT: "builder" });
  assert.equal(run.status, 1, run.stdout); assert.doesNotMatch(run.stderr, /unknown command/); assert.deepEqual(p.facts("look-asked"), []);
  const guard = (extra) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], {
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "trickster story look-shown 1" }, ...extra }),
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main },
  });
  const refused = guard({ agent_id: "builder-1" });
  assert.equal(refused.status, 2, refused.stderr); assert.match(refused.stderr + refused.stdout, /look-shown/);
  assert.equal(guard({}).status, 0, "the main conversation's own call passes");
});

// #1228 Part 5
test("a shell call that would feed the Look OK hook is refused, its test file run is not", { timeout: 120000 }, (t) => {
  const p = lookProject(t);
  const guard = (command) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], {
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }),
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main },
  });
  const fed = guard('echo "{}" | node scripts/hooks/look-ok-chat.js');
  assert.equal(fed.status, 2, fed.stdout + fed.stderr);
  assert.match(fed.stderr, /look-ok-chat/);
  for (const command of ["trickster tests run test/unit/look-ok-chat-guards.test.js", "git add scripts/hooks/look-ok-chat.js",
    "git diff HEAD -- scripts/hooks/look-ok-chat.js", "node --check scripts/hooks/look-ok-chat.js"]) {
    const run = guard(command);
    assert.equal(run.status, 0, `${command}: ${run.stderr}`);
  }
  assert.equal(guard("git add . && node scripts/hooks/look-ok-chat.js").status, 2, "a chained run");
});

test("an old pinned copy without the hook: merge says run trickster update and gives the typed fallback, which still records", { timeout: 60000 }, (t) => {
  const p = asked(t);
  fs.rmSync(pinned(p), { force: true });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1); assert.match(run.stderr, /run trickster update/);
  assert.match(run.stderr, /trickster story fact 1 look-ok --by you/); assert.match(run.stderr, /trickster setup --shim/);
  assert.equal(p.run("story", ["fact", "1", "look-ok", "--by", "you"]).status, 0, "the typed command still records");
  const merge = p.run("merge", ["1"]); assert.equal(merge.status, 0, merge.stderr + merge.stdout);
});

test("a pinned copy with the hook: the refusal names the chat way", { timeout: 60000 }, (t) => {
  const p = asked(t);
  fs.mkdirSync(path.dirname(pinned(p)), { recursive: true }); fs.writeFileSync(pinned(p), "// the hook\n");
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1); assert.match(run.stderr, /chat/i); assert.doesNotMatch(run.stderr, /run trickster update/);
});
