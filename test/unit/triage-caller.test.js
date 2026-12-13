// #713: a matching main-conversation call clears the 30 s fallback; agents never write homes or owner picks.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pile, fresh, due, main, open } = require("../helpers/triage-pass");
const { storyText, matches, logCall, FILE } = require("../../scripts/story/call-log");

const commands = [
  ["triage", "1", "accept", "--main", "10", "--track", "alpha"],
  ["sweep", "apply", "picks.json"], ["triage", "check", "answer.jsonl"],
  ["triage", "apply", "answer.jsonl"], ["triage", "undo"],
];
for (const args of commands) test(`call log captures and matches story ${args.join(" ")}`, { timeout: 120000 }, () => {
  const text = storyText(`node bin/trickster.js story ${args.join(" ")}`);
  assert.ok(text, "the hook has a command to log");
  assert.equal(matches(text, args), true);
  assert.equal(matches(text, [args[0], args[1] === "undo" ? "apply" : "undo"]), false);
});

function prepare(t, verb) {
  const p = pile(t, [due(1, 20), fresh(2), main(10), open(99)]);
  let args;
  if (["check", "apply", "undo"].includes(verb)) {
    p.pack();
    const file = p.answer([{ id: 1, exit: "duplicate", to: 99 }, { id: 2, exit: "home", track: "alpha" }]);
    if (verb !== "check") assert.equal(p.tri("check", file).status, 0);
    if (verb === "undo") assert.equal(p.tri("apply", file).status, 0);
    args = ["triage", verb, ...(verb === "undo" ? [] : [file])];
  } else if (verb === "accept") args = commands[0];
  else {
    const file = path.join(p.dir, "sweep picks.json");
    fs.writeFileSync(file, JSON.stringify({ items: [{ kind: "triage", id: 1, exit: "accept", main: 10, track: "alpha", updatedAt: p.item(1).updatedAt }] }));
    args = ["sweep", "apply", file];
  }
  return { p, args };
}
const passBytes = (p) => p.passFiles().map((name) => [name, fs.readFileSync(path.join(p.passDir, name), "utf8")]);
for (const verb of ["accept", "sweep", "check", "apply", "undo"]) {
  for (const who of ["owner", "fallback", "agent", "environment"]) {
    test(`${verb}: ${who} call after an agent's call`, { timeout: 120000 }, (t) => {
      const { p, args } = prepare(t, verb), now = Date.now();
      logCall(p.state, { agent: "builder", now: now - 5000 });
      if (who === "owner" || who === "agent") logCall(p.state, { agent: who === "owner" ? null : "tracker", cmd: storyText(`story ${args.join(" ")}`), now: now - 50 });
      const before = [p.bytes(), passBytes(p)];
      const done = p.cli(args, who === "environment" ? { TRICKSTER_AGENT: "tracker" } : {});
      if (who === "owner") assert.equal(done.status, 0, done.stdout + done.stderr);
      else {
        assert.equal(done.status, 1, done.stdout + done.stderr);
        assert.match(done.stderr, /agent|owner|propos/i);
        assert.deepEqual([p.bytes(), passBytes(p)], before, "a refusal writes neither stories, facts, tracks nor passes");
        assert.ok(!fs.existsSync(path.join(p.state, "findings-expiry.json")), "refuse before expiry writes");
      }
      fs.rmSync(path.join(p.state, FILE), { force: true });
    });
  }
}

test("pack is a read available to an agent, even within the fallback window", { timeout: 120000 }, (t) => {
  const p = pile(t, [due(1, 20)]);
  logCall(p.state, { agent: "builder", now: Date.now() - 5000 });
  const before = p.bytes();
  assert.equal(p.cli(["triage", "pack"], { TRICKSTER_AGENT: "tracker" }).status, 0);
  assert.deepEqual(p.bytes(), before);
});

test("the guard refuses a subagent's triage check, apply, undo and set --parent; pack and a plain set are not refused", { timeout: 120000 }, () => {
  const { refusal } = require("../../scripts/hooks/fact-guard");
  for (const write of ["triage check a.jsonl", "triage apply a.jsonl --except 3,7", "triage apply a.jsonl --none", "triage undo", "set 12 --parent 5", "set 12 --details x --parent 5", "set 12 --parent=5"])
    assert.match(String(refusal(`trickster story ${write}`)), /Tracks and plan notes are the owner's: report it in your hand-off/, write);
  for (const read of ["triage pack", "triage 12 accept", "set 12 --details x", "track list"]) assert.equal(refusal(`trickster story ${read}`), null, read);
});
