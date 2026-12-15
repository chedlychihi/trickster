// Dashboard part 3 (docs/specs/dashboard-part3-routes.md, "Who acts", "Answer", "Inbox triage", "Stop"; Test plan, journey
// Actions): the three POST routes through a server on port 0 that the test stops, over the fixture of helpers/board3.js.
// The Stop cases use a fake check (a node child the test starts and kills); the real check: dashboard-part3-stop.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, post, json, lib, stamp, fakeCheck, deadPid, same, TOKEN, HOSTILE, part, text } = require("./helpers/board3");

const item = (where, id) => where.store.read().items.find((one) => one.id === id);
const snapshot = (where) => ["stories.json", "facts.jsonl"].map((name) => { try { return fs.readFileSync(path.join(where.dir, name), "utf8"); } catch { return ""; } }).join("\0");
const triaged = (where) => lib("story", "facts.js").readFacts(where.store.factsFile).facts.filter((fact) => fact.kind === "triaged");
const asAgent = (t, role = "builder") => { const before = process.env.TRICKSTER_AGENT; process.env.TRICKSTER_AGENT = role; t.after(() => { if (before === undefined) delete process.env.TRICKSTER_AGENT; else process.env.TRICKSTER_AGENT = before; }); };

test("Answer: logs the answer as you with TRICKSTER_AGENT set on the server, clears the needs text, answers { status, id, updatedAt }", async (t) => {
  asAgent(t);
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const before = item(where, 11);
  const answer = await post(dashboard, "/api/stories/11/answer", { text: "Use the EU rule", expect: before.updatedAt });
  assert.equal(answer.status, 200, answer.body);
  assert.deepEqual(Object.keys(json(answer)).sort(), ["id", "status", "updatedAt"]);
  const after = item(where, 11);
  assert.equal(after.needs, null);
  assert.equal(json(answer).updatedAt, after.updatedAt);
  const entry = after.log.at(-1);
  assert.deepEqual([entry.by, entry.kind, entry.text], ["you", "decision", "Which tax rule applies? · You: Use the EU rule"]);
  assert.ok(Date.parse(after.touchedAt) >= Date.parse(before.touchedAt));
});

test("Answer: refused on empty and 2001 characters, an unknown story, no question, a stale expect; nothing written", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const { updatedAt } = item(where, 11);
  assert.equal((await post(dashboard, "/api/stories/11/answer", { text: "ok", expect: updatedAt })).status, 200, "the control: a valid answer works");
  where.patch(11, { needs: "Again?" });
  const saved = snapshot(where);
  const fresh = item(where, 11).updatedAt;
  const refuse = async (route, body, status, pattern) => {
    const answer = await post(dashboard, route, body);
    assert.equal(answer.status, status, `${route} ${JSON.stringify(body).slice(0, 40)}: ${answer.body}`);
    if (pattern) assert.match(json(answer).error ?? json(answer).code, pattern);
    return answer;
  };
  await refuse("/api/stories/11/answer", { text: "   ", expect: fresh }, 400, /^An answer is 1 to 2000 characters$/);
  await refuse("/api/stories/11/answer", { text: "x".repeat(2001), expect: fresh }, 400, /^An answer is 1 to 2000 characters$/);
  await refuse("/api/stories/999/answer", { text: "ok", expect: fresh }, 404, /^No story #999$/);
  await refuse("/api/stories/4/answer", { text: "ok", expect: item(where, 4).updatedAt }, 409, /^#4 has no question for you$/);
  assert.equal(json(await refuse("/api/stories/11/answer", { text: "ok", expect: "2000-01-01T00:00:00.000Z" }, 409)).code, "changed");
  assert.equal(snapshot(where), saved, "nothing written by a refusal");
});

test("Answer: two answers with one expect: one 200, one 409 changed", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const expect = item(where, 11).updatedAt;
  const both = await Promise.all([post(dashboard, "/api/stories/11/answer", { text: "first", expect }), post(dashboard, "/api/stories/11/answer", { text: "second", expect })]);
  assert.deepEqual(both.map((one) => one.status).sort(), [200, 409]);
  assert.equal(json(both.find((one) => one.status === 409)).code, "changed");
  assert.equal(item(where, 11).log.filter((entry) => entry.kind === "decision").length, 1);
});

test("Inbox triage: each exit calls the rule as you; a decline by the Board is wont-do, never a later proposal", async (t) => {
  asAgent(t);
  const where = board3(t);
  where.add({ title: "Seven", stage: "inbox" }, "you"); // #27
  const dashboard = await serve(t, where.main);
  const go = (id, body) => post(dashboard, `/api/inbox/${id}/triage`, { expect: item(where, id).updatedAt, ...body });
  let answer = await go(24, { exit: "accept", main: 2 });
  assert.equal(answer.status, 200, answer.body);
  assert.deepEqual(json(answer), { status: 200, id: 24, exit: "accept", to: 2 });
  assert.deepEqual([item(where, 24).stage, item(where, 24).parent], ["todo", 2]);
  answer = await go(25, { exit: "accept", story: 4 });
  assert.deepEqual(json(answer), { status: 200, id: 25, exit: "accept", to: 4 });
  assert.equal(item(where, 4).steps.length, 1, "a step on #4");
  answer = await go(26, { exit: "duplicate", to: 4 });
  assert.deepEqual(json(answer), { status: 200, id: 26, exit: "duplicate", to: 4 });
  assert.equal(item(where, 26).resolution.kind, "duplicate");
  answer = await go(22, { exit: "decline", reason: "Not now" });
  assert.equal(answer.status, 200, answer.body);
  assert.equal(item(where, 22).resolution.kind, "wont-do");
  assert.equal(item(where, 22).stage, "done");
  assert.ok(!(item(where, 22).log || []).some((entry) => entry.kind === "later"), "no proposal");
  answer = await go(27, { exit: "snooze", on: 4 });
  assert.equal(answer.status, 200, answer.body);
  assert.equal(json(answer).exit, "snooze");
  assert.equal(item(where, 27).snoozeOn, 4);
  assert.equal((await go(23, { exit: "snooze", until: "2099-03-04" })).status, 200);
  assert.equal(item(where, 23).snoozeUntil, "2099-03-04");
  const facts = triaged(where);
  assert.equal(facts.length, 6, "the rule records each triaged fact");
  assert.ok(facts.every((fact) => fact.by === "you"));
});

test("Inbox triage: refused per exit's missing or extra field, a story not in the Inbox, a missing reason; nothing written", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  assert.equal((await post(dashboard, "/api/inbox/24/triage", { exit: "decline", reason: "control", expect: item(where, 24).updatedAt })).status, 200, "the control");
  const saved = snapshot(where);
  const expect = item(where, 25).updatedAt;
  const refuse = async (body, status, pattern, id = 25) => {
    const answer = await post(dashboard, `/api/inbox/${id}/triage`, { expect, ...body });
    assert.equal(answer.status, status, `${JSON.stringify(body)}: ${answer.body}`);
    if (pattern) assert.match(json(answer).error, pattern);
  };
  await refuse({ exit: "accept" }, 400, /^Triage: accept needs /);
  await refuse({ exit: "accept", main: 2, story: 4 }, 400, /^Triage: accept needs /);
  await refuse({ exit: "accept", main: "two" }, 400, /^Triage: accept needs /);
  await refuse({ exit: "duplicate" }, 400, /^Triage: duplicate needs /);
  await refuse({ exit: "duplicate", to: 4, reason: "x" }, 400, /^Triage: duplicate needs /);
  await refuse({ exit: "decline" }, 400, /^Triage: decline needs /);
  await refuse({ exit: "snooze" }, 400, /^Triage: snooze needs /);
  await refuse({ exit: "snooze", until: "2099-01-01", on: 4 }, 400, /^Triage: snooze needs /);
  await refuse({ exit: "decline", reason: "  " }, 400, /^Decline needs a reason, at most 200 characters$/);
  await refuse({ exit: "decline", reason: "x".repeat(201) }, 400, /^Decline needs a reason, at most 200 characters$/);
  await refuse({ exit: "snooze", until: "2099-13-45" }, 400, /^Snooze date must be YYYY-MM-DD$/);
  await refuse({ exit: "wave" }, 400, /^An Inbox exit is accept, duplicate, decline or snooze$/);
  await refuse({ exit: "decline", reason: "no", expect: item(where, 4).updatedAt }, 400, /^#4 is not in the Inbox$/, 4);
  const stale = await post(dashboard, "/api/inbox/25/triage", { exit: "decline", reason: "no", expect: "2000-01-01T00:00:00.000Z" });
  assert.deepEqual([stale.status, json(stale).code], [409, "changed"]);
  assert.equal(snapshot(where), saved, "nothing written by a refusal");
  const planned = await post(dashboard, "/api/inbox/25/triage", { exit: "accept", main: 1, expect });
  assert.equal(planned.status, 200, `planned stories are uncapped, a main with four open stories still takes one: ${planned.body}`);
});

test("Inbox triage: a Board triage and a CLI triage of one item: one wins, the other is refused under the lock", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const cli = () => where.store.change((list) => lib("story", "inbox.js").triage(list, 24, "decline", { reason: "cli" }, { by: "you", agent: false, away: false, config: where.store.config }));
  const [board, other] = await Promise.all([post(dashboard, "/api/inbox/24/triage", { exit: "decline", reason: "board", expect: item(where, 24).updatedAt }), Promise.resolve().then(cli)]);
  assert.ok([200, 400, 409].includes(board.status), `the route answers: ${board.status} ${board.body}`);
  const wins = [board.status === 200, other.status === 200].filter(Boolean).length;
  assert.equal(wins, 1, `board ${board.status}, cli ${other.status}`);
  assert.equal(triaged(where).length, 1);
});

test("Abuse: a decline reason and a needs text with <script> come back escaped in the page", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  where.patch(11, { needs: `Q ${HOSTILE}` });
  const declined = await post(dashboard, "/api/inbox/24/triage", { exit: "decline", reason: `No ${HOSTILE}`, expect: item(where, 24).updatedAt });
  assert.equal(declined.status, 200, declined.body);
  const page = (await ask(dashboard, "/old")).body;
  assert.doesNotMatch(page, /<script>alert/);
  // #342, #890: the needs text shows in the header's needs-you popover (part top-needs); it comes from the status model, which prints < and > as "/" (dashboard-top-hotfix.md value 1)
  assert.match(text(part(page, "top-needs")), /Q "[^<>]*alert\(1\)/, "shown as text, never as a tag");
});

// ---------- Stop

const running = (where, id, pid, lanes = [{ name: "unit", status: "running" }, { name: "docs", status: "waiting" }]) =>
  where.record(id, { at: stamp(60000), pid, branch: "feature/a-6-search", sha: "a".repeat(7), pr: 31, story: 6, lanes });
const stopFile = (where, id) => path.join(where.records(), `${id}.stop`);
const lanesOf = (where, id) => JSON.parse(fs.readFileSync(path.join(where.records(), `${id}.json`), "utf8")).lanes.map((lane) => lane.status);

test("Stop: a request file as you and 202; again is Already stopping; a finished run is 409; unknown ids are 404", async (t) => {
  const where = board3(t, { withRuns: false });
  const dashboard = await serve(t, where.main);
  running(where, "4000-live", fakeCheck(t).pid);
  const answer = await post(dashboard, "/api/checks/4000-live/stop", {});
  assert.equal(answer.status, 202, answer.body);
  const request = JSON.parse(fs.readFileSync(stopFile(where, "4000-live"), "utf8"));
  assert.equal(request.by, "you");
  assert.ok(Date.parse(request.at));
  const again = await post(dashboard, "/api/checks/4000-live/stop", {});
  assert.deepEqual([again.status, json(again).error], [409, "Already stopping"]);
  where.record("4100-done", { at: stamp(60000), pid: 1, lanes: [{ name: "unit", status: "green", seconds: 1 }] });
  const done = await post(dashboard, "/api/checks/4100-done/stop", {});
  assert.deepEqual([done.status, json(done).error], [409, "Finished: nothing to stop"]);
  assert.equal(fs.existsSync(stopFile(where, "4100-done")), false);
  for (const id of ["..%2Fstories", "nope", "a.b"]) assert.equal((await post(dashboard, `/api/checks/${id}/stop`, {})).status, 404, id);
  assert.deepEqual([(await post(dashboard, "/api/checks/nope/stop", {})).body.includes("No such run")], [true]);
});

test("Stop: two stops at once make one request: one 202, one 409", async (t) => {
  const where = board3(t, { withRuns: false });
  const dashboard = await serve(t, where.main);
  running(where, "4200-live", fakeCheck(t).pid);
  const both = await Promise.all([post(dashboard, "/api/checks/4200-live/stop", {}), post(dashboard, "/api/checks/4200-live/stop", {})]);
  assert.deepEqual(both.map((one) => one.status).sort(), [202, 409]);
  assert.equal(json(both.find((one) => one.status === 409)).error, "Already stopping");
});

test("Stop: a check whose process is gone is marked stopped by the route: 200 { gone: true }, no request left", async (t) => {
  const where = board3(t, { withRuns: false });
  const dashboard = await serve(t, where.main);
  running(where, "4300-gone", await deadPid(t));
  const answer = await post(dashboard, "/api/checks/4300-gone/stop", {});
  assert.equal(answer.status, 200, answer.body);
  assert.equal(json(answer).gone, true);
  assert.deepEqual(lanesOf(where, "4300-gone"), ["stopped", "stopped"]);
  assert.ok(JSON.parse(fs.readFileSync(path.join(where.records(), "4300-gone.json"), "utf8")).stopped);
  assert.equal(fs.existsSync(stopFile(where, "4300-gone")), false);
});

test("Stop: a check whose pid was reused by a later process is marked stopped: 200 { gone: true }, no request left", { skip: !["win32", "linux"].includes(process.platform) }, async (t) => {
  const where = board3(t, { withRuns: false });
  const dashboard = await serve(t, where.main);
  const dayAgo = new Date(Date.now() - 24 * 3600000);
  where.record("4350-reused", { at: dayAgo.toISOString(), pid: fakeCheck(t).pid, lanes: [{ name: "unit", status: "running" }] });
  fs.utimesSync(path.join(where.records(), "4350-reused.json"), dayAgo, dayAgo);
  const answer = await post(dashboard, "/api/checks/4350-reused/stop", {});
  assert.equal(answer.status, 200, answer.body);
  assert.equal(json(answer).gone, true);
  assert.deepEqual(lanesOf(where, "4350-reused"), ["stopped"]);
  assert.equal(fs.existsSync(stopFile(where, "4350-reused")), false);
});

test("every POST route: no token, a foreign Host or Origin is 403, a non-JSON body 415, 17 KiB is 413; nothing written", async (t) => {
  const where = board3(t, { withRuns: false });
  const dashboard = await serve(t, where.main);
  running(where, "4400-live", fakeCheck(t).pid);
  const routes = [["/api/stories/11/answer", { text: "ok", expect: item(where, 11).updatedAt }], ["/api/inbox/24/triage", { exit: "decline", reason: "r", expect: item(where, 24).updatedAt }], ["/api/checks/4400-live/stop", {}]];
  const saved = snapshot(where);
  for (const [route, body] of routes) {
    assert.equal((await ask(dashboard, route, { method: "POST", origin: same(dashboard), body })).status, 403, `${route} without the token`);
    assert.equal((await post(dashboard, route, body, { token: "wrong" })).status, 403, `${route} with a wrong token`);
    assert.equal((await post(dashboard, route, body, { host: "evil.example" })).status, 403, `${route} foreign Host`);
    assert.equal((await post(dashboard, route, body, { origin: "http://evil.example" })).status, 403, `${route} foreign Origin`);
    assert.equal((await ask(dashboard, route, { method: "POST", origin: same(dashboard), token: TOKEN })).status, 415, `${route} no JSON`);
    assert.equal((await post(dashboard, route, { ...body, pad: "x".repeat(17 * 1024) })).status, 413, `${route} 17 KiB`);
  }
  assert.equal(snapshot(where), saved);
  assert.equal(fs.existsSync(stopFile(where, "4400-live")), false);
  assert.ok([200, 202].includes((await post(dashboard, routes[2][0], {})).status), "the control: the same route works with every check passed");
});
