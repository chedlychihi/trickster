// The clone's story store (spec "Created / changed"): <state>/stories.json in the main checkout (git's common dir, so
// every worktree shares it), changed under its lock and written atomically; a list a newer trickster wrote is never
// written over. A new story leaves an `added` fact, every fact is appended to <state>/facts.jsonl first, then the
// list is reconciled from the facts (sync.js) with the story rules checked: a fact's move that breaks one is left
// unapplied and named on the story. Tests: test/story/phase3-stories.test.js, test/lib/state.test.js.
const path = require("node:path");
const fs = require("node:fs");
const { writeJson, withLock } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { stateDir } = require("../lib/main-checkout");
const { loadConfig, withDefaults } = require("../lib/config");
const { FORMAT, normalize } = require("./stories");
const { extensionKinds, stageOf } = require("./stages");
const { cloneIdOf, setCloneId, refOf, parseRef } = require("./clone");
const Facts = require("./facts");
const Waits = require("./waits");
const Archive = () => require("./archive"); // loaded only for an archived story: the bash hook's load has a ceiling
const { applyFacts, repairInbox, localIdOf, isWork } = require("./sync");
const { ruleFor } = require("./rules");
const { displayOf, historyOf, agentAtOf, readyAtOf } = require("./history");
const OneList = () => require("./one-list"); // loaded only to write or to read an old list: `check` has a ceiling on modules

// A story's stage is derived on every read (stageOf: the view, a local merged fact) and never written (stripped on save)
function asRead(dir, list, seen, now) {
  const view = require("./view").readView(dir);
  list = Waits.release(list, now(), view); // a hold whose ends are reached reads as free; the next write keeps it (#931)
  const mine = new Map();
  for (const fact of seen.facts) {
    const id = localIdOf(fact, seen.letter);
    if (id !== null) mine.set(id, [...(mine.get(id) || []), fact]);
  }
  const { part } = require("./mains");
  const parents = new Set(list.items.filter(part).map((item) => item.parent));
  const emptied = new Set(list.items.filter((item) => !item.inbox && !part(item)).map((item) => item.parent)); // parts it had and dropped
  const own = list.items.map(({ leaf: _, ...item }) => {
    const leaf = item.level === "main" && emptied.has(item.id) && !parents.has(item.id);
    const facts = mine.get(item.id) || [];
    const marks = marksOf(item, facts, view);
    const stage = displayOf(stageOf({ ...item, ...marks }, view, { merged: (item.level !== "main" || leaf) && facts.some((fact) => Facts.isWork(fact) && !require("./links").staleMerge(item, fact.data?.pr)) }), facts);
    const closed = item.resolution ? { closedBy: item.resolution.merged ? { by: "merge", pr: item.resolution.pr } : { by: item.resolution.by, ...(item.resolution.pr ? { pr: item.resolution.pr } : {}) } } : {};
    const agreed = !item.resolution && !item.link?.pr && facts.some((fact) => fact.kind === "spec-agreed") && !facts.some(isWork); // value 18: agreed until work begins
    // A draft is only an observation. Do not expose an empty shipped-PR field for it.
    const { pr: emptyPr, ...branchLink } = item.link || {};
    const draftLink = !emptyPr && require("./draft-prs").forStory(item, view) ? { link: branchLink } : {};
    const specOwn = facts.some((fact) => fact.kind === "spec-agreed");
    return { ...item, ...marks, ...(leaf ? { leaf } : {}), ...(specOwn ? { specOwn } : {}), ...draftLink, stage, ...(agreed ? { agreed: true } : {}), ...closed, history: historyOf(item, facts), agentAt: agentAtOf(item, facts), readyAt: readyAtOf(item) };
  });
  if (list.items.some((item) => item.archived)) Archive().bind(list, dir);
  const items = own.map((item) => (item.level === "main" && !item.leaf ? { ...item, stage: require("./spec-parts").stageWithParts(item, own) } : item)); // a parent with parts (#993)
  return Object.defineProperties({ ...list, items }, { view: { value: view, enumerable: false }, facts: { value: seen.facts, enumerable: false } }); // facts: what this answer read, for a caller that needs them too
}

/** #1192, read only: `specsPr` the linked PR merged with only specs (it counts for nothing); `back` why the story is Building again */
function marksOf(item, facts, view) {
  const pr = item.link?.pr;
  if (!pr || item.resolution) return {};
  const merges = facts.filter((fact) => fact.kind === "merged" && fact.data?.pr === pr);
  if (merges.length && !merges.some(Facts.isWork)) return { specsPr: pr };
  const reverted = item.reopenedPr === pr && facts.findLast((fact) => fact.kind === "reverted" && fact.data?.pr === pr);
  if (reverted) return { back: `reverted by PR #${reverted.data.by}` };
  const state = view.prs?.[pr]?.state;
  return !merges.length && state !== "OPEN" && state !== "MERGED" && (state === "CLOSED" || facts.some((fact) => fact.kind === "closed" && fact.data?.pr === pr)) ? { back: "PR closed" } : {};
}

function openStore(root, { now = Waits.clock(), config, importing = false } = {}) {
  const settings = config || loadConfig(root) || withDefaults({});
  const dir = stateDir(root, { config: settings });
  if (!dir) throw new Error(`not in a git checkout: ${root}`);
  const importer = settings.extensions.find((extension) => extension.kind === "importer");
  if (importer && !importing && !["import.json", "facts.jsonl"].some((name) => fs.existsSync(path.join(dir, name)))) throw new Error(`This clone has not imported: run trickster import --from ${importer.name}`);
  const file = path.join(dir, "stories.json");
  const factsFile = Facts.factsFileOf(dir);
  const clone = () => cloneIdOf(dir);
  const kinds = extensionKinds(settings);
  const factKinds = Facts.extensionFacts(settings);
  const hasCard = (id) => fs.existsSync(path.join(dir, "cards", `${Number(id)}.json`)); // a saved job card (cards.js)
  // The next id is past every id this clone's facts name too: a list deleted or set aside never hands out #1 again;
  // and past an import's maxId (stories the adapter left in the source)
  // The facts and the clone letter, read once for one answer; share it only until the next append, then look again
  const look = () => ({ facts: Facts.readFacts(factsFile).facts, letter: clone() });
  const floored = (list, seen = look()) => {
    const ids = seen.facts.map((fact) => localIdOf(fact, seen.letter)).filter((id) => id !== null);
    // The import's id floor is authoritative too: never reuse an id after an unreadable import record.
    const maxId = readState(path.join(dir, "import.json"), null)?.maxId;
    if (Number.isSafeInteger(maxId)) ids.push(maxId);
    return { ...list, next: Math.max(list.next, ...ids.map((id) => id + 1)) };
  };
  const observed = (list, seen = look()) => asRead(dir, list, seen, now);
  const bare = (list) => ({ ...list, items: list.items.map(({ stage, history, agentAt, readyAt, closedBy, legacyStage, agreed, leaf, specOwn, specsPr, back, ...item }) => item) });
  // a damaged list names the command that gets it back (#1189)
  const raw = () => {
    try { return readState(file, null); } catch (error) {
      if (error.cause instanceof SyntaxError) {
        const copy = require("./copies").newestCopy(dir, FORMAT);
        error.message = `${file} could not be read: ${error.cause.message}; run trickster ${copy ? `story restore ${copy}` : "doctor --restore"}`;
      }
      throw error;
    }
  };
  // a list of format 3 is read in the new form, worked out from it and plan.json (#1191)
  const current = (stored) => { const list = normalize(stored, { kinds }); return list.version < FORMAT ? OneList().convert(list, OneList().oldPlan(dir, list)) : list; };
  const read = () => { const seen = look(); return observed(floored(current(raw()), seen), seen); };

  /** apply(list) → { list, … } or a refusal, run and saved under the lock; the result comes back (a lock timeout: a refusal) */
  function change(apply, { lockMs, only, placement, why, agent } = {}) {
    try {
      return withLock(file, () => {
        const stored = raw();
        if (stored?.version > FORMAT) return { status: 409, error: `${file} was written by a newer trickster (format ${stored.version}): update trickster first` };
        const old = stored ? stored.version < FORMAT : fs.existsSync(path.join(dir, "plan.json"));
        if (old && readState(path.join(dir, "format.json"), null)?.format < require("../lib/config").FORMAT) return { status: 409, error: `${file} is in an older format: run /trickster:update` };
        if (old && OneList().oldPlan(dir, stored).unreadable) return { status: 409, error: "plan.json does not parse: fix or delete it" };
        const seen = look();
        const loaded = floored(current(stored), seen);
        // the one-time Inbox repair (sync.js), saved only with a write that saves the list
        const before = observed(loaded.inboxRepaired ? loaded : repairInbox(loaded, seen.facts, { now: now(), clone: seen.letter, view: require("./view").readView(dir) }), seen);
        let result = apply(before);
        if (!result?.list) return result;
        if (!result.restoring) result = require("./upkeep").promoteParents(before, result, { now: now() });
        const known = new Set(before.items.map((item) => item.id));
        const kept = new Set(result.list.items.map((item) => item.id));
        const created = result.restoring ? [] : result.list.items.filter((one) => !known.has(one.id));
        const added = created.map((item) => Facts.stamp({ story: refOf(item.id, clone()), kind: "added", by: item.by, ts: item.addedAt,
          data: Object.fromEntries(["title", "details", "kind", "stage", "level", "milestone", "doneWhen", "parent"].filter((key) => item[key] !== undefined).map((key) => [key, item[key]])) }));
        const events = (result.facts || []).map((fact) => Facts.stamp({ ...fact, story: refOf(Number(fact.story), clone()), ts: fact.ts || new Date(now()).toISOString() }));
        for (const fact of events) {
          const problem = Facts.problemOf(fact, factKinds);
          if (problem) return { status: 400, error: problem };
        }
        if (events.length) {
          const now2 = look(); // read again: apply() may have appended
          const applied = applyFacts(result.list, [...now2.facts, ...added, ...events], { now: now(), clone: now2.letter });
          applied.list = observed(applied.list, now2);
          const named = new Set([...added, ...events].map((fact) => parseRef(fact.story)?.id));
          const items = [];
          for (const item of applied.list.items) {
            const previous = before.items.find((one) => one.id === item.id);
            const typed = result.list.items.find((one) => one.id === item.id); // a move the command made itself is typed, not automatic
            const rule = ruleFor(item, previous, applied.list);
            if (rule && named.has(item.id)) return { status: 409, error: rule.startsWith(`#${item.id} has `) ? rule : `#${item.id}: ${rule}` };
            // another story's replayed refused move stays as the reconcile left it, never blocks this command
            items.push(rule ? typed || previous : item);
          }
          result.list = { ...applied.list, items: items.filter(Boolean) };
          result.item = applied.list.items.find((item) => item.id === result.item?.id);
        }
        if (!result.restoring) {
          const ids = only ? [] : [...new Set([...result.list.items.filter((item) => !known.has(item.id)).map((item) => item.id), ...(result.placement?.ids || [])])];
          if (ids.length) {
            result = require("./filing").file(result, ids, { config: settings, ...placement, ...result.placement });
            if (result.error) return result;
          }
          const settled = OneList().settle(before, result.list, { agent, why: why ?? result.why, now: now(), lineMoved: result.lineMoved });
          if (settled.error) return settled;
          result = { ...result, list: settled.list, ...(result.item ? { item: settled.list.items.find((one) => one.id === result.item.id) || result.item } : {}) };
        }
        result.list = { ...result.list, next: Math.max(result.list.next, before.next) };
        // a copy of the list this write replaces (copies.js); an unchanged write takes none; a copy that fails never fails the write
        // A merge repair owns only its story, including when unrelated inbox/hold repairs are pending.
        if (only) result.list = { ...loaded, items: loaded.items.map((item) => only.includes(item.id) ? result.list.items.find((one) => one.id === item.id) || item : item) };
        // whoever reopened it: a row that is not done holds its texts (docs/specs/keep-light.md, value 7)
        result.list = bare({ ...result.list, items: result.list.items.map((item) => (item.archived && stageOf(item) !== "done" ? Archive().whole(item, dir) : item)) });
        const Copies = require("./copies");
        let copy = null;
        let outside = false;
        try { outside = Copies.differs(dir); copy = Copies.takeCopy(dir, file, `${JSON.stringify(result.list, null, 2)}\n`, { now: now(), factsFile }); } catch (error) { process.stderr.write(`trickster: no copy of the story list taken: ${error.message}\n`); }
        // Facts first: a crash after a line loses no story; the list commits each story together with its place.
        for (const fact of [...added, ...events]) Facts.appendFact(factsFile, fact, Date.parse(fact.ts) || now());
        // A deleted or merged story leaves its fact, so a restore never brings it back.
        for (const item of result.restoring ? [] : before.items.filter((one) => !kept.has(one.id))) {
          const into = result.removed?.id === item.id && result.item ? { into: refOf(result.item.id, clone()) } : null;
          Facts.appendFact(factsFile, Facts.stamp({ story: refOf(item.id, clone()), kind: into ? "merged-into" : "removed", by: "claude", data: into || {} }), now());
        }
        writeJson(file, result.list, { flush: true });
        Copies.baseline(dir, undefined, outside && copy ? { outside: true, copy } : {});
        return result;
      }, lockMs ? { timeoutMs: lockMs } : {});
    } catch (error) {
      if (/ is locked[: ]/.test(error.message)) return { status: 423, error: error.message };
      throw error;
    }
  }

  /** The list reconciled from the facts; a move a story rule refuses is left unapplied, its rule on the story's needs */
  function reconcile({ only } = {}) {
    const { facts, warnings } = Facts.readFacts(factsFile);
    const letter = clone();
    const scope = only ? [...only] : undefined;
    const done = change((list) => {
      const applied = applyFacts(list, only ? facts.filter((fact) => only.includes(localIdOf(fact, letter))) : facts, { now: now(), clone: letter, view: list.view });
      if (!applied.touched.length) return { status: 200, list, changes: [], unchanged: true };
      // A merge repair also owns the wishes it reopens, committed in the same list write.
      if (scope) scope.push(...list.items.filter((item) => only.includes(item.id)).flatMap((item) => item.steps.filter(require("./steps").isFolded).map((step) => step.from)).filter((id) => applied.touched.includes(id)));
      return { status: 200, list: applied.list, changes: applied.changes.filter((change) => !only || only.includes(change.story)), refusals: [] };
    }, { only: scope });
    return { ...done, warnings };
  }

  /**
   * One fact recorded (the line first), then the list reconciled. story: "7" or "<clone>-7"; another clone's story is
   * refused unless foreign (the watcher's record of a merged PR). → { status } or a refusal (nothing written)
   */
  function record(fact, { foreign = false, reconcile: then = true } = {}) {
    const problem = Facts.problemOf(fact, factKinds);
    if (problem) return { status: 400, error: problem };
    if (fact.kind !== "hook-failed") raw(); // a fact must not append before discovering an unreadable list; the hook failure report itself must still land
    let story = null;
    let held = null;
    let starts = false;
    if (!Facts.STORYLESS.includes(fact.kind)) {
      const ref = parseRef(fact.story);
      if (!ref) return { status: 400, error: `A fact names its story: "${fact.story ?? ""}" is not a story id` };
      const own = !ref.clone || ref.clone === clone();
      if (!own && !foreign) return { status: 400, error: `${fact.story} is clone ${ref.clone}'s story: record its facts in that clone` };
      if (own && !read().items.some((item) => item.id === ref.id)) return { status: 404, error: `No story #${ref.id}` };
      const author = Facts.authorProblem(fact, dir, ref.id);
      if (author) return { status: 400, error: author };
      story = own ? refOf(ref.id, clone()) : `${ref.clone}-${ref.id}`;
      if (own && fact.kind === "merged") {
        const frozen = change((list) => {
          const item = list.items.find((one) => one.id === ref.id);
          const rule = require("./branch-setting").ruleOf(api, item);
          return { list: { ...list, items: list.items.map((one) => one.id === ref.id ? { ...one, storyBranchRule: rule } : one) } };
        }, { only: [ref.id] });
        if (frozen.error) return frozen;
      }
      // a start the in-flight caps hold: a `capped` fact names the cap and the story stays where it is (Flow 3)
      starts = own && (fact.kind === "codex-started" || (fact.kind === "agent-started" && Object.hasOwn(require("./sync").AGENT_STAGE, fact.data?.role)));
    }
    if (starts) {
      // the check and the append under the list's lock, on the list as the facts already written leave it (a start another process appended and has not reconciled yet counts)
      const done = change((list) => {
        const fresh = applyFacts(list, Facts.readFacts(factsFile).facts, { now: now(), clone: clone() }).list;
        held = require("./mains").heldBy(fresh, fresh.items.find((item) => item.id === parseRef(story).id), settings, root);
        const line = held ? { story, kind: "capped", by: fact.by, data: { ...held, role: fact.data?.role || "codex" } } : { ...fact, story };
        Facts.appendFact(factsFile, Facts.stamp(line), now());
        return { status: 200, list };
      });
      if (done.error) return { status: done.status, error: done.error };
    } else {
      if (fact.kind === "merged") {
        const item = read().items.find((one) => refOf(one.id, clone()) === story);
        fact = Facts.withFiles(root, fact, { kind: item?.kind, own: Facts.readFacts(factsFile).facts.filter((one) => one.story === story) });
      }
      Facts.appendFact(factsFile, Facts.stamp({ ...fact, story }), now());
    }
    // a merge whose card or spec asks for a real run waits for its first use (owner 29-11)
    if (Facts.isWork(fact) && story && story === refOf(parseRef(story).id, clone())) require("./first-use").afterMerge({ dir, root, factsFile, record }, parseRef(story).id, story);
    // a typed --force is a problem for the retro (#395); story undo's forced fact is not
    if (fact.via === "forced" && fact.data?.why !== "undo") require("./retro-log").forced(api, fact);
    if (!then) return { status: 200 };
    const done = reconcile();
    return done.error ? { status: 200, warning: `Fact recorded, stories not reconciled: ${done.error}` } : { status: 200, refusals: done.refusals || [], ...(held ? { capped: held } : {}) };
  }

  const api = { whole: (item) => Archive().whole(item, dir), root, dir, file, factsFile, config: settings, kinds, hasCard, raw, clone, setClone: (letter) => setCloneId(dir, letter), read, change, record, reconcile, now };
  return api;
}

module.exports = { openStore, asRead };
