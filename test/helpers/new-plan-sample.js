// The project of the Plan panel tests (docs/specs/dashboard-complete.md, Part B, #974): a goal started two days ago with five stored steps
// (three merged stories, one building with PR 413, one waiting), a track "Dashboard" of three of them and a track "Tests" of fifteen open
// stories, the first with a long title and no short. A folder with spaces and non-ASCII letters (fixture of dashboard-live.js).
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { fixture, patch, add, ago, legacyMove, lib } = require("./new-board-sample");

const GOAL = "Safer guards and clearer docs <img src=x onerror=alert(1)>";
const LONG = "A very long technical name for a story that goes on and on and on past sixty characters";
const DAY = 86400000;

const change = (where, apply) => assert.equal(where.store.change((list) => ({ status: 200, list: apply(list) }), { placement: { agent: false } }).status, 200); // bulk owner filings while no track is active: no General, which holds 60
const writePlan = (where, plan) => fs.writeFileSync(path.join(where.dir, "plan.json"), JSON.stringify({ version: 1, tracks: [], needs: [], ...plan }));
const track = (id, name, stories) => ({ id, name, direction: `Why ${name}`, stories, retiredAt: null });

function planSample(t, { goal = true } = {}) {
  const where = fixture(t);
  fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true });
  const make = (title, short) => { const item = add(where, { title, kind: "feature" }); if (short) patch(where, item.id, { short }); return item.id; };
  const done = ["First step", "Second step", "Third step"].map((short, at) => {
    const id = make(`${short}, the long name`, short), at_ = ago(DAY);
    legacyMove(where.store, id, "done");
    patch(where, id, { doneAt: at_, resolution: { kind: "done", merged: true, pr: 400 + at, by: "merge", at: at_ } });
    return id;
  });
  const building = 3, waiting = make("Shared structures in your projects", "Shared structures");
  patch(where, building, { short: "Temp folders", link: { branch: "feature/a-3-search", pr: 413 } });
  const many = Array.from({ length: 15 }, (_, n) => make(n ? `Filler ${n}` : LONG));
  // parked, so the computed steps of the tracks (#981) add none to the five typed ones
  many.forEach((id) => patch(where, id, { hold: { reason: "later", at: new Date().toISOString() } }));
  const ids = [...done, building, waiting], texts = ["First step", "Second step", "Third step", "Temp folders", "Shared structures"];
  const startedAt = ago(2 * DAY);
  if (goal) change(where, (list) => ({ ...list, batch: { name: "Round two", goal: GOAL, ids, at: startedAt } }));
  const steps = ids.map((story, at) => ({ n: at + 1, text: texts[at], story, pr: null, state: "", done: false }));
  writePlan(where, {
    tracks: [track("dashboard", "Dashboard", [done[0], building, waiting]), track("tests", "Tests", many)],
    ...(goal ? { goal: { batch: "Round two", next: 6, steps } } : {}),
  });
  return { where, done, building, waiting, many, texts, startedAt };
}

/** Opens the Plan strip the way a person does */
const openPlan = (page) => page.$('[data-strip="plan"] summary').click();

module.exports = { planSample, openPlan, writePlan, track, change, GOAL, LONG, lib };
