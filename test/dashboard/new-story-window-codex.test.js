// Journey new-story-window, docs/specs/new-dashboard-story-window.md: the start prompt to copy, a Codex job in each of its states
// with its changes, and the agent runs. A real job clone, never the real codex. The other steps are in new-story-window.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/new-story-window");

const { sample, serve, full, runRow, codexJob, windowOf, part, shown, click, words } = H;
const WARNING = "Collect runs the job's code on this PC with no sandbox. Read the changes first.";
const served = async (t) => { const { where } = sample(t); return { where, dashboard: await serve(t, where.main) }; };
const index = async (dashboard, name) => (await full(dashboard, 1)).codex?.files.findIndex((one) => one.path === name);

test("a To do story shows its start prompt with Copy; a copy says so, a refusing browser says that and keeps the text", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const page = await windowOf(t, dashboard, 1);
  const prompt = "Start story #1 (Cart total) with trickster: spec first, then failing tests, then the build.";
  assert.equal(words(await shown(page, "[data-prompt-text]")), prompt);
  const copied = [];
  page.doc.defaultView.navigator.clipboard = { writeText: async (text) => { copied.push(text); } };
  await click(page, '[data-control="copy-prompt"]');
  await page.until(() => /Copied/.test(words(part(page, "[data-prompt]"))), 6000, "the line that says it was copied");
  assert.deepEqual(copied, [prompt]);
  const refused = await windowOf(t, dashboard, 1);
  await shown(refused, "[data-prompt-text]");
  refused.doc.defaultView.navigator.clipboard = { writeText: async () => { throw new Error("denied"); } };
  await click(refused, '[data-control="copy-prompt"]');
  await refused.until(() => /did not allow/i.test(words(part(refused, "[data-prompt]"))), 6000, "the line that says copying was refused");
  assert.doesNotMatch(words(part(refused, "[data-prompt]")), /Copied/);
  assert.equal(words(part(refused, "[data-prompt-text]")), prompt);
});

test("a Codex job that runs says so; one that finished without a change says it, with no command", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  codexJob(t, where, { state: "running", change: false });
  const running = await windowOf(t, dashboard, 1);
  assert.equal((await shown(running, "[data-codex]")).getAttribute("data-codex"), "running");
  assert.equal(part(running, "[data-command]"), null);
  assert.equal(part(running, "[data-file]"), null);
  codexJob(t, where, { change: false });
  const nothing = await windowOf(t, dashboard, 1);
  assert.equal((await shown(nothing, "[data-codex]")).getAttribute("data-codex"), "done");
  assert.equal(part(nothing, "[data-file]"), null);
  assert.equal(part(nothing, "[data-command]"), null, "nothing to collect");
});

test("a finished job lists its files, opens a diff as text and gives the command to copy with its warning, never a button that collects", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  codexJob(t, where);
  const n = await index(dashboard, "keep.txt");
  const page = await windowOf(t, dashboard, 1);
  assert.equal((await shown(page, "[data-codex]")).getAttribute("data-codex"), "done");
  assert.match(words(part(page, "[data-codex]")), /a&lt;b&gt;\.txt/, "a file name as text");
  const row = await shown(page, `[data-file="${n}"]`);
  assert.match(words(row), /keep\.txt/);
  assert.match(words(row), /\+2/);
  assert.match(words(row), /[−-]1/);
  row.querySelector("summary").click();
  await page.until(() => /TWO <img src=x/.test(row.querySelector("[data-diff]")?.textContent ?? ""), 6000, "the diff's line as text");
  assert.equal(page.$('img[src="x"]'), null);
  assert.equal(words(part(page, "[data-command]")), "trickster codex collect 1");
  assert.ok(words(part(page, "[data-codex]")).includes(WARNING));
  assert.ok(part(page, '[data-control="copy-command"]'));
  assert.doesNotMatch(words(part(page, "[data-codex]")), /--yes/);
  assert.deepEqual(page.writes(), []);
});

test("a red job shows its reason and the command to run it again; a collected one shows no command", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const made = codexJob(t, where, { state: "red", extra: { reason: "2 tests are red" } });
  const red = await windowOf(t, dashboard, 1);
  assert.equal((await shown(red, "[data-codex]")).getAttribute("data-codex"), "red");
  assert.match(words(part(red, "[data-codex]")), /2 tests are red/);
  assert.equal(words(part(red, "[data-command]")), "trickster codex run 1");
  made.save({ state: "collected", reason: undefined, collectedAt: H.ago(1000) });
  const collected = await windowOf(t, dashboard, 1);
  assert.equal((await shown(collected, "[data-codex]")).getAttribute("data-codex"), "collected");
  assert.equal(part(collected, "[data-command]"), null);
});

test("a job whose git settings changed shows the refusal and Try again, which reads it once they are back", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const made = codexJob(t, where);
  const config = path.join(made.p.main, ".git", "config");
  const kept = fs.readFileSync(config);
  fs.appendFileSync(config, "[core]\n\tpager = cat\n");
  const page = await windowOf(t, dashboard, 1);
  assert.equal((await shown(page, "[data-codex]")).getAttribute("data-codex"), "unreadable");
  assert.match(words(part(page, "[data-codex]")), /git config/);
  assert.equal(part(page, "[data-file]"), null);
  fs.writeFileSync(config, kept);
  await click(page, '[data-control="codex-retry"]');
  await page.until(() => part(page, "[data-file]"), 6000, "the files after Try again");
});

test("the Board's Needs you row of a finished job shows the same command and warning", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  codexJob(t, where);
  const page = await H.board(t, dashboard);
  await page.until(() => H.row(page, 1), 6000, "the Codex row of #1");
  const text = words(H.openRow(page, 1));
  assert.match(text, /trickster codex collect 1/);
  assert.ok(text.includes(WARNING), "the warning on the row");
  assert.doesNotMatch(text, /--yes/);
});

test("agent runs: one row for each agent, a resumed one with its latest numbers, unknown tokens as a dash", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  runRow(where, "builder", "b1", { ago: 3600000, seconds: 60, tokens: { input: 1000, output: 100, cacheRead: 9, cacheWrite: 0 } });
  runRow(where, "builder", "b1", { ago: 60000, seconds: 900, tokens: { input: 200000, output: 19000, cacheRead: 5000000, cacheWrite: 12000 }, outcome: "CHANGES" });
  runRow(where, "card-reviewer", "c1", { outcome: "BLOCKED" });
  const page = await windowOf(t, dashboard, 1);
  await H.tab(page, "runs");
  await shown(page, "[data-runs]");
  const builders = part(page, "[data-runs]").querySelectorAll('[data-run="builder"]');
  assert.equal(builders.length, 1);
  assert.equal(builders[0].getAttribute("data-outcome"), "changes");
  assert.equal(words(builders[0].querySelector("[data-run-read]")), "212k", "input plus cache write, no cache read");
  assert.equal(words(builders[0].querySelector("[data-run-written]")), "19k");
  const reviewer = part(page, '[data-run="card-reviewer"]');
  assert.equal(reviewer.getAttribute("data-outcome"), "blocked");
  assert.equal(words(reviewer.querySelector("[data-run-read]")), "–");
  assert.equal(words(reviewer.querySelector("[data-run-written]")), "–");
  const none = await windowOf(t, dashboard, 6);
  await H.tab(none, "runs");
  assert.match(words(await shown(none, "[data-empty]")), /No runs yet/);
  assert.equal(part(none, "[data-runs]"), null, "no rows: no section");
});
