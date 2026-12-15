// #406 part 5 adoption on the Board (docs/specs/dashboard-components.md, Parts 5; targets 1, 4, 10, 12): the header's `+ Idea`,
// needs-you pill and stale-version pill, and the Inbox's "N stale" pill and triage bar, are ui components. New file: no existing
// test reads these sites' markup (the header tests of board-redesign.test.js are at their size limit). Read by data-ui and data-<param>.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, byAttr, oneByAttr, attr, text } = require("./helpers/board3");
const { PIN } = require("./helpers/project");
const { devAfter } = require("./helpers/dev-pin");

const get = async (dashboard, route = "/old") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };

test("header: + Idea is the primary ui button; the needs-you pill is a ui pill", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const right = oneByAttr(page, "data-zone", "right");
  const idea = byAttr(oneByAttr(right, "data-idea-open"), "data-ui", "button")[0];
  assert.ok(idea, "+ Idea is a ui button");
  assert.equal(attr(idea, "data-kind"), "primary", "+ Idea is the primary button");
  assert.match(text(idea), /Idea/);
  const needs = oneByAttr(right, "data-needs-pill");
  assert.ok(byAttr(needs, "data-ui", "pill").length, "the needs-you pill is a ui pill");
  assert.match(text(needs), /\b3 need you\b/);
});

test("header: the stale-version pill is an amber ui pill", async (t) => {
  const where = board3(t);
  const config = JSON.parse(fs.readFileSync(path.join(where.main, "trickster.config.json"), "utf8"));
  fs.writeFileSync(path.join(where.main, "trickster.config.json"), JSON.stringify({ ...config, trickster: devAfter(PIN) }));
  const right = oneByAttr(await get(await serve(t, where.main)), "data-zone", "right");
  const pill = byAttr(oneByAttr(right, "data-stale"), "data-ui", "pill")[0];
  assert.equal(attr(pill || "", "data-status"), "amber");
});

test("Inbox: the stale count is an amber ui pill; the triage bar is four small ui buttons keeping their data-triage", async (t) => {
  const dashboard = await serve(t, board3(t).main), page = await get(dashboard), rows = await get(dashboard, "/story/22");
  const stale = byAttr(oneByAttr(page, "data-col-head", "inbox"), "data-ui", "pill").find((one) => /\b1 stale\b/.test(text(one)));
  assert.equal(attr(stale || "", "data-status"), "amber", "the Inbox head's N stale");
  const bar = byAttr(rows, "data-triage");
  assert.deepEqual([...new Set(bar.map((one) => attr(one, "data-triage")))].sort(), ["accept", "decline", "duplicate", "snooze"]);
  for (const one of bar) assert.deepEqual([attr(one, "data-ui"), attr(one, "data-small")], ["button", "true"], attr(one, "data-triage"));
});
