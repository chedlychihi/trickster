// The server's side of docs/specs/new-dashboard-story-window.md: GET /api/state/story/<id> gives `prompt`, `runs` and `codex`,
// and GET /api/codex/<id>/diff?file=<n> one file's diff. Names the spec leaves open, pinned here: codex.state "unreadable"; the place n counts
// from 0, as a log part's does; the diff answers { text }.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/new-story-window");

const { sample, serve, ask, json, full, card, runRow, codexJob, legacyMove, patch, add } = H;
const T = { timeout: 120000 };
const served = async (t) => { const { where } = sample(t); return { where, dashboard: await serve(t, where.main) }; };
const diff = (dashboard, n, id = 1) => ask(dashboard, `/api/codex/${id}/diff${n === null ? "" : `?file=${n}`}`);
const START = "Start story #1 (Cart total) with trickster: ";

test("the prompt of a To do story: spec first, or without it on the tiny route; with a job card, the card's; for a codex card, the command", T, async (t) => {
  const { where, dashboard } = await served(t);
  const prompt = async () => (await full(dashboard, 1)).prompt;
  assert.equal(await prompt(), `${START}spec first, then failing tests, then the build.`);
  patch(where, 1, { route: { path: "tiny", by: "owner", why: "x" } });
  const tiny = await prompt();
  assert.ok(tiny.startsWith(START) && tiny.endsWith("failing tests, then the build.") && !/spec first/.test(tiny), tiny);
  card(where, 1);
  assert.equal(await prompt(), `${START}its job card is saved (trickster story card brief 1).`);
  card(where, 1, "codex");
  assert.equal(await prompt(), "trickster codex run 1");
});

test("a Building story gets a prompt only with a card and no agent or job; none on hold, in Your look or without a card", T, async (t) => {
  const { where, dashboard } = await served(t);
  const made = (title) => { const item = add(where, { title, kind: "chore" }); legacyMove(where.store, item.id, "building"); return item.id; };
  const waiting = made("Waits"), bare = made("No card"), jobbed = made("Has a job"), held = made("Held");
  for (const id of [waiting, jobbed, held, 3, 5]) card(where, id);
  codexJob(t, where, { id: jobbed, state: "running", change: false });
  legacyMove(where.store, held, "hold");
  assert.equal((await full(dashboard, waiting)).prompt, `Start story #${waiting} (Waits) with trickster: its job card is saved (trickster story card brief ${waiting}).`);
  for (const [id, why] of [[bare, "no card"], [jobbed, "a Codex job"], [held, "on hold"], [3, "a builder works on it"], [5, "in Your look"]]) assert.ok(!(await full(dashboard, id)).prompt, why);
});

test("runs: every row of the story, one per agent with its latest numbers, read = input and cache write, outcomes in the page's words", T, async (t) => {
  const { where, dashboard } = await served(t);
  const tokens = { input: 100, output: 7, cacheRead: 999, cacheWrite: 20 };
  runRow(where, "builder", "b1", { ago: 7200000, seconds: 10, tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } });
  runRow(where, "builder", "b1", { ago: 3600000, seconds: 500, tokens, outcome: "DONE_WITH_CONCERNS" });
  ["APPROVED", "ended", "DONE", "CHANGES", "BLOCKED"].forEach((outcome, at) => runRow(where, `r${at}`, `r${at}`, { outcome }));
  for (let at = 0; at < 60; at += 1) runRow(where, "other", `o${at}`);
  runRow(where, "elsewhere", "e1", { story: 2 });
  runRow(where, "old", "old1", { ago: 40 * 86400000 });
  const { runs } = await full(dashboard, 1);
  const of = (role) => runs.filter((one) => one.role === role);
  assert.equal(of("other").length, 60, "all of the story's rows, not the newest 50");
  assert.equal(of("builder").length, 1);
  assert.deepEqual([of("builder")[0].seconds, of("builder")[0].read, of("builder")[0].written, of("builder")[0].outcome], [500, 120, 7, "done"]);
  assert.match(of("builder")[0].at, /^\d{4}-\d\d-\d\dT/);
  assert.deepEqual([0, 1, 2, 3, 4].map((at) => of(`r${at}`)[0].outcome), ["done", "done", "done", "changes", "blocked"]);
  assert.equal(of("r0")[0].read ?? null, null, "not recorded");
  assert.equal(of("elsewhere").length, 0);
  assert.equal(of("old").length, 0, "older than state.retentionDays");
});

test("a running agent and a running Codex job are rows too, without tokens", T, async (t) => {
  const { where, dashboard } = await served(t);
  const building = (await full(dashboard, 3)).runs;
  assert.deepEqual(building?.map((one) => [one.role, one.outcome]), [["builder", "running"]]);
  codexJob(t, where, { state: "running", change: false });
  const codex = (await full(dashboard, 1)).runs.find((one) => one.role === "codex");
  assert.equal(codex?.outcome, "running");
  assert.equal(codex.read ?? null, null);
  assert.equal(codex.written ?? null, null);
});

test("codex: state, times and each file with its lines and kind; a job with no change has none; a red one its reason; no job, no codex", T, async (t) => {
  const { where, dashboard } = await served(t);
  assert.ok(!(await full(dashboard, 1)).codex);
  codexJob(t, where);
  const { codex } = await full(dashboard, 1);
  assert.equal(codex?.state, "done");
  assert.match(codex.startedAt, /^\d{4}-/);
  assert.match(codex.finishedAt, /^\d{4}-/);
  const files = Object.fromEntries(codex.files.map((one) => [one.path, one]));
  assert.deepEqual(Object.keys(files).sort(), ["a&lt;b&gt;.txt", "gone.txt", "keep.txt", "logo.bin", "long.txt"]);
  assert.deepEqual([files["keep.txt"].kind, files["keep.txt"].added, files["keep.txt"].removed], ["changed", 2, 1]);
  assert.deepEqual([files["gone.txt"].kind, files["gone.txt"].removed], ["deleted", 1]);
  assert.deepEqual([files["long.txt"].kind, files["long.txt"].added], ["new", 3000]);
  assert.equal(files["logo.bin"].kind, "binary");
  codexJob(t, where, { change: false });
  assert.deepEqual((await full(dashboard, 1)).codex.files, []);
  codexJob(t, where, { state: "red", change: false, extra: { reason: "exit 7" } });
  const red = (await full(dashboard, 1)).codex;
  assert.deepEqual([red.state, red.reason], ["red", "exit 7"]);
});

test("a file's diff is its own, at most 2,000 lines, read once for a finished job and kept", T, async (t) => {
  const { where, dashboard } = await served(t);
  const made = codexJob(t, where);
  const files = (await full(dashboard, 1)).codex?.files ?? [];
  const at = (name) => files.findIndex((one) => one.path === name);
  const answer = await diff(dashboard, at("keep.txt"));
  assert.equal(answer.status, 200);
  assert.match(json(answer).text, /^-two$/m);
  assert.match(json(answer).text, /^\+three$/m);
  assert.doesNotMatch(json(answer).text, /gone\.txt|long\.txt/, "one file only");
  assert.ok(json(await diff(dashboard, at("long.txt"))).text.split("\n").length <= 2000);
  assert.match(json(await diff(dashboard, at("long.txt"))).text.split("\n").at(-1), /\d+ more lines not shown/, "a cut diff says so");
  made.put("keep.txt", "changed after the job ended\n");
  assert.equal(json(await diff(dashboard, at("keep.txt"))).text, json(answer).text, "kept");
});

test("a place outside the list, a path, no place or no job is refused and gives no file", T, async (t) => {
  const { where, dashboard } = await served(t);
  codexJob(t, where);
  assert.equal((await diff(dashboard, 0)).status, 200, "control: the first file answers");
  for (const n of [null, "99", "5", "-1", "1.5", "01", "keep.txt", "..%2F..%2Fkeep.txt", ""]) {
    const answer = await diff(dashboard, n);
    assert.ok(answer.status >= 400 && answer.status < 500, `${n}: ${answer.status}`);
    assert.ok(!/TWO|onerror/.test(answer.body), `${n}: no file text`);
  }
  assert.equal((await diff(dashboard, 0, 2)).status, 404, "a story with no job");
});

test("a job that changed its own git settings is unreadable with the refusal, and gives no diff", T, async (t) => {
  const { where, dashboard } = await served(t);
  const made = codexJob(t, where);
  fs.appendFileSync(path.join(made.p.main, ".git", "config"), "[core]\n\tpager = cat\n");
  const { codex } = await full(dashboard, 1);
  assert.equal(codex?.state, "unreadable");
  assert.match(codex.reason, /git config/);
  assert.deepEqual(codex.files ?? [], []);
  const answer = await diff(dashboard, 0);
  assert.ok(answer.status >= 400, `${answer.status}`);
  assert.doesNotMatch(answer.body, /onerror/);
});

// docs/specs/story-window-look.md, values 6 and 7: what the story has, and its facts. docs.spec is the file's name only (Threat model);
// docs.card is pinned as truthy or not (the spec names no type); a fact is { kind, by, at } and only the listed kinds are sent.
test("the story's documents and its listed facts: spec name, branch, a PR with its GitHub address, the card; no other data", T, async (t) => {
  const { where, dashboard } = await served(t);
  H.github(where, "shop");
  const before = (await full(dashboard, 1)).docs;
  assert.ok(before, "docs is sent (not built yet)");
  assert.deepEqual([before.spec, before.branch ?? null, before.pr ?? null, Boolean(before.card)], [null, null, null, false]);
  card(where, 1);
  patch(where, 1, { link: { branch: "feature/a-1-cart", pr: 535 } });
  H.fact(where, 1, "critiqued", { ago: 7200000, data: { spec: "docs/specs/old.md" } });
  H.fact(where, 1, "spec-agreed", { ago: 3600000, by: "you", data: { spec: "docs/specs/cart.md" } });
  H.fact(where, 1, "agent-started", { data: { role: "builder" } });
  H.fact(where, 1, "verdict", { data: { role: "card-reviewer", verdict: "APPROVED", sha: "a".repeat(40) } });
  const { docs, facts } = await full(dashboard, 1);
  assert.deepEqual([docs.spec, docs.branch, Boolean(docs.card)], ["cart.md", "feature/a-1-cart", true]);
  assert.deepEqual([String(docs.pr.number), docs.pr.url], ["535", "https://github.com/acme/shop/pull/535"]);
  assert.deepEqual(facts.map((one) => one.kind).sort(), ["critiqued", "spec-agreed"]);
  for (const one of facts) assert.deepEqual(Object.keys(one).sort(), ["at", "by", "kind"]);
  assert.equal(facts.find((one) => one.kind === "spec-agreed").by, "you");
});
