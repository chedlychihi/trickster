// GET /api/checks: what is red or runs now, and what ran before, by night and day (docs/specs/story-window-checks.md, values 12 to 16;
// rules: story-window-checks-data.md, "A part", "A row"). Reads only: this PC's check records and the kept runs of GitHub.
const { isRunning } = require("./run-rows");
const { linesOf } = require("./prs");
const { headOf } = require("./branch-heads");
const { clip, MAX_TITLE } = require("../story/text");

const HOUR = 3600000, APART = 8 * HOUR, GROUPS = 4, OFTEN_RUNS = 100, OFTEN_LEAST = 10, TAIL = 6;
const PIECE = /^(.+)\.(\d+)of(\d+)$/;
const atOf = (text) => Date.parse(text) || 0;

/** A part of a record of this PC */
function partOf(lane, place, running) {
  const status = ["green", "red", "skipped"].includes(lane.status) ? lane.status : lane.status === "running" && running ? "running" : lane.status === "waiting" && running ? "waiting" : "stopped";
  return { name: lane.name, place, status, seconds: lane.seconds, startedAt: lane.startedAt, usual: lane.usual,
    ...(typeof lane.reason === "string" ? { reason: lane.reason.slice(0, 200) } : {}),
    ...(status === "red" && lane.output ? { got: linesOf(lane.output) } : {}),
    ...(status === "running" && lane.tail?.length ? { tail: lane.tail.slice(-TAIL).map(String) } : {}) };
}

/** One record of this PC as a try */
function triesOfPc(state) {
  return state.checks.map((run) => {
    const running = isRunning(run, state.now) && state.now - atOf(run.at) < 12 * HOUR; // older: lost, no result
    return { id: run.id, ids: [run.id], source: "pc", at: run.at, seconds: run.seconds, story: run.story, branch: run.branch, sha: run.sha, pr: run.pr,
      kind: run.kind, running, parts: run.lanes.map((lane, place) => partOf(lane, place, running)) };
  });
}

/** All GitHub runs of one commit (on one branch) as one try; a running run adds no part */
function triesOfGithub(state, got) {
  const { kindOf } = require("../lib/config-ci");
  const required = state.config?.prGate?.requiredChecks;
  const own = got.repo ? `https://github.com/${got.repo}/`.toLowerCase() : null;
  const link = (url) => (own && String(url || "").toLowerCase().startsWith(own) ? url : undefined);
  const tries = new Map();
  for (const run of [...got.runs, ...got.live].sort((a, b) => atOf(a.createdAt) - atOf(b.createdAt))) {
    const main = run.branch === state.config.branches.base && run.event !== "pull_request";
    const key = `${main ? "main" : run.pr || run.branch}@${run.sha}`;
    const one = tries.get(key) || { id: `gh-${run.id}`, ids: [], source: "github", branch: run.branch, sha: run.sha, pr: run.pr, main, running: false, parts: [], at: run.createdAt, end: 0, flows: [] };
    tries.set(key, one);
    one.id = `gh-${run.id}`;
    one.ids.push(`gh-${run.id}`);
    one.at = run.createdAt;
    one.title = run.title || one.title;
    if (!run.result || !one.running) one.url = link(run.url) || one.url; // a running check links to the run that runs
    if (!run.result) { one.running = true; continue; }
    one.end = Math.max(one.end, atOf(run.updatedAt));
    one.seconds = Math.max(0, Math.round((one.end - atOf(one.at)) / 1000));
    if (run.result === "green") one.flows.push(run.workflow);
    for (const part of run.parts) {
      const optional = part.system && kindOf({ name: part.jobName, workflow: run.workflow, link: part.url }, required, got.repo) === "non-required";
      one.parts.push({ name: part.name, system: part.system, status: part.result, seconds: part.seconds, ...(part.result === "red" ? { url: link(part.url) } : {}), flow: run.workflow,
        ...(part.lines?.length ? { got: { test: part.test, lines: part.lines } } : {}), ...(optional ? { optional: true } : {}) });
    }
  }
  return [...tries.values()];
}

const partKey = (source, part) => `${source} ${part.system || ""} ${part.name}`;

/** The result of each part over tries, oldest first: the newest try that ran it to an end. → { parts: Map, since: red without a gap } */
function resultsOf(tries) {
  const parts = new Map();
  let since = null;
  for (const one of tries) {
    for (const part of one.parts) if (part.status === "green" || part.status === "red") parts.set(partKey(one.source, part), { ...part, source: one.source, try: one });
    const mine = [...parts].filter(([, part]) => part.source === one.source);
    const drop = (gone) => { for (const [key, part] of mine) if (gone(part)) parts.delete(key); };
    for (const part of one.parts.filter((each) => each.status === "green")) {
      if (part.name === "_all") drop((old) => old.system === part.system && old.name !== "_all");
      const piece = PIECE.exec(part.name), base = piece ? piece[1] : part.name;
      // the lane unsplit, or every piece of a newer split, clears the pieces of the split before
      const whole = !piece || Array.from({ length: Number(piece[3]) }, (_, n) => parts.get(partKey(one.source, { system: part.system, name: `${base}.${n + 1}of${piece[3]}` }))).every((each) => each?.status === "green");
      if (!whole) continue;
      drop((old) => {
        const other = PIECE.exec(old.name);
        return old.system === part.system && old.try !== one && (other ? other[1] === base && other[3] !== piece?.[3] : Boolean(piece) && old.name === base);
      });
    }
    // main's runs check everything: a newer green run of a workflow clears the parts of its system that are gone
    if (one.main) {
      const systems = new Set(one.parts.map((part) => part.system));
      drop((old) => old.try !== one && one.flows.includes(old.flow) && systems.has(old.system) && !one.parts.some((part) => part.name === old.name && part.system === old.system));
    }
    const red = [...parts.values()].some((part) => part.status === "red");
    since = red ? since || one.at : null;
  }
  return { parts, since };
}

/** The row of one story or branch from its tries, oldest first */
function rowOf(key, tries, names) {
  const { parts, since } = resultsOf(tries);
  const all = [...parts.values()], red = all.filter((part) => part.status === "red");
  const newest = tries.at(-1);
  return { key, ...names(key, newest, tries), at: newest.at, running: tries.some((one) => one.running), result: red.length ? "failed" : all.length ? "passed" : "stopped",
    since: red.length ? since : undefined, all: all.map(({ try: one, ...part }) => part), tries };
}

/** The clusters of one key's tries: tries less than 8 hours apart stay together */
function clustersOf(tries) {
  const out = [];
  for (const one of tries) {
    const last = out.at(-1);
    if (last && atOf(one.at) - atOf(last.at(-1).at) < APART) last.push(one); else out.push([one]);
  }
  return out;
}

/** "Night to <day>" (18:00 to 08:00) or "<day>" (08:00 to 18:00), this PC's clock */
function groupOf(iso) {
  const at = new Date(atOf(iso)), night = at.getHours() >= 18 || at.getHours() < 8;
  const day = new Date(at.getFullYear(), at.getMonth(), at.getDate() + (at.getHours() >= 18 ? 1 : 0));
  return { night, day: day.getTime(), key: day.getTime() + (night ? 0 : 1) };
}

/** The part that fails most on this PC: parts with 10 runs or more, over their last 100 */
function oftenOf(checks) {
  const parts = new Map();
  for (const run of checks) for (const lane of run.lanes) {
    if (lane.status !== "green" && lane.status !== "red") continue;
    const part = parts.get(lane.name) || { name: lane.name, failed: 0, total: 0 };
    if (part.total >= OFTEN_RUNS) continue;
    part.total += 1;
    part.failed += lane.status === "red" ? 1 : 0;
    parts.set(lane.name, part);
  }
  return [...parts.values()].filter((part) => part.total >= OFTEN_LEAST && part.failed).sort((a, b) => b.failed / b.total - a.failed / a.total || a.name.localeCompare(b.name));
}

/** The commit main stands at: its title, and the pull request the title names ("… (#12)", "Merge pull request #12 …") */
function commitOf(title) {
  if (!title) return {};
  const pr = /\(#(\d+)\)$|^Merge pull request #(\d+)\b/.exec(title);
  return { commit: title.replace(/\s*\(#\d+\)$/, ""), ...(pr ? { pr: Number(pr[1] || pr[2]) } : {}) };
}

/** `?from=<n>`: 4 groups from the n-th */
function checksData(state, params) {
  const got = require("./github-runs").keptRuns(state.root, state.store.dir, state.now, require("./prs").githubRepo(state.root));
  const base = state.config.branches.base;
  const items = state.list.items, byId = new Map(items.map((item) => [item.id, item]));
  const itemOf = (one) => byId.get(one.story) || items.find((item) => (one.pr && item.link?.pr === one.pr) || (one.branch && one.branch !== base && item.link?.branch === one.branch));
  const openPrs = new Set((state.prChecks?.rows || []).flatMap((row) => [row.branch, row.pr]));

  const byKey = new Map();
  for (const one of [...triesOfPc(state), ...triesOfGithub(state, got)].sort((a, b) => atOf(a.at) - atOf(b.at))) {
    const item = one.main ? undefined : itemOf(one);
    // a pull request from a fork's branch named like main stands under its pull request
    const key = one.main ? "main:github" : item ? item.id : one.source === "github" && one.branch === base ? `#${one.pr || one.branch}` : one.branch || (one.kind === "train" ? "train" : one.id);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(one);
  }
  const names = (key, newest, tries) => {
    const item = byId.get(key);
    const pr = item?.link?.pr || newest.pr;
    return item ? { story: item.id, title: clip(item.title, MAX_TITLE), ...(item.short ? { short: item.short } : {}), ...(pr ? { pr } : {}) }
      : key === "main:github" || key === base ? { branch: base, main: true, ...commitOf(tries.findLast((one) => one.title)?.title) } : { branch: newest.branch || String(key), ...(pr ? { pr } : {}) };
  };

  // Now: main first, then every story or branch whose newest row runs, or is red where red counts
  const older = (part) => {
    if (part.source !== "pc") return false;
    const run = part.try;
    if (!run.sha) return true;
    const head = headOf(state.root, run.branch);
    return Boolean(head) && head !== run.sha;
  };
  const counts = (key) => {
    const item = byId.get(key);
    if (item) return item.stage !== "done" || openPrs.has(item.link?.branch);
    return key === base || openPrs.has(key) || (String(key).startsWith("#") && openPrs.has(Number(String(key).slice(1))));
  };
  const now = [], clusters = [];
  const mainTries = [...(byKey.get("main:github") || []), ...(byKey.get(base) || [])].sort((a, b) => atOf(a.at) - atOf(b.at));
  byKey.delete("main:github");
  const mainRow = mainTries.length ? rowOf("main:github", mainTries, names) : null;
  let mainStands = false;
  if (mainRow) {
    const red = [...resultsOf(mainTries).parts.values()].filter((part) => part.status === "red" && !older(part));
    if (red.length || mainRow.running) { now.push(mainRow); mainStands = red.length > 0; }
  }
  for (const [key, tries] of byKey) {
    const rows = clustersOf(tries).map((cluster) => rowOf(key, cluster, names));
    const last = rows.at(-1);
    const red = [...resultsOf(last.tries).parts.values()].filter((part) => part.status === "red");
    const live = red.filter((part) => !older(part));
    if (red.length && !live.length) last.older = true;
    // main of this PC stands in the main row above while it is red there
    const inNow = key === base ? mainStands : last.running || (live.length > 0 && counts(key));
    if (inNow) { if (key !== base) now.push(last); last.inNow = true; }
    clusters.push(...rows);
  }
  now.sort((a, b) => (b.key === "main:github") - (a.key === "main:github") || (b.result === "failed") - (a.result === "failed") || atOf(b.at) - atOf(a.at));

  // Earlier: one row a story or branch in a group
  const groups = new Map();
  for (const row of clusters) {
    const group = groupOf(row.at);
    if (!groups.has(group.key)) groups.set(group.key, { ...group, rows: new Map() });
    const rows = groups.get(group.key).rows, held = rows.get(row.key);
    rows.set(row.key, held ? { ...rowOf(row.key, [...held.tries, ...row.tries].sort((a, b) => atOf(a.at) - atOf(b.at)), names), older: row.older, inNow: held.inNow || row.inNow } : row);
  }
  const ordered = [...groups.values()].sort((a, b) => b.key - a.key);
  const from = Math.max(0, Number(params.get("from")) || 0);
  const want = params.get("run");
  const holding = want ? ordered.findIndex((group) => [...group.rows.values()].some((row) => row.tries.some((one) => one.ids.includes(want)))) : -1;
  const upto = Math.max(from + GROUPS, holding + 1);
  const main = require("./github-runs").mainOf(state.root, state.now - 24 * HOUR);
  return {
    now,
    groups: ordered.slice(from, upto).map((group) => {
      const rows = [...group.rows.values()];
      const listed = rows.filter((row) => !row.inNow);
      return { night: group.night, day: group.day, total: rows.length, passed: listed.filter((row) => row.result === "passed").length,
        inNow: rows.length - listed.length, redNow: rows.filter((row) => row.inNow && row.result === "failed").length, runningNow: rows.filter((row) => row.inNow && row.running).length, stories: rows.filter((row) => row.story).length,
        rows: listed.sort((a, b) => (b.result === "failed") - (a.result === "failed") || atOf(b.at) - atOf(a.at)) };
    }),
    older: ordered.length > upto,
    any: Boolean(state.checks.length || got.runs.length),
    often: oftenOf(state.checks),
    ...(main ? { main } : {}),
    ...(got.repo ? { github: { readAt: got.readAt, failed: got.failed, holes: got.holes } } : {}),
  };
}

module.exports = { checksData, resultsOf, groupOf, triesOfGithub };
