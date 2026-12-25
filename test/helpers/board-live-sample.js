// The tools of the parts 1 to 4 and Plan tests of the new board (docs/specs/board-sections.md, #965), beside board-sections-sample.js.
// Required first: it records every git call of this process before any module takes execFileSync.
//   HOOKS beside those in board-sections-sample.js:
//   needs     [data-section="needs"] rows [data-need="<story id>"], each with a [data-line]; a red run without a story: [data-line=""]
//   lines     a row with a story line carries [data-line="<id>"] (on the row or inside it): needs, checks, agents, plan lists
//   checks    a [data-check] row opens by a click on its <summary>, or on itself when it has none
//   splitter  [role="separator"] with aria-valuenow, -valuemin, -valuemax; the line between two halves has aria-orientation="vertical"
//   footer    counts from the number of rows and the size in rows, never from a measured layout
const cp = require("node:child_process");
const gitCalls = [];
for (const name of ["execFileSync", "execFile", "spawn", "spawnSync"]) {
  const real = cp[name];
  const wrapped = function (file, args) {
    if (/(^|[\\/])git(\.exe)?$/i.test(String(file)) && Array.isArray(args)) gitCalls.push(args.map(String));
    return real.apply(this, arguments);
  };
  Object.defineProperties(wrapped, Object.getOwnPropertyDescriptors(real));
  cp[name] = wrapped;
}
const sample = require("./board-sections-sample");
const http = require("node:http");
const { drawLine } = require("./dashboard-live");
const { put } = require("./status-band");
const { legacyMove } = require("./stage-moves");
const { world, ago, words, need } = sample;

/** `ids` above the line, set an hour ago */
const line = (w, ids, more = {}) => drawLine(w.store, ids, { name: "Night", goal: "Ship it", at: ago(60), ...more });
/** `count` hand-offs, "Note 0" the newest → their files */
const notes = (w, count, from = 10) => Array.from({ length: count }, (_, i) => put(w.main, `.trickster/handoffs/${500 + i}-builder.md`, `# Note ${i}\n`, from + i));
/** A story in Building on its own branch */
const building = (w, title, branch) => { const id = w.add(title); w.move(id, "building", { branch }); return id; };
const red = (w, name, branch, more = {}) => w.check(name, { branch, lanes: [{ name: "unit", status: "red", seconds: 3 }], ...more });
const running = (w, name, branch, more = {}) => w.check(name, { branch, pid: process.pid, at: ago(1), lanes: [{ name: "unit", status: "running", seconds: 0, startedAt: ago(1) }], ...more });
/** A stage move dated `minutes` ago (the fact it writes is that old) */
const movedAt = (w, id, stage, fields, minutes) => legacyMove(w.store, id, stage, fields, { at: new Date(Date.now() - minutes * 60000) });

const summary = (page, name) => words(need(page, name === "reports" ? '[data-section="reports"] .gl' : `[data-section="${name}"] summary`));
const links = (el, id) => el.querySelectorAll("a").filter((a) => (id === undefined ? String(a.getAttribute("href")).startsWith("/story/") : a.getAttribute("href") === `/story/${id}`));
/** The element of `sel` that links story `id`, or undefined */
const rowOf = (page, sel, id) => page.$$(sel).find((el) => links(el, id).length);
/** The story line of `id` under `scope`: its links (title, and in Checks and Needs you the number) lead to the story, to no other */
function oneLink(page, scope, id) {
  const el = need(page, `${scope} [data-line="${id}"]`);
  require("node:assert/strict").deepEqual([...new Set(links(el).map((a) => a.getAttribute("href")))], [`/story/${id}`], `${scope} line ${id}`);
  return el;
}
/** A config whose normal profile is quiet after `quietMinutes` */
const quietly = (quietMinutes) => ({ work: { default: "normal", profiles: { normal: { quietMinutes } } } });

/** A GET whose body stays bytes */
const bytes = (dashboard, route) => new Promise((resolve, reject) => {
  http.get({ host: "127.0.0.1", port: dashboard.address().port, path: route, agent: false }, (res) => {
    const parts = [];
    res.on("data", (chunk) => parts.push(chunk));
    res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"], body: Buffer.concat(parts) }));
  }).on("error", reject);
});

/** One story of each row of the sorting table; the line was set an hour ago */
function sorting(t) {
  const w = world(t);
  const add = (title) => w.add(title);
  const agent = add("an agent on it"), flight = building(w, "past To do", "feature/flight"), heldFlight = building(w, "held past To do", "feature/held");
  const detour = add("finished detour"), openDetour = add("open detour"), done = add("done since the line"), old = add("done before the line");
  const merged = add("merged, not done"), held = add("held in To do"), next = add("has a place"), below = add("below the line"), belowBusy = add("below, worked on"), moved = add("above because the line moved");
  line(w, [agent, flight, heldFlight, detour, openDetour, done, old, merged, held, next, moved]);
  w.finish(detour); w.finish(done); w.finish(moved); w.finish(old, 120);
  for (const id of [detour, openDetour]) w.patch(id, { joined: { at: ago(30), why: "urgent" } });
  w.patch(merged, { link: { branch: "feature/merged", pr: 70 } });
  w.view({ ...w.store.read().view, prs: { 70: { state: "MERGED", mergedAt: ago(20) } }, branches: { "feature/flight": { head: "a".repeat(40), ahead: 1 }, "feature/held": { head: "a".repeat(40), ahead: 1 } } });
  for (const id of [held, heldFlight]) w.patch(id, { hold: { reason: "later", at: ago(1) } });
  w.agents([agent, belowBusy].map((id) => ({ role: "builder", job: `#${id} x`, since: ago(5), doingAt: ago(0), agentId: `a${id}` })));
  return { w, ids: { agent, flight, heldFlight, detour, openDetour, done, old, merged, held, next, below, belowBusy, moved } };
}

module.exports = { ...sample, bytes, sorting, gitCalls, line, notes, building, red, running, movedAt, summary, links, rowOf, oneLink, quietly, put };
