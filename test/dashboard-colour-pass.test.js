// Dashboard colour pass (#237) and Board interaction rest (#238): docs/specs/dashboard-colour-pass.md, "Test plan" 1-6,
// over the fixture of helpers/board3.js. GitHub is the fake gh of helpers/fake-gh.js (TRICKSTER_GH), never the real one.
// Visual-only lines (kbd ink, the panel above the column heads, segment size, Done day columns) are checked by screenshot.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, lib, first, elements, attr, text, sleep, HOSTILE, ROOT } = require("./helpers/board3");

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const card = (page, id) => first(page, `<a\\b[^>]*\\bdata-story="${id}"`, "a");
const prDot = (html) => /var\(--([\w-]+)\)/.exec(first(html, '<i\\b[^>]*\\bpr-dot\\b', "i"))?.[1] ?? null;
const prPill = (html) => first(html, '<span\\b[^>]*\\bpr-pill\\b', "span");
const prListCalls = (file) => (fs.existsSync(`${file}.calls`) ? fs.readFileSync(`${file}.calls`, "utf8").split("\n").filter(Boolean).map(JSON.parse) : [])
  .filter((args) => args[0] === "pr" && args[1] === "list");

/** process.env gets `vars` for this test only (the server's gh helper reads process.env) */
function withEnv(t, vars) {
  const before = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}

/** A PR number on a story (its link keeps its branch) */
const setPr = (where, id, pr) => where.patch(id, { link: { ...where.store.read().items.find((one) => one.id === id).link, pr } });

const run = (conclusion, status = "COMPLETED") => ({ __typename: "CheckRun", name: `lane-${conclusion || status}`, status, conclusion });
const context = (state) => ({ __typename: "StatusContext", context: "trickster", state });
const open = (number, statusCheckRollup) => ({ number, state: "OPEN", headRefName: `branch-${number}`, baseRefName: "main", statusCheckRollup });

/**
 * board3 with a github.com origin and a fake gh answering one open PR list. PR cards: #7 PR 12 success (its last local
 * check red), #6 PR 31 failure (its local check running), #9 PR 40 pending, #8 PR 50 no checks, #14 PR 51 cancelled,
 * #12 PR 52 timed out beside one in progress, #5 PR 53 merged (not in the open list).
 */
function githubBoard(t, { origin = "https://github.com/alice/shop.git", env = {} } = {}) {
  const where = board3(t);
  where.git("remote", "add", "origin", origin);
  for (const [id, pr] of [[8, 50], [14, 51], [12, 52], [5, 53]]) setPr(where, id, pr);
  const file = path.join(where.dir, "fake gh prs.json");
  fs.writeFileSync(file, JSON.stringify([
    open(12, [run("SUCCESS"), context("SUCCESS"), run("SKIPPED"), run("NEUTRAL")]),
    open(31, [run("SUCCESS"), run("FAILURE")]),
    open(40, [run("SUCCESS"), run("", "QUEUED"), context("PENDING")]),
    open(50, []),
    open(51, [run("CANCELLED")]),
    open(52, [run("", "IN_PROGRESS"), run("TIMED_OUT")]),
    { ...open(53, [run("SUCCESS")]), state: "MERGED" },
  ]));
  withEnv(t, { TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: file, FAKE_GH_DOWN: "", ...env });
  return { ...where, file };
}

/** The Board once its condition holds, or the last one drawn after the deadline (the assert then names what is missing) */
async function boardWhen(dashboard, ready, ms = 5000) {
  for (const end = Date.now() + ms; ;) {
    const page = await get(dashboard);
    if (ready(page) || Date.now() > end) return page;
    await sleep(100);
  }
}

test("kind chip (1): each kind's chip in --kind-<k> on Board and Done cards; the tokens in look.css and TOKENS; no #b4bac4 in board.css", async (t) => {
  const where = board3(t, { config: { extensions: [{ kind: "kind", name: "screens", like: "fix" }] } });
  where.patch(13, { kind: "screens" });
  const page = await get(await serve(t, where.main));
  const chip = (html, token) => {
    const found = new RegExp(`<(\\w+)\\b[^>]*--kind-${token}\\b[^>]*>([^<]*)<`).exec(html);
    assert.ok(found, `no element in --kind-${token}: ${text(html)}`);
    return found[2].trim();
  };
  for (const [id, token, label] of [[4, "feature", "Feature"], [7, "fix", "Fix"], [9, "docs", "Docs"], [12, "other", "Chore"], [13, "other", "Screens"]]) {
    assert.equal(chip(card(page, id), token), label, `#${id}`);
  }
  assert.equal(chip(first(page, '<article\\b[^>]*\\bdata-done-story="16"', "article"), "feature"), "Feature", "a Done card");

  const { TOKENS } = lib("dashboard", "tokens.js");
  const accentLike = (name) => [`var(--${name})`, TOKENS[name]];
  assert.ok(accentLike("accent").includes(TOKENS["kind-feature"]), `kind-feature: ${TOKENS["kind-feature"]}`);
  assert.ok(accentLike("red").includes(TOKENS["kind-fix"]), `kind-fix: ${TOKENS["kind-fix"]}`);
  assert.equal(TOKENS["kind-docs"], "#2fb5a5");
  assert.ok(accentLike("muted").includes(TOKENS["kind-other"]), `kind-other: ${TOKENS["kind-other"]}`);
  assert.equal(TOKENS.colhead, "#b4bac4");
  const look = fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", "look.css"), "utf8");
  const root = /:root\s*\{([^}]*)\}/.exec(look)[1];
  for (const name of ["kind-feature", "kind-fix", "kind-docs", "kind-other", "colhead"]) assert.match(root, new RegExp(`--${name}\\s*:`), `look.css :root --${name}`);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", "board.css"), "utf8"), /#b4bac4/i);
});

test("GitHub PR read (2, 3): each rollup sets its card's PR dot, whatever the last local check says", async (t) => {
  const where = githubBoard(t);
  const dashboard = await serve(t, where.main);
  const page = await boardWhen(dashboard, (html) => prDot(card(html, 7)) === "green");
  for (const [id, colour, why] of [[7, "green", "success; its local check is red"], [6, "red", "a failed check; its local check runs"], [9, "amber", "queued and pending"],
    [8, "faint", "no checks"], [14, "red", "cancelled"], [12, "red", "timed out beats in progress"], [5, "faint", "merged: not in the open list"]]) {
    assert.equal(prDot(card(page, id)), colour, `#${id}: ${why}`);
  }
  for (const id of [7, 6, 9, 8, 14, 12, 5]) assert.doesNotMatch(prPill(card(page, id)), /CI state unknown/, `#${id} has a known state`);
});

test("GitHub PR read (2): one gh pr list per refresh, however many PR cards and page loads", async (t) => {
  const where = githubBoard(t);
  const dashboard = await serve(t, where.main);
  await boardWhen(dashboard, () => prListCalls(where.file).length > 0);
  for (const route of ["/", "/", "/?group=off", "/api/part/lanes", "/checks"]) await get(dashboard, route);
  const calls = prListCalls(where.file);
  assert.equal(calls.length, 1, `gh pr list calls: ${JSON.stringify(calls)}`);
  assert.equal(calls[0][calls[0].indexOf("--state") + 1], "open");
  assert.deepEqual(String(calls[0][calls[0].indexOf("--json") + 1]).split(",").sort(), ["number", "statusCheckRollup"]);
});

test("GitHub PR read (2, 3): gh failing, gh missing or an origin off github.com make every PR dot unknown", async (t) => {
  const unknown = (html) => [6, 7, 9].every((id) => /CI state unknown/.test(prPill(card(html, id))));
  for (const [why, options] of [["gh fails", { env: { FAKE_GH_DOWN: "1" } }], ["gh missing", { env: { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "no-such-gh.js") } }],
    ["origin not on github.com", { origin: "https://gitlab.com/alice/shop.git" }]]) {
    await t.test(why, async (sub) => {
      const where = githubBoard(sub, options);
      const page = await boardWhen(await serve(sub, where.main), unknown);
      for (const id of [6, 7, 9]) {
        assert.equal(prDot(card(page, id)), "faint", `#${id}`);
        assert.match(prPill(card(page, id)), /\btitle="CI state unknown"/, `#${id}`);
      }
    });
  }
});

test("run chips (4): Running now and Last runs chips titled '<Stage label> · #<id> <title>', escaped; the help line", async (t) => {
  const where = board3(t);
  where.patch(6, { title: `Search ${HOSTILE}` });
  const page = await get(await serve(t, where.main));
  const strip = first(page, "<section\\b[^>]*\\bdata-running-now", "section");
  const { loadRegistry } = lib("dashboard", "registry.js");
  const label = loadRegistry(where.main, where.store.config).stages.find((stage) => stage.id === "building").label;
  const chips = elements(strip, '<a\\b[^>]*href="/story/6"', "a");
  const running = first(strip, '<article\\b[^>]*data-check-running="2000-running"', "article");
  assert.ok(elements(running, '<a\\b[^>]*href="/story/6"', "a").length, "a chip in Running now");
  assert.ok(chips.length >= 2, "chips in Running now and Last runs");
  for (const chip of chips) {
    const title = attr(chip, "title");
    assert.ok(title !== null, `a title on ${chip.slice(0, 120)}`);
    assert.equal(text(`<b>${title}</b>`), `${label} · #6 Search ${HOSTILE}`);
    assert.doesNotMatch(chip.slice(0, chip.indexOf(">") + 1), /<script>/);
  }
  assert.match(text(strip), /Chip colour = the story's stage/);
});

test("lane head (5): one bar segment per story of the lane, with its stage colour class", async (t) => {
  const where = board3(t);
  const page = await get(await serve(t, where.main));
  const lane = first(page, '<section\\b[^>]*\\bdata-lane="1"', "section");
  const bar = first(lane, '<span\\b[^>]*\\blane-bar\\b', "span");
  const segments = [...bar.matchAll(/<i\b[^>]*>/g)].map(([tag]) => tag);
  const items = where.store.read().items;
  const ids = segments.map((tag) => Number(/#(\d+)/.exec(attr(tag + "</i>", "title") || "")?.[1]));
  assert.deepEqual([...ids].sort((a, b) => a - b), [4, 5, 11, 13, 16], "one segment per story");
  for (const [index, tag] of segments.entries()) {
    const stage = items.find((one) => one.id === ids[index]).stage;
    assert.match(attr(tag + "</i>", "class") || "", new RegExp(`(^|[\\s-])${stage}(\\s|$)`), `#${ids[index]} (${stage}): ${tag}`);
  }
});

test("Checks page (6): no Board filter row (All, Mine, Codex, Main story)", async (t) => {
  const where = board3(t);
  const page = await get(await serve(t, where.main), "/checks");
  assert.ok(!/data-filters\b/.test(page), "a filter row on /checks");
  assert.ok(!/data-main-filter\b/.test(page), "a Main story menu on /checks");
});
