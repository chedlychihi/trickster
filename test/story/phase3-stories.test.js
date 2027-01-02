// Legacy regression cases split to keep each source below 260 lines.
// The entry point stays in the pinned package's explicit lane list.
require("../helpers/legacy-phase3-1");
require("../helpers/legacy-phase3-2");
require("../helpers/legacy-phase3-3");
require("../helpers/legacy-phase3-4");

// #1534 (docs/specs/fix-round-1534.md, journey busy list): typed commands wait 40 s, a hook keeps a note it could not
// save. Kept here, beside the loaded cases.
const busy = require("node:test");
const check = require("node:assert/strict");
const files = require("node:fs");
const { join } = require("node:path");
const { intake } = require("../helpers/retro-intake");
const { runBehindLock } = require("../helpers/lock-wait");
const { openStore } = require("../../scripts/story/store");

const HELD = 11000; // past the 10 s a write waited before

busy("story log waits out a list held for 11 s and saves the note", { timeout: 120000 }, async (t) => {
  const p = intake(t);
  const done = await runBehindLock(t, p, ["log", "1", "A note ü"], HELD);
  check.ok(done.met, "the child met the lock");
  check.equal(done.status, 0, done.stderr);
  check.ok(p.item(1).log.some((entry) => entry.text === "A note ü"));
});

busy("learn --apply waits out a list held for 11 s and applies the pack", { timeout: 120000 }, async (t) => {
  const p = intake(t);
  const dir = join(p.state, "tmp");
  files.mkdirSync(dir, { recursive: true });
  files.writeFileSync(join(dir, "learn-1.json"), JSON.stringify({ pack: "p1", windows: [], noLine: 0 }));
  const labels = join(p.dir, "labels é.json");
  files.writeFileSync(labels, "[]");
  const done = await runBehindLock(t, p, ["learn", "--apply", labels], HELD);
  check.ok(done.met, done.stderr || "the child never met the lock");
  check.ok(p.facts().some((one) => one.kind === "learned" && one.data?.pack === "p1"), done.stderr);
});

busy("a note a stopping agent's hook cannot save is kept whole in the hook-failed fact", { timeout: 180000 }, (t) => {
  const p = intake(t, { story: false });
  p.ok("add", "Cart é", "--kind", "docs");
  openStore(p.main).record({ story: "1", kind: "agent-started", by: "hook", data: { role: "test-writer" } });
  p.holdLock(t);
  const stop = p.hook("agents-status", { hook_event_name: "SubagentStop", agent_type: "trickster:test-writer", agent_id: "tw-1",
    last_assistant_message: "DONE: tests failing on #1.\nProcesses left: none\nfact: tests-written branch=feature/x commit=deadbee failing=2" });
  check.equal(stop.status, 0, stop.stderr);
  const failures = p.facts().filter((one) => one.kind === "hook-failed");
  check.ok(failures.some((one) => String(one.data?.note).startsWith("fact line refused (tw-1): ")), JSON.stringify(failures));
});

busy("the hook's failure keeps the note's lines and letters, its secrets scrubbed", { timeout: 120000 }, (t) => {
  const p = intake(t, { story: false });
  const token = ["ghp", "abcdefghijklmnopqrstuvwxyz0123456789"].join("_");
  const tail = `\n${"long ".repeat(60)}end`;
  require("../../scripts/hooks/agents-status-lib").failed({ store: openStore(p.main) }, "busy", `first line é ${token}${tail}`);
  const note = p.facts().find((one) => one.kind === "hook-failed")?.data.note;
  check.ok(note, "data.note");
  check.ok(note.startsWith("first line é ") && note.endsWith(tail), note);
  check.ok(!note.includes(token), "scrubbed");
});

busy("the return summary prints a kept note whole, also past a day, for the whole time away", { timeout: 120000 }, (t) => {
  const p = intake(t, { story: false });
  const ago = (days) => Date.now() - days * 86400000;
  const note = `Hinweis ü: ${"très long ".repeat(30)}fin`;
  const record = (days, data) => openStore(p.main, { now: () => ago(days) }).record({ kind: "hook-failed", by: "hook", data: { hook: "agents-status", ...data } }, { reconcile: false });
  record(2, { error: "list is locked", note });
  record(2, { error: "an old failure with no note" });
  const text = require("../../scripts/story/orchestrate").awayLines(openStore(p.main), new Date(ago(3)).toISOString(), { cwd: p.main }).join("\n");
  check.ok(text.includes("Hook failed: agents-status: list is locked"), text);
  check.ok(text.includes(note), text);
  check.ok(!text.includes("an old failure with no note"), "the one-day limit stays for the rest");
});
