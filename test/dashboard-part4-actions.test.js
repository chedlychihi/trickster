// Dashboard part 4 routes (docs/specs/dashboard-part4-routes.md, "Test plan", journey Actions 1-6, Refused, Abuse, Race,
// Cleanup; story #75): the step, note, Edit and picture POST routes, the picture GET and the Undo inverses through a
// server on port 0 that each test stops, over helpers/panel4.js, with TRICKSTER_AGENT=builder set on the server.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const h = require("./helpers/panel4");

const { panel4, serve, ask, post, json, same, TOKEN, panelOf, storyPage, first, attr, text, lib, PNG, PANEL, BARE, BRANCH, ROOT } = h;
const asAgent = (t, role = "builder") => { const before = process.env.TRICKSTER_AGENT; process.env.TRICKSTER_AGENT = role; t.after(() => { if (before === undefined) delete process.env.TRICKSTER_AGENT; else process.env.TRICKSTER_AGENT = before; }); };
const picturesDir = (where) => path.join(where.dir, "pictures");
const files = (where) => { try { return fs.readdirSync(picturesDir(where)).sort(); } catch { return []; } };
const snapshot = (where) => [...["stories.json", "facts.jsonl"].map((name) => { try { return fs.readFileSync(path.join(where.dir, name), "utf8"); } catch { return ""; } }), files(where).join("|")].join("\0");
async function setup(t) {
  asAgent(t);
  const where = panel4(t);
  const dashboard = await serve(t, where.main);
  const expect = (id = PANEL) => where.item(id).updatedAt;
  const send = (id, verb, body) => post(dashboard, `/api/stories/${id}/${verb}`, { expect: expect(id), ...body });
  return { where, dashboard, expect, send };
}
const ok = (answer) => { assert.equal(answer.status, 200, answer.body); return json(answer); };
const refused = async (answer, status, pattern) => { const got = await answer; assert.equal(got.status, status, got.body); if (pattern) assert.match(json(got).error, pattern); return json(got); };
const png64 = PNG.toString("base64");
const BROWSER = { headers: { "sec-fetch-site": "same-origin" } }; // what the dashboard page's own fetch sends

test("1. Add a step: 200 with its id, open on the story; tick it: done by you; untick it", async (t) => {
  const { where, send } = await setup(t);
  const added = ok(await send(PANEL, "steps", { text: "  Wire the toast  " }));
  assert.deepEqual([added.status, added.id, added.step, added.updatedAt], [200, PANEL, 6, where.item(PANEL).updatedAt]);
  assert.deepEqual(((s) => [s.text, s.done])(where.item(PANEL).steps.find((one) => one.id === 6)), ["Wire the toast", false]);
  const ticked = ok(await send(PANEL, "steps/6", { done: true }));
  assert.deepEqual([ticked.step, ticked.done], [6, true]);
  assert.equal(where.item(PANEL).steps.find((one) => one.id === 6).doneBy, "you", "you, never TRICKSTER_AGENT");
  ok(await send(PANEL, "steps/6", { done: false }));
  assert.equal(where.item(PANEL).steps.find((one) => one.id === 6).done, false);
});

test("2. Note: save over another answers was, Undo brings it back; clear, Undo brings it back; a CLI tick of a wont-do step is refused", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const saved = ok(await send(PANEL, "note", { text: "A newer note" }));
  assert.equal(saved.was, "Check the colours");
  assert.equal(where.item(PANEL).note.text, "A newer note");
  ok(await post(dashboard, `/api/stories/${PANEL}/note`, { text: saved.was, expect: saved.updatedAt }));
  assert.equal(where.item(PANEL).note.text, "Check the colours");
  const cleared = ok(await send(PANEL, "note", { clear: true }));
  assert.equal(cleared.was, "Check the colours");
  assert.equal(where.item(PANEL).note, undefined);
  ok(await post(dashboard, `/api/stories/${PANEL}/note`, { text: cleared.was, expect: cleared.updatedAt }));
  assert.equal(where.item(PANEL).note.text, "Check the colours");
  const cli = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "step-done", String(PANEL), "3"], { cwd: where.wt, encoding: "utf8", windowsHide: true, timeout: 30000 });
  assert.notEqual(cli.status, 0);
  assert.match(cli.stderr + cli.stdout, /Step 3 is resolved wont-do: it has no tick/);
  assert.equal(where.item(PANEL).steps[2].resolution.kind, "wont-do");
});

test("3. Edit: title, Done when, milestone and parent in one Save; branch replacement refused; Undo puts each back", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const old = where.item(PANEL);
  await refused(send(PANEL, "edit", { fields: { branch: `${BRANCH}-two` } }), 409, /one story, one PR/);
  const fields = { title: "Panel story two", doneWhen: ["One line", "Two lines"], milestone: "v2", parent: null, branch: BRANCH };
  const saved = ok(await send(PANEL, "edit", { fields }));
  const now = where.item(PANEL);
  assert.deepEqual([now.title, now.doneWhen, now.milestone, now.parent ?? null, now.link.branch, now.stage], [...Object.values(fields), "building"]);
  assert.deepEqual(saved.before, { title: "Panel story", doneWhen: old.doneWhen, milestone: "v1", parent: 2, branch: BRANCH });
  ok(await post(dashboard, `/api/stories/${PANEL}/edit`, { fields: saved.before, expect: saved.updatedAt }));
  const back = where.item(PANEL);
  assert.deepEqual([back.title, back.doneWhen, back.milestone, back.parent, back.link.branch, back.stage], [old.title, old.doneWhen, old.milestone, old.parent, BRANCH, "building"]);
});

test("4. Add a png: the file in <state>/pictures, { path, by: you } on the story, GET /api/pictures/<name> sends its bytes", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const before = files(where);
  const added = ok(await send(PANEL, "pictures", { type: "image/png", data: png64 }));
  assert.match(added.picture, /^\d{14}-[0-9a-f]{8}\.png$/);
  assert.deepEqual(files(where), [...before, added.picture].sort());
  const entry = where.item(PANEL).pictures.at(-1);
  assert.deepEqual([path.basename(entry.path), entry.by], [added.picture, "you"]);
  const got = await new Promise((resolve, reject) => require("node:http").get({ host: "127.0.0.1", port: dashboard.address().port, path: `/api/pictures/${added.picture}`, agent: false }, (res) => {
    const chunks = []; res.on("data", (c) => chunks.push(c)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
  }).on("error", reject));
  assert.equal(got.status, 200);
  assert.equal(got.headers["content-type"], "image/png");
  assert.equal(got.headers["x-content-type-options"], "nosniff");
  assert.ok(got.body.equals(PNG), "its bytes, raw");
});

test("5. Move then Undo last move from the panel: the stage back, both moves by you; no button after Inbox, Done or an accepted triage move", async (t) => {
  const { where, dashboard, send } = await setup(t);
  ok(await send(PANEL, "stage", { stage: "checks" }));
  const panel = panelOf(await storyPage(dashboard, PANEL), PANEL);
  assert.match(panel, /data-stage-undo/);
  const aside = first(await storyPage(dashboard, PANEL), "<aside\\b[^>]*data-story-panel", "aside");
  ok(await post(dashboard, `/api/stories/${PANEL}/stage`, { stage: "building", expect: attr(aside, "data-updated") }));
  assert.equal(where.item(PANEL).stage, "building");
  assert.deepEqual(where.item(PANEL).stageLog.slice(-2).map((entry) => [entry.stage, entry.by]), [["checks", "you"], ["building", "you"]]);
  ok(await send(4, "stage", { stage: "inbox" }));
  ok(await post(dashboard, "/api/inbox/24/triage", { exit: "accept", main: 2, expect: where.item(24).updatedAt }));
  for (const id of [4, 24, 16]) assert.doesNotMatch(panelOf(await storyPage(dashboard, id), id), /data-stage-undo/, `#${id}`);
});

test("5b. Undo last move is story undo (#376): a forced fact with why undo; refused once the story changed after its last move", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const forced = () => fs.readFileSync(path.join(where.dir, "facts.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((one) => one.kind === "forced");
  const moved = ok(await send(PANEL, "stage", { stage: "checks" }));
  const undone = ok(await post(dashboard, `/api/stories/${PANEL}/undo`, { expect: moved.updatedAt }, BROWSER));
  assert.equal(undone.item?.stage ?? where.item(PANEL).stage, "building");
  assert.equal(where.item(PANEL).stage, "building");
  assert.equal(forced().at(-1)?.data?.why, "undo");
  assert.equal(where.item(PANEL).stageLog.at(-1).why, "undo");
  ok(await send(PANEL, "stage", { stage: "checks" }));
  ok(await send(PANEL, "note", { text: "Changed after the move" }));
  const count = forced().length;
  await refused(post(dashboard, `/api/stories/${PANEL}/undo`, { expect: where.item(PANEL).updatedAt }, BROWSER), 409, /changed after its last move/);
  assert.equal(where.item(PANEL).stage, "checks");
  assert.equal(forced().length, count, "no forced fact");
});

test("5c. Undo last move from outside the page (#376): the token alone, or without Sec-Fetch-Site, is 403; nothing written", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const moved = ok(await send(PANEL, "stage", { stage: "checks" }));
  const facts = fs.readFileSync(path.join(where.dir, "facts.jsonl"), "utf8");
  await refused(h.ask(dashboard, `/api/stories/${PANEL}/undo`, { method: "POST", token: TOKEN, body: { expect: moved.updatedAt } }), 403);
  await refused(post(dashboard, `/api/stories/${PANEL}/undo`, { expect: moved.updatedAt }), 403);
  assert.equal(where.item(PANEL).stage, "checks");
  assert.equal(fs.readFileSync(path.join(where.dir, "facts.jsonl"), "utf8"), facts, "no forced fact");
});

test("6. Each Undo posts its inverse with the answer's updatedAt and the story ends as before the action", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const strip = (item) => JSON.parse(JSON.stringify({ ...item, updatedAt: 0, touchedAt: 0, stageLog: 0, log: 0, changedByYou: 0, order: 0, note: item.note?.text, steps: item.steps.map(({ at, doneAt, doneBy, resolution, ...one }) => ({ ...one, resolution: resolution?.kind })) }));
  const start = strip(where.item(PANEL));
  const tick = ok(await send(PANEL, "steps/5", { done: true }));
  ok(await post(dashboard, `/api/stories/${PANEL}/steps/5`, { done: false, expect: tick.updatedAt }));
  const edit = ok(await send(PANEL, "edit", { fields: { needs: "", size: "none" } }));
  assert.deepEqual(edit.before, { needs: "Which colour for the pill?\nThe second line", size: "M" });
  ok(await post(dashboard, `/api/stories/${PANEL}/edit`, { fields: edit.before, expect: edit.updatedAt }));
  const note = ok(await send(PANEL, "note", { text: "Other" }));
  ok(await post(dashboard, `/api/stories/${PANEL}/note`, { text: note.was, expect: note.updatedAt }));
  const moved = ok(await send(PANEL, "stage", { stage: "checks" }));
  ok(await post(dashboard, `/api/stories/${PANEL}/stage`, { stage: moved.from, expect: moved.updatedAt }));
  assert.deepStrictEqual(strip(where.item(PANEL)), start, "every value restored (key order is irrelevant)");
  assert.equal(where.item(PANEL).needs, "Which colour for the pill?\nThe second line", "the needs text byte-identical, newline kept");
  const fresh = ok(await send(4, "note", { text: "First note" }));
  assert.equal(fresh.was, null);
  ok(await post(dashboard, "/api/stories/4/note", { clear: true, expect: fresh.updatedAt }));
  assert.equal(where.item(4).note, undefined, "was null: the Undo clears");
});

test("Refused steps, ticks and notes: each status and text; nothing written", async (t) => {
  const { where, dashboard, send } = await setup(t);
  where.patch(BARE, { steps: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, text: `Step ${i + 1}`, done: false })), nextStep: 11 });
  const saved = snapshot(where);
  await refused(send(PANEL, "steps", { text: "   " }), 400, /^A step is 1 to 2000 characters \(Unicode code points\): longer words go in the story's details$/);
  await refused(send(PANEL, "steps", { text: "x".repeat(2001) }), 400, /^A step is 1 to 2000 characters \(Unicode code points\): longer words go in the story's details$/);
  await refused(send(BARE, "steps", { text: "One more" }), 400, /^(?=.*split)(?=.*park)/i); // #313: 10 open steps at most
  await refused(send(16, "steps", { text: "Late" }), 409, /^#16 is Done: a new step goes to the Inbox$/);
  await refused(send(PANEL, "steps/99", { done: true }), 404, /^No step 99 in #27$/);
  await refused(send(PANEL, "steps/3", { done: true }), 409, /^Step 3 is resolved wont-do: it has no tick$/);
  await refused(send(PANEL, "steps/5", { done: "yes" }), 400, /^done is true or false$/);
  await refused(send(PANEL, "note", { text: "  " }), 400, /^Write the note first$/);
  await refused(send(PANEL, "note", { text: "x".repeat(2001) }), 400, /^A note is 2000 characters at most$/);
  await refused(send(4, "note", { clear: true }), 409, /^#4 has no note$/);
  await refused(send(PANEL, "note", { text: "x", clear: true }), 400, /^A note is \{ text \} or \{ clear: true \}$/);
  await refused(send(PANEL, "note", {}), 400, /^A note is \{ text \} or \{ clear: true \}$/);
  await refused(post(dashboard, "/api/stories/999/steps", { text: "x", expect: "x" }), 404, /^No story #999$/);
  await refused(post(dashboard, "/api/stories/abc/steps", { text: "x", expect: "x" }), 404, /^Not found$/);
  await refused(post(dashboard, "/api/stories/27/steps/x1", { done: true, expect: "x" }), 404, /^Not found$/);
  assert.equal(snapshot(where), saved);
});

test("Refused Edits: the shape check per key, the story rules, the fact-decided PR, the card-fixed kind; nothing written", async (t) => {
  const { where, send } = await setup(t);
  const saved = snapshot(where);
  const edit = (fields) => send(PANEL, "edit", { fields });
  await refused(edit({}), 400, /^Edit: nothing changed$/);
  await refused(send(PANEL, "edit", {}), 400, /^Edit: nothing changed$/);
  await refused(edit({ stage: "done" }), 400, /^Edit: stage is not an Edit field$/);
  await refused(edit(JSON.parse('{"__proto__":{"title":"x"}}')), 400, /^Edit: __proto__ is not an Edit field$/);
  await refused(edit({ pr: "x" }), 400, /^Edit: pr must be a number or null$/);
  await refused(edit({ doneWhen: "one" }), 400, /^Edit: doneWhen must be a list of lines$/);
  await refused(edit({ title: 5 }), 400, /^Edit: title must be a string$/);
  await refused(edit({ title: "x".repeat(121) }), 400, /^A title is 120 characters at most \(the rest goes in its details\)$/);
  await refused(edit({ doneWhen: ["1", "2", "3", "4", "5", "6"] }), 400, /^Done when needs at most 5 nonempty lines, each at most 120 characters$/);
  await refused(edit({ pr: 42 }), 409, /^#27 is linked to PR #41: one story, one PR\./);
  await refused(edit({ kind: "fix" }), 409, /^#27's kind is fixed \(feature\): it has a job card/);
  assert.equal(snapshot(where), saved);
});

test("Refused pictures: 10 MB + 1, a text file as png, non-base64, a 14 MiB + 1 body; the pictures folder unchanged", async (t) => {
  const { where, send } = await setup(t);
  const saved = snapshot(where);
  const big = Buffer.alloc(10 * 1024 * 1024 + 1); PNG.copy(big);
  await refused(send(PANEL, "pictures", { type: "image/png", data: big.toString("base64") }), 413, /^A picture is 10 MB at most$/);
  await refused(send(PANEL, "pictures", { type: "image/png", data: Buffer.from("just some text").toString("base64") }), 400, /^That file is not a png picture$/);
  await refused(send(PANEL, "pictures", { type: "image/png", data: "not base64 at all!*" }), 400, /^A picture is base64 data$/);
  await refused(send(PANEL, "pictures", { type: "image/bmp", data: png64 }), 400, /^A picture is a png, jpg, gif or webp$/);
  await refused(send(PANEL, "pictures", { type: "image/png", data: png64, pad: "x".repeat(14 * 1024 * 1024 + 1) }), 413, /^Body too large$/);
  assert.equal(snapshot(where), saved);
});

test("every part 4 route: no token, a foreign Host or Origin is 403, a non-JSON body 415; bad picture names are 404", async (t) => {
  const { where, dashboard, expect } = await setup(t);
  const routes = [["steps", { text: "x" }], ["steps/5", { done: true }], ["note", { text: "x" }], ["edit", { fields: { title: "x" } }], ["pictures", { type: "image/png", data: png64 }]];
  const saved = snapshot(where);
  for (const [verb, extra] of routes) {
    const route = `/api/stories/${PANEL}/${verb}`, body = { ...extra, expect: expect() };
    assert.equal((await ask(dashboard, route, { method: "POST", origin: same(dashboard), body })).status, 403, `${verb} without the token`);
    assert.equal((await post(dashboard, route, body, { host: "evil.example" })).status, 403, `${verb} foreign Host`);
    assert.equal((await post(dashboard, route, body, { origin: "http://evil.example" })).status, 403, `${verb} foreign Origin`);
    assert.equal((await ask(dashboard, route, { method: "POST", origin: same(dashboard), token: TOKEN })).status, 415, `${verb} no JSON`);
  }
  assert.equal(snapshot(where), saved);
  const name = path.basename(where.pictures[0]);
  assert.equal((await ask(dashboard, `/api/pictures/${name}`)).status, 200, "the control: a listed picture");
  for (const bad of ["..%2Fstories.json", "20260101000000-deadbeef.png", "__proto__", `${name}.txt`]) assert.equal((await ask(dashboard, `/api/pictures/${bad}`)).status, 404, bad);
  assert.equal((await ask(dashboard, `/api/pictures/${name}`, { host: "evil.example" })).status, 403);
});

test("Abuse: a step, note, title, milestone and branch with <script> come back escaped; a picture named in the body is never a path", async (t) => {
  const { where, dashboard, send } = await setup(t);
  const bad = '<script>alert(1)</script>';
  ok(await send(PANEL, "steps", { text: `S ${bad}` }));
  ok(await send(PANEL, "note", { text: `N ${bad}` }));
  ok(await send(PANEL, "edit", { fields: { title: `T ${bad}`, milestone: `M ${bad}` } }));
  await refused(send(PANEL, "edit", { fields: { branch: `feature/a-27-${bad}` } }), 400, /^A branch name only$/);
  const page = await storyPage(dashboard, PANEL);
  assert.doesNotMatch(page, /<script>alert/);
  for (const word of ["S ", "N ", "T ", "M "]) assert.ok(panelOf(page, PANEL).includes(`${word}&lt;script&gt;`), word);
  const before = files(where);
  const added = ok(await send(PANEL, "pictures", { type: "image/png", data: png64, name: "../../evil.png", path: "../evil.png" }));
  assert.deepEqual(files(where), [...before, added.picture].sort());
  assert.equal(fs.existsSync(path.join(where.dir, "evil.png")) || fs.existsSync(path.join(where.main, "evil.png")), false);
});

test("Race: two ticks with one expect: one 200, one 409 changed; a CLI set then an Edit: the Edit refused; an Undo after a change; a picture of a changed story removed", async (t) => {
  const { where, dashboard, expect, send } = await setup(t);
  const both = await Promise.all([1, 2].map(() => post(dashboard, `/api/stories/${PANEL}/steps/5`, { done: true, expect: expect() })));
  assert.deepEqual(both.map((one) => one.status).sort(), [200, 409]);
  assert.equal(json(both.find((one) => one.status === 409)).code, "changed");
  const stale = expect();
  const cli = lib("story", "typed-set.js").typedSet(where.store, PANEL, { title: "Set by the CLI" }, { by: "you", agent: false });
  assert.equal(cli.status, 200, cli.error);
  const edit = await refused(post(dashboard, `/api/stories/${PANEL}/edit`, { fields: { title: "Set by the page" }, expect: stale }), 409, /^#27 changed since you read it: read it again$/);
  assert.equal(edit.code, "changed");
  assert.equal(where.item(PANEL).title, "Set by the CLI");
  const note = ok(await send(PANEL, "note", { text: "Undo me" }));
  ok(await send(PANEL, "steps", { text: "Meanwhile" }));
  assert.equal((await refused(post(dashboard, `/api/stories/${PANEL}/note`, { text: note.was, expect: note.updatedAt }), 409)).code, "changed");
  assert.equal(where.item(PANEL).note.text, "Undo me", "nothing written by a refused Undo");
  const before = files(where);
  assert.equal((await refused(post(dashboard, `/api/stories/${PANEL}/pictures`, { type: "image/png", data: png64, expect: stale }), 409)).code, "changed");
  assert.deepEqual(files(where), before, "the written file removed");
});
