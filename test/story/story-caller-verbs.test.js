// #689: a verb missing from call-log.js VERBS is not logged, so the main conversation's call is taken for a near agent's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Every place that asks who called stands here with its calls; a new one changes a count and fails until its verb is named
const ASKS = { "checklist.js": [2, "tick 2.3 abc1234", "untick 2 1", "step drop 2.2 --why no"], "cli-inbox.js": [3, "idea t", "answer 1 2 yes", "log 1 t --kind decision"],
  "cli-line.js": [1, "line none", "move 2 3"], "cli-moves.js": [1, "restore f.json"], "cli-status.js": [1, "track add t"],
  "cli.js": [12, "add t --step a", "add t --kind fix --repair", "set 2 --force why", "step add 2 task x", "fact 2 merged --force why"], "ends.js": [1, "put 1 into 2", "end 3 dropped --why no", "accept 6"],
  "list-notes.js": [1, "notes take n1"], "look-shown.js": [1, "look-shown 2"], "orchestrate.js": [2, "orchestrate"], "points-apply.js": [1, "points 2 --apply f.txt --yes none"],
  "refact.js": [1, "refact 2 built"], "reopen.js": [1, "reopen 2 why"], "retro.js": [2, "retro close --report r"], "spec-agree.js": [1, "spec-ready 2"],
  "track-todo.js": [1, "add --from-track t.1"], "verdict-lows.js": [1, "low 2.1 fixed"], "waits.js": [4, "hold 2 --still-true", "resume 2"], "watcher.js": [1, "watch --once"] };

test("every story verb that asks who called is logged: the main conversation is known by it, an agent's own call stays refused", { timeout: 60000 }, (t) => {
  const { storyText, logCall, callerAgent } = require("../../scripts/story/call-log");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asks é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the next run's temp */ } });
  const from = path.join(__dirname, "..", "..", "scripts", "story");
  const sites = fs.readdirSync(from).filter((name) => name.endsWith(".js") && name !== "call-log.js").map((name) => [name,
    fs.readFileSync(path.join(from, name), "utf8").split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && /caller(\?\.)?\(\)|ownerRefusal\(/.test(line)).length]).filter(([, n]) => n);
  assert.deepEqual(Object.fromEntries(sites), Object.fromEntries(Object.entries(ASKS).map(([name, [n]]) => [name, n])), "a new place asks: name its calls in ASKS");
  const calls = Object.values(ASKS).flatMap(([, ...own]) => own);
  const asked = (agent, call) => {
    logCall(dir, { agent: "builder", agentId: "a1" });
    logCall(dir, { ...(agent ? { agent: "tester", agentId: "a2" } : {}), cmd: storyText(`trickster story ${call}`, agent ? { agent: true } : null) });
    return callerAgent(dir, Date.now(), call.split(" "));
  };
  assert.deepEqual(calls.filter((call) => asked(false, call) !== null), [], "the main conversation");
  assert.deepEqual(calls.filter((call) => asked(true, call) === null), [], "an agent");
});
