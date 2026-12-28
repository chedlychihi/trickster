// #329 Watch and learn, the rules (docs/features/how-trickster-learns.md): the pack's caps and redaction, the threshold, the
// once-per-session then +3 rule, the idea's shape, dedupe, cleanup. Run through the command; no real agent.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { learnProject, conversation, HOUR } = require("../helpers/learn");

const SQ = "status-question";
const TOKEN = `ghp_${"Zy9".repeat(12)}`;
const count = (value) => (Array.isArray(value) ? value.length : Number(value));

test("pack: at most 40 windows (the 40 longest prompts kept, in order), the rest counted", (t) => {
  const p = learnProject(t);
  const prompts = Array.from({ length: 45 }, (_, n) => `window ${String(n).padStart(2, "0")} ${"w".repeat(n < 5 ? 10 : 100 + n)}`);
  const done = p.learn(["--transcript", p.write("big.jsonl", conversation(prompts).lines)]);
  assert.equal(done.status, 0, done.stderr);
  const kept = done.pack.windows.map((w) => w.prompt.slice(0, 9));
  assert.equal(kept.length, 40);
  assert.deepEqual(kept, prompts.slice(5).map((x) => x.slice(0, 9)), "the 5 shortest dropped, chronological");
  assert.equal(done.pack.skipped, 5);
});

test("pack: each turn is cut to 600 characters", (t) => {
  const p = learnProject(t);
  const lines = conversation(["is it running?"]).lines;
  lines.splice(0, 1, JSON.stringify({ type: "assistant", timestamp: new Date(Date.now() - HOUR).toISOString(), message: { role: "assistant", content: [{ type: "text", text: "L".repeat(2000) }] } }));
  const done = p.learn(["--transcript", p.write("long.jsonl", lines)]);
  assert.ok(done.pack.windows[0].turns.every((turn) => turn.text.length <= 600));
  assert.ok(done.pack.windows[0].turns.some((turn) => turn.text.length > 100), "cut, not dropped");
});

test("pack: learn.tokenCap drops the oldest windows first and says so", (t) => {
  const p = learnProject(t, { learn: { tokenCap: 300 } });
  const prompts = Array.from({ length: 10 }, (_, n) => `prompt ${n} ${"p".repeat(400)}`);
  const done = p.learn(["--transcript", p.write("cap.jsonl", conversation(prompts).lines)]);
  const windows = done.pack.windows;
  assert.ok(windows.length > 0 && windows.length < 10, `${windows.length} windows`);
  assert.deepEqual(windows.map((w) => w.prompt.slice(0, 9)), prompts.slice(10 - windows.length).map((x) => x.slice(0, 9)), "the newest kept");
  const chars = windows.reduce((sum, w) => sum + w.prompt.length + w.turns.reduce((s, x) => s + x.text.length, 0), 0);
  assert.ok(chars <= 300 * 4, `${chars} characters`);
  assert.match(done.stdout + done.stderr, /dropped/i);
});

test("redaction: a secret in an assistant turn or in a fact never reaches the pack", (t) => {
  const p = learnProject(t);
  const { lines, at } = conversation(["is it running?"]);
  lines.splice(0, 1, JSON.stringify({ type: "assistant", timestamp: new Date(at[0].first).toISOString(), message: { role: "assistant", content: [{ type: "text", text: `I set the token ${TOKEN} for you` }] } }));
  p.seedFacts([{ ts: new Date(at[0].first + 1000).toISOString(), kind: "note", story: "a-1", by: `owner ${TOKEN}` }]);
  const done = p.learn(["--transcript", p.write("secret.jsonl", lines)]);
  assert.ok(!done.packText.includes(TOKEN));
  assert.ok(done.pack.windows[0].turns.some((turn) => turn.text === "[redacted]"), "the turn with a hit becomes [redacted]");
  assert.ok(!JSON.stringify(done.pack.windows[0].facts).includes(TOKEN));
});

test("threshold: 3 windows of one category file; learn.minFindings moves it; approval, new-idea and other never file", (t) => {
  const p = learnProject(t);
  assert.match(p.round([SQ, SQ], { tag: "a" }).applied.stdout, /nothing repeated/);
  const q = learnProject(t, { learn: { minFindings: 2 } });
  assert.match(q.round([SQ, SQ], { tag: "a" }).applied.stdout, /1 ideas filed/);
  const r = learnProject(t);
  const done = r.round(["approval", "approval", "approval", "new-idea", "new-idea", "new-idea", "other", "other", "other"], { tag: "n" });
  assert.match(done.applied.stdout, /nothing repeated/);
  assert.equal(r.ideas().length, 0);
});

test("maxIdeas: 3 per run, most windows first, a tie goes to correction; learn.maxIdeas moves it", (t) => {
  const p = learnProject(t);
  const cats = [...Array(3).fill(SQ), ...Array(3).fill("correction"), ...Array(3).fill("workflow-struggle"), ...Array(3).fill("dashboard-unclear")];
  p.round(cats, { tag: "a" });
  const titles = p.ideas().map((i) => i.title);
  assert.equal(titles.length, 3);
  assert.ok(titles.some((x) => /correction x3/.test(x)), "the tie goes to correction");
  const q = learnProject(t, { learn: { maxIdeas: 1 } });
  q.round([...Array(5).fill(SQ), ...Array(3).fill("correction")], { tag: "a" });
  assert.deepEqual(q.ideas().map((i) => i.title.match(/: (\S+) x\d/)[1]), [SQ]);
});

test("labels: a category outside the list is other; an all-correction injection is capped at the window count", (t) => {
  const p = learnProject(t);
  p.round(["made-up", "made-up", "made-up", "made-up"], { tag: "a" });
  assert.equal(p.ideas().length, 0);
  assert.equal(p.learned()[0].data.counts["made-up"], undefined);
  const q = learnProject(t);
  const file = q.write("s.jsonl", conversation(["one", "two"]).lines);
  const packed = q.learn(["--transcript", file]);
  const injected = q.write("inj.json", [JSON.stringify(Array.from({ length: 6 }, (_, n) => ({ window: packed.pack.windows[n % 2].window, category: "correction", cause: "x" })))]);
  q.apply(injected);
  assert.ok((q.learned()[0]?.data.counts.correction ?? 0) <= 2, "6 labels over 2 windows gain nothing");
  assert.equal(q.ideas().length, 0);
});

test("idea: the cause is cut and cleaned, suggest outside dashboard|rule|workflow becomes workflow", (t) => {
  const p = learnProject(t);
  p.round([SQ, SQ, SQ], { tag: "a", cause: () => `bad\u0007cause\u001b[31m ${"y".repeat(300)}`, extra: { suggest: "rm -rf /" } });
  const [idea] = p.ideas();
  assert.ok(idea.title.length <= 120);
  assert.doesNotMatch(idea.title + idea.details, /[\u0000-\u0008\u000b-\u001f]/);
  assert.match(idea.details, /suggest: workflow/);
  const q = learnProject(t);
  q.round([SQ, SQ, SQ], { tag: "a", extra: { suggest: "dashboard" } });
  assert.match(q.ideas()[0].details, /suggest: dashboard/);
});

test("idea text is scanned again: a secret in the cause is not filed", (t) => {
  const p = learnProject(t);
  p.round([SQ, SQ, SQ], { tag: "a", cause: () => `needs ${TOKEN}` });
  assert.ok(!JSON.stringify(p.list()).includes(TOKEN));
});

test("once per session, then +3: +2 files nothing, +3 meets the dedupe", (t) => {
  const p = learnProject(t);
  const seen = () => (JSON.stringify(p.item(p.ideas()[0].id).log).match(/seen again/g) || []).length;
  p.round([SQ, SQ, SQ], { tag: "a" });
  assert.equal(p.ideas().length, 1);
  p.round([SQ, SQ], { tag: "b", name: "b.jsonl", start: Date.now() + HOUR });
  assert.equal(seen(), 0, "total 5: not +3, not a finding again");
  p.round([SQ], { tag: "c", name: "c.jsonl", start: Date.now() + 2 * HOUR });
  assert.equal(seen(), 1, "total 6: +3 since it was filed, a finding again; the old idea is the duplicate");
  assert.equal(p.ideas().length, 1);
});

test("dismissed: a declined learn idea blocks the same category", (t) => {
  const p = learnProject(t);
  p.round([SQ, SQ, SQ], { tag: "a" });
  const [first] = p.ideas();
  p.ok("end", String(first.id), "dropped", "--why", "not a problem");
  p.round([SQ, SQ, SQ, SQ, SQ, SQ], { tag: "b", name: "b.jsonl", start: Date.now() + HOUR });
  assert.equal(p.list().items.filter((i) => /^Learn /.test(i.title)).length, 1, "nothing new for 30 days");
});

test("the fact: counts only, no prompt text, storyless", (t) => {
  const p = learnProject(t);
  p.round([SQ, SQ, SQ, "correction"], { tag: "a", cause: () => "SECRETCAUSE" });
  const [fact] = p.learned();
  assert.equal(fact.story, null);
  assert.deepEqual(Object.keys(fact.data).filter((k) => k !== "first").sort(), ["counts", "filed", "noLine", "pack", "refused", "windows"]);
  assert.equal(count(fact.data.filed), 1);
  assert.doesNotMatch(JSON.stringify(fact), /SECRETCAUSE|unique|status-question a/);
});

test("a later call reads only the windows after the last learned fact", (t) => {
  const p = learnProject(t);
  const { lines, at } = conversation(["one one", "two two", "three three", "four four"]);
  p.seedFacts([{ ts: new Date((at[1].prompt + at[2].first) / 2).toISOString(), kind: "learned", data: { pack: "old", windows: 2, counts: {}, filed: 0, refused: 0 } }]);
  const done = p.learn(["--transcript", p.write("late.jsonl", lines)]);
  assert.deepEqual(done.pack.windows.map((w) => w.prompt), ["three three", "four four"]);
});

test("cleanup: learn removes a pack older than 1 day; apply removes both files also on error", (t) => {
  const p = learnProject(t);
  fs.mkdirSync(p.tmp, { recursive: true });
  const stale = path.join(p.tmp, "learn-stale.json");
  fs.writeFileSync(stale, "{}");
  const old = new Date(Date.now() - 2 * 24 * HOUR);
  fs.utimesSync(stale, old, old);
  const done = p.learn(["--transcript", p.write("s.jsonl", conversation(["is it running?"]).lines)]);
  assert.ok(!fs.existsSync(stale), "the old pack is gone");
  assert.equal(p.packFiles().length, 1, "the new one stays");
  const bad = p.write("bad.json", ["this is not json"]);
  p.apply(bad);
  assert.deepEqual(p.packFiles(), [], "the pack is removed on error");
  assert.ok(!fs.existsSync(bad), "and the labels file");
  assert.equal(p.learned().length, 0);
  assert.ok(done.pack);
});

test("a transcript deleted between pack and apply does not matter", (t) => {
  const p = learnProject(t);
  const file = p.write("gone.jsonl", conversation([`${SQ} one`, `${SQ} two`, `${SQ} three`]).lines);
  const packed = p.learn(["--transcript", file]);
  fs.rmSync(file);
  const done = p.apply(p.labels(packed.pack, [SQ, SQ, SQ]));
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.ideas().length, 1);
});

test("two applies at once file one idea and write one fact", async (t) => {
  const p = learnProject(t);
  const packed = p.learn(["--transcript", p.write("two.jsonl", conversation([`${SQ} a`, `${SQ} b`, `${SQ} c`]).lines)]);
  const one = p.labels(packed.pack, [SQ, SQ, SQ], { name: "l1.json" });
  const two = p.labels(packed.pack, [SQ, SQ, SQ], { name: "l2.json" });
  const done = await Promise.all([p.applyAsync(one), p.applyAsync(two)]);
  assert.ok(done.some((x) => x.status === 0));
  assert.equal(p.ideas().length, 1);
  assert.equal(p.learned().length, 1);
});
