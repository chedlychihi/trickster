// #704 (part A): the history per test file in `<trustDir>/test-history.json`
// ({ files: { <file>: { runs, lane?, unseen? } }, reported: { "<kind> <file>": iso } }), and the slow and flaky findings
// of the files a check ran. Nothing here turns a check red: an error prints one line. Tests: test/lib/test-health*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { cpuCap } = require("../lib/cpu");
const { scrub } = require("../checks/secrets");
const { rerunKey } = require("./rerun-record");
const junit = require("./junit");

const KEEP = 20, SLOW_RUNS = 3, AGAIN_MS = 30 * 86400000;
const SYSTEM = `${process.platform} node ${process.versions.node.split(".")[0]}`;

/** Node's runner: a file is failed when listed, passed only when the failure report is whole and it ran */
function nodeEntries(root, { fileTimes = {}, failed = [] }) {
  const bad = new Set(failed.map((one) => one.file));
  return [...new Set([...bad, ...(failed.whole ? Object.keys(fileTimes) : [])])].filter((file) => junit.repoFile(root, file))
    .map((file) => ({ file, ok: !bad.has(file), ms: fileTimes[file] === undefined ? undefined : Math.round(fileTimes[file]) }));
}

function load(file) {
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${file} is a link: not read or written`);
  const data = readJson(file, null);
  // null prototype: a classname may be "__proto__"
  const map = (value) => Object.assign(Object.create(null), value && typeof value === "object" ? value : {});
  const files = map(data?.files);
  for (const [key, entry] of Object.entries(files)) if (!Array.isArray(entry?.runs)) delete files[key];
  return { version: 1, files, reported: map(data?.reported), diagnosed: map(data?.diagnosed) };
}

/** What one attempt adds: its runs, then a gone file and a classname unseen for 20 runs of its lane dropped */
function add(root, data, lane, entries, record, capped) {
  const seen = new Set();
  for (const { file, ok, ms, named } of entries) {
    const entry = data.files[file] || { runs: [] };
    entry.runs = [...entry.runs, { ok, ...record, ...(capped || ms === undefined ? {} : { ms }) }].slice(-KEEP);
    if (named) Object.assign(entry, { lane: lane.name, unseen: 0 });
    else { delete entry.lane; delete entry.unseen; }
    data.files[file] = entry;
    seen.add(file);
  }
  for (const [key, entry] of Object.entries(data.files)) {
    if (!entry.lane) { if (!fs.existsSync(path.join(root, key))) delete data.files[key]; }
    else if (entry.lane === lane.name && !seen.has(key) && (entry.unseen += 1) >= KEEP) delete data.files[key];
  }
}

const seconds = (run) => (typeof run.ms === "number" ? ` ${Math.round(run.ms / 100) / 10} s` : "");

/** The findings of one file's runs: [{ kind, text }] */
function findingsOf(file, runs, slowSeconds) {
  const found = [], last = runs[runs.length - 1];
  const same = runs.filter((run) => run.fingerprint === last.fingerprint && run.system === last.system);
  if (last.ok && same.some((run) => !run.ok))
    found.push({ kind: "flaky", text: `flaky: ${file}: red then green with the same content on ${last.system} (${same.map((run) => `${run.ok ? "green" : "red"}${seconds(run)}`).join(", ")})` });
  const recent = runs.slice(-SLOW_RUNS);
  if (recent.length === SLOW_RUNS && recent.every((run) => run.ms > slowSeconds * 1000))
    found.push({ kind: "slow", text: `slow: ${file}: over ${slowSeconds} s in ${SLOW_RUNS} runs in a row (${recent.map((run) => seconds(run).trim()).join(", ")})` });
  return found;
}

/** A finding's idea title: its kind and file (the file's end when it is long) */
const ideaTitle = (kind, file) => `${kind}: ${file.length > 100 ? `…${file.slice(-100)}` : file}`;

/** The findings as ideas, one per file and kind (an open one takes the new text) → { ids: in the findings' order } or { error } */
function fileIdeas(ctx, found) {
  const ids = [];
  const S = require("../story/stories");
  const store = require("../story/store").openStore(ctx.root, { config: ctx.config });
  const done = store.change((list) => {
    const now = store.now();
    let result = { status: 200, list };
    ids.length = 0;
    for (const { kind, text, file } of found) {
      if (result.error) return result;
      const title = ideaTitle(kind, file), details = text.slice(0, 2000);
      const open = result.list.items.find((one) => one.title === title && one.stage !== "done");
      result = open ? S.withItem(result.list, open.id, (item) => ({ item: { ...item, details } }), { now })
        : S.addStory(result.list, { title, details, stage: "inbox" }, { by: "claude", now, kinds: store.kinds, config: store.config });
      if (!result.error) ids.push(result.item.id);
    }
    return result;
  });
  return done.error ? { error: done.error } : { ids };
}

/** One check's history: watch(lane) → the runner calls it before each attempt, its return after; report() at the end */
function health(ctx) {
  const file = path.join(ctx.trust, "test-history.json");
  const touched = new Set(), said = new Set();
  const say = (line) => { if (!said.has(line)) { said.add(line); console.log(scrub(line).replace(/\s+/g, " ")); } };
  const locked = (fn) => { fs.mkdirSync(ctx.trust, { recursive: true }); return withLock(file, () => fn(load(file))); };
  const guarded = (what, fn) => { try { return fn(); } catch (error) { say(`${what}: ${error.message}`); return null; } };

  function watch(lane) {
    return () => {
      const bad = (error) => say(`${lane.name}: junit report ${lane.junit} not read: ${error.message}`);
      let usable = true;
      if (lane.junit) try { junit.remove(ctx.root, lane.junit); } catch (error) { usable = false; bad(error); }
      const key = guarded("test history", () => rerunKey(ctx.root, lane, ctx.config.env.pass));
      return (result) => guarded("test history", () => {
        // a timeout, stop or crash says nothing about a file
        if (!usable || !key || result.status === "stopped" || result.reason || result.error || typeof result.code !== "number") return;
        let entries;
        if (!lane.junit) entries = nodeEntries(ctx.root, result);
        else try { entries = junit.read(ctx.root, lane.junit); } catch (error) { bad(error); return; }
        if (!entries.length || rerunKey(ctx.root, lane, ctx.config.env.pass) !== key) return;
        const record = { fingerprint: key, system: SYSTEM, at: new Date().toISOString() };
        locked((data) => { add(ctx.root, data, lane, entries, record, cpuCap().capped); writeJson(file, data); });
        for (const one of entries) touched.add(one.file);
      });
    };
  }

  function report() {
    const { onFinding, slowFileSeconds } = ctx.config.tests;
    if (onFinding === "off" || !touched.size) return;
    guarded("test history", () => locked((data) => {
      const now = Date.now();
      for (const [id, at] of Object.entries(data.reported)) if (!(now - Date.parse(at) < AGAIN_MS)) delete data.reported[id];
      const found = [...touched].filter((name) => data.files[name])
        .flatMap((name) => findingsOf(name, data.files[name].runs, slowFileSeconds).map((one) => ({ ...one, id: `${one.kind} ${name}` })))
        .filter((one) => !data.reported[one.id]);
      if (!found.length) return;
      const noted = onFinding === "story" ? guarded("test health", () => fileIdeas(ctx, found.map((one) => ({ kind: one.kind, text: one.text, file: one.id.slice(one.kind.length + 1) })))) : {};
      if (!noted) return;
      if (noted.error) { say(`test health: ${noted.error}`); return; } // not reported: a later check tries again
      for (const [at, one] of found.entries()) {
        say(`Test health: ${one.text}${noted.ids ? ` (idea #${noted.ids[at]})` : ""}`);
        data.reported[one.id] = new Date(now).toISOString();
      }
      writeJson(file, data);
    }));
  }

  return { watch, report };
}

/** Extend the slow finding's own idea, also an ended one; older histories without one get the same finding text first. */
function explain(ctx, { file, id, at }, diagnosis) {
  const data = load(path.join(ctx.trust, "test-history.json"));
  if (data.reported[id] !== at) return; // a newer finding arrived during the measurement
  const summary = diagnosis.startsWith(`${file}: `) ? diagnosis.slice(file.length + 2) : diagnosis;
  const why = scrub(summary).replace(/\s+/g, " ").trim();
  const store = require("../story/store").openStore(ctx.root, { config: ctx.config });
  const S = require("../story/stories");
  let missing = true;
  const done = store.change((list) => {
    const idea = list.items.findLast((one) => one.title === ideaTitle("slow", file));
    if (!idea) return {};
    missing = false;
    return S.withItem(list, idea.id, (item) => ({ item: { ...item, details: `${item.details.split("; why: ")[0]}; why: ${why}`.slice(0, 2000) } }), { now: store.now() });
  });
  if (done.error) throw new Error(done.error);
  if (missing) {
    const finding = findingsOf(file, data.files[file].runs, ctx.config.tests.slowFileSeconds).find((one) => one.kind === "slow");
    const noted = fileIdeas(ctx, [{ kind: "slow", text: `${finding?.text || `slow: ${file}`}; why: ${why}`, file }]);
    if (noted.error) throw new Error(noted.error);
  }
}

module.exports = { health, load, explain };
