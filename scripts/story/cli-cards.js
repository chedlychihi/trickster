// `trickster story …`, the orchestrator's part (cli.js keeps the list, cli-more.js the memory):
//   card save <id> <card.md> [--for builder|codex|either] [--route tiny|normal|risky] | card show <id> | card brief <id> [--cloud] [--outside --why "<reason>"]
//   card check <card.md> | card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]
//   card rules builder|codex|either [--scratchpad <dir>]
//   batch set <name> <id>… [--goal "<goal>"] | batch add <id> --why "<reason>" | batch line | batch show | batch clear
//   orchestrate [--fix] [--batch-done]        the left-out stories (orchestrate.js)
// Small-route builders write tests first; risky and already started full chains keep the test-writer's fact gate.
// Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const Cards = require("./cards");
const { withLock } = require("../lib/artifacts");
const { find, withItem } = require("./stories");
const Route = require("./route");
const { branchName } = require("./clone");
const { batchLine } = require("./orchestrate");
const Branch = require("./branch-setting");
const { hasSpecStage, extensionKinds } = require("./stages");
const { logEntry } = require("./management");

const COMMANDS = ["card", "batch", "orchestrate"];
const readFile = (file) => (file && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null);

function card(rest, { store, out, err, local, cwd, env, caller }) {
  const [sub, target] = rest;
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const fail = (line) => { err(line); return 1; };
  const storyOf = () => {
    const ref = local(target);
    if (ref.error) return ref;
    return find(store.read(), ref.id);
  };
  switch (sub) {
    case "check": case "save": {
      const text = readFile(sub === "check" ? target : rest[2]);
      if (text === null) return fail(`Usage: trickster story card ${sub === "check" ? "check <card.md>" : "save <id> <card.md>"}`);
      const result = Cards.check(text, store.config);
      const missing = result.ok ? null : `Card is missing: ${result.missing.join(", ")}${result.refusal ? `\n${result.refusal}` : ""}`;
      if (sub === "check") { out(missing || "Card complete"); return missing ? 1 : 0; }
      const found = storyOf();
      if (found.error) return fail(found.error);
      const id = found.item.id;
      if (env?.TRICKSTER_AGENT) return fail(`Card refused: #${id}: only the main conversation saves a card or picks its route (--route)`);
      if (rest.includes("--path") && option("--path") !== "light") return fail("--path is gone: --route tiny|normal|risky");
      if (rest.includes("--path")) err("note: --path light is read as --route tiny (the light path became the tiny route)");
      const flag = rest.includes("--path") ? "tiny" : option("--route");
      if (rest.includes("--route") && !Route.ROUTES.includes(flag)) return fail(`--route is one of ${Route.ROUTES.join(", ")}`);
      const chosen = Route.chooseRoute(found.item, text, { config: store.config, root: store.root, flag, savedAt: Cards.readCard(store.dir, id)?.at });
      if (chosen.error) return fail(`Card refused: ${chosen.error}`);
      const { route } = chosen;
      let who = option("--for") || "either";
      if (route.path === "tiny" && who === "codex") return fail(`Card refused: #${id} is on the tiny route: its builder writes the test; save it --for builder, or --route normal for Codex`);
      if (route.path === "tiny" && who === "either") { who = "builder"; err(`note: #${id} is on the tiny route: saved --for builder (its builder writes the test)`); }
      // the design probe speaks first for a feature with no spec (its line says where it looked), then the spec-ready gate, then the tests-first gate (#857)
      const probe = require("./design-probe").cardRefusal(store, found.item, { route: route.path, warn: (line) => err(`warning: ${line}`) });
      if (probe) return fail([probe, require("./spec-ready").specReady(store, found.item, { route: route.path })].filter(Boolean).join("\n")); // both lines: the probe's and, when the spec is not ready, the gate's
      const gate = Cards.gateRefusal(store, found.item, { route: route.path, for: who });
      if (gate) return fail(`Card refused: ${gate}`);
      const never = who === "codex" && require("../codex/kinds").refusal(id, text, store.config, store.root);
      if (never) return fail(`Card refused: ${never}`);
      if (missing) return fail(missing);
      if (!Cards.FORS.includes(who)) return fail(`--for is one of ${Cards.FORS.join(", ")}`);
      return withLock(path.join(store.dir, "story-start"), () => {
        if (startRefused(store, id, Cards.pathsIn(Cards.sectionsOf(text).Files), { env, err })) return 1;
        const items = Route.buildItems(text), big = items > Route.NIGHT_ITEMS; // #438 Fix 9c: the mark rides on the route, which each save replaces
        const { tooBig: _, ...plain } = route;
        const stored = store.change((list) => withItem(list, id, (item) => ({ item: { ...item, route: big ? { ...plain, tooBig: true } : plain, storyBranchRule: Branch.ruleOf(store, item, text) } }), { now: store.now() }));
        if (stored.error) return fail(stored.error);
        Cards.saveCard(store.dir, id, text, { for: who, now: store.now() });
        out(`Card saved on #${id} (for ${who})`);
        out(`#${id} route ${route.path}: ${route.why}`);
        if (big) {
          out(`#${id} is too big for a night: ${items} Build items, at most ${Route.NIGHT_ITEMS} fit; split it (the parent keeps the shared spec):`);
          for (let part = 1; part <= Math.ceil(items / Route.NIGHT_ITEMS); part += 1) out(`trickster story add ${JSON.stringify(`${found.item.title} (part ${part})`)} --parent ${id}`);
        }
        // a missing `Probe:` line is a note, never a refusal (rule design-probe)
        if (!/^Probe:/m.test(text) && hasSpecStage(found.item.kind, extensionKinds(store.config))) err(`note: #${id}'s card has no Probe: line (rule design-probe)`);
        return 0;
      });
    }
    case "show": {
      const found = storyOf();
      if (found.error) return fail(found.error);
      const saved = Cards.readCard(store.dir, found.item.id);
      if (!saved) return fail(`No job card on story #${found.item.id}`);
      out(saved.text.trimEnd());
      return 0;
    }
    case "brief": {
      const outside = rest.includes("--outside"), why = option("--why")?.trim();
      if (outside && (env?.TRICKSTER_AGENT || caller?.())) return fail("card brief --outside: only the main conversation chooses an outside start");
      if (outside && (!why || why.startsWith("--"))) return fail('card brief --outside needs --why "<reason>"');
      const found = storyOf();
      if (found.error) return fail(found.error);
      const gate = Cards.gateRefusal(store, found.item);
      if (gate) return fail(gate);
      const saved = Cards.readCard(store.dir, found.item.id);
      if (!saved) return fail(`No job card on story #${found.item.id}: trickster story card save ${found.item.id} <card.md>`);
      const comparison = Cards.targetComparison(saved.text, cwd, store.config);
      if (comparison.reason) return fail(comparison.reason);
      const branch = found.item.link?.branch || Cards.testsWrittenOf(store, found.item.id)?.data?.branch || branchName(found.item, store.clone(), store.config.branches.prefixes, store.kinds);
      let base, refused = false;
      try {
        base = withLock(path.join(store.dir, "story-start"), () => {
          if (startRefused(store, found.item.id, Cards.pathsIn(Cards.sectionsOf(saved.text).Files), { env, err })) { refused = true; return null; }
          return require("../ship/story-branch").open(store, found.item.id, { env });
        });
      } catch (error) { return fail(`Story branch: ${error.message}`); }
      if (refused) return 1;
      if (outside) {
        const now = store.now();
        const noted = store.change((list) => withItem(list, found.item.id, (item) => {
          const result = logEntry(item, "note", `outside the batch: ${why}`, { now });
          return result.error ? result : { item: { ...result.item, outsideBatch: { at: new Date(now).toISOString(), why } } };
        }, { now }));
        if (noted.error) return fail(noted.error);
      }
      out(Cards.brief({ id: found.item.id, branch, compare: comparison.compare }));
      if (found.item.route?.path !== "tiny") out(`Chain: ${Cards.chainOf(store, found.item)}`);
      if (base) out(`Part base: origin/${base}`);
      if (!rest.includes("--cloud")) return 0;
      // a cloud build: the Windows rules, and its session recorded for the watcher
      out(`\n${Cards.cloudRules({ root: cwd, config: store.config })}`);
      require("./cloud").recordCloud(store, found.item, branch);
      return 0;
    }
    case "review": {
      const text = readFile(target);
      const stat = readFile(rest[2]);
      if (text === null || stat === null) return fail("Usage: trickster story card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]");
      const result = Cards.review(text, stat);
      out(Cards.formatReview(result));
      const base = option("--base");
      const branch = option("--branch");
      if (!base || !branch) return result.ok ? 0 : 1;
      let log;
      try { log = execFileSync("git", ["log", "--reverse", "--no-merges", "--name-only", "--format=%x01%s", `${base}..${branch}`], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); } catch (error) {
        out(`Order: git can't read ${base}..${branch} (${String(error.stderr || error.message).trim().split("\n")[0]})`);
        return 1;
      }
      const order = Cards.testsFirst(Cards.commitsOf(log));
      out(order.ok ? 'Order: a "Tests first:" commit comes before the code.' : `Order: ${order.problem}`);
      out("Tests: run the affected test files once; the full suite runs in the ship check.");
      return result.ok && order.ok ? 0 : 1;
    }
    case "rules": {
      if (!Cards.FORS.includes(target)) return fail("Usage: trickster story card rules builder|codex|either [--scratchpad <dir>]");
      out(Cards.rules(target, { root: cwd, config: store.config, scratchpad: option("--scratchpad") }));
      return 0;
    }
    default: return fail("Usage: trickster story card save|show|brief|check|review|rules …");
  }
}

/** The start check (docs/specs/parallel-builds.md): prints its warnings and refusals on stderr; true when it refuses */
function startRefused(store, id, files, { env, err }) {
  const check = require("./overlap").startCheck(store, id, files, { env });
  [...check.warn, ...check.refuse].forEach((line) => err(line));
  return check.refuse.length > 0;
}

/** A story the batch waits for: not Done and not waiting on the owner (a needs line, a PR open or in your look) */
const stillWorking = (item) => item && item.stage !== "done" && !item.needs && !["merge", "look"].includes(item.stage);

/** `story batch done` (`clear` is its alias): refused while a batch story is still being worked; the ideas filed during it get their 14 days now */
function batchDone(store, { out, err, verb }) {
  const list = store.read();
  if (!list.batch) { err("No batch open"); return 1; }
  const open = list.batch.ids.map((id) => list.items.find((item) => item.id === id)).filter(stillWorking);
  if (open.length) { err(`Batch done waits: ${open.map((item) => `#${item.id}`).join(", ")} neither Done nor waiting on you (trickster story ${verb} again after it)`); return 1; }
  const days = store.config.findings?.inboxDays ?? 14, at = new Date(store.now()).toISOString();
  const waiting = (item) => item.filedInBatch && item.stage === "inbox";
  const shown = list.items.filter(waiting).length;
  const done = store.change((current) => {
    const { batch: _, ...rest } = current;
    const items = current.items.map(({ filedInBatch, ...item }) => (waiting({ ...item, filedInBatch }) ? { ...item, ...(item.probe ? {} : { expiresAt: new Date(store.now() + days * 86400000).toISOString() }), touchedAt: at } : item));
    return { list: { ...rest, lastBatch: { at: list.batch.at }, items } }; // the start of the batch it closes: the notes older than it are due (#917)
  });
  if (done.error) { err(done.error); return 1; }
  out(`Batch ${list.batch.name} done: ${shown} idea${shown === 1 ? "" : "s"} filed during it start${shown === 1 ? "s" : ""} the ${days} days now`);
  try { // the batch is saved: reading the tracks never fails the command
    const tracks = require("./tracks"), plan = tracks.readPlan(store.dir);
    if (plan.unreadable) out("plan.json does not parse: done tracks not read");
    else { const current = store.read(), facts = tracks.localFacts(store); tracks.doneLines(plan, current, facts).forEach((line) => out(line)); }
  } catch { out("done tracks not read"); }
  require("./cleanup").atBatchDone(store.root, out); // the sweep: value 4 of docs/specs/own-cleanup.md; never fails Batch done
  try { const triage = require("./triage-pass").batchLine(store); if (triage) out(triage); } catch (error) { out(`triage not read: ${error.message}`); } // the batch is saved: a line never fails it
  try { Promise.resolve(require("../lanes/why").startBatch(store.root)).catch(() => undefined); } catch { return 0; /* diagnostics never fail Batch done */ }
  return 0;
}

function batch(rest, { store, out, err, local, env, caller }) {
  const fail = (line) => { err(line); return 1; };
  const [sub, name] = rest;
  if (sub === "line") { const line = batchLine(store.read()); if (line) out(line); return 0; }
  if (sub === "show") { const saved = store.read().batch; out(saved ? `Batch ${saved.name}${saved.goal ? `: ${saved.goal}` : ""} (${saved.ids.map((id) => `#${id}`).join(", ")})` : "No batch"); return 0; }
  if (sub === "done" || sub === "clear") return batchDone(store, { out, err, verb: sub });
  if (sub === "add") {
    if (env?.TRICKSTER_AGENT || caller?.()) return fail("batch add: only the main conversation adds work to the open batch");
    const why = rest[rest.indexOf("--why") + 1]?.trim();
    if (!rest.includes("--why") || !why || why.startsWith("--")) return fail('batch add needs --why "<reason>"');
    const ref = local(name);
    if (ref.error) return fail(ref.error);
    const id = Number(ref.id), now = store.now();
    const done = store.change((list) => {
      if (!list.batch) return { error: "No batch open" };
      if (!list.items.some((item) => item.id === id && item.stage !== "done")) return { error: `No open story #${id}` };
      const noted = withItem(list, id, (item) => logEntry(item, "note", `added to the batch: ${why}`, { now }), { now });
      return noted.error ? noted : { ...noted, list: { ...noted.list, batch: { ...list.batch, ids: [...new Set([...list.batch.ids, id])] } } };
    });
    if (done.error) return fail(done.error);
    out(`Added #${id} to the open batch`);
    return 0;
  }
  if (sub !== "set" || !name) return fail('Usage: trickster story batch set <name> <id>… [--goal "<goal>"] | line | show | clear');
  const goalAt = rest.indexOf("--goal");
  const refs = rest.slice(2, goalAt < 0 ? undefined : goalAt);
  if (!refs.length) return fail("A batch names its stories: trickster story batch set <name> <id>…");
  const ids = [];
  for (const ref of refs) {
    const parsed = local(ref);
    if (parsed.error) return fail(parsed.error);
    ids.push(Number(parsed.id));
  }
  const done = store.change((list) => {
    const absent = ids.filter((id) => !list.items.some((item) => item.id === id && item.stage !== "done"));
    if (absent.length) return { status: 404, error: `No open story ${absent.map((id) => `#${id}`).join(", ")}` };
    return { list: { ...list, batch: { name, goal: goalAt < 0 ? null : rest[goalAt + 1] || null, ids, at: new Date(store.now()).toISOString() } } };
  });
  if (done.error) return fail(done.error);
  out(`Batch ${name}: ${ids.map((id) => `#${id}`).join(", ")}`);
  try { // the batch is saved: filing never fails it (#981)
    const filed = require("./plan-computed").fileBatch(store, ids);
    if (filed.said) out(filed.said);
    if (filed.error) out(`Batch stories not filed in a track: ${filed.error}`);
    if (filed.unfiled.length) {
      out(`${filed.unfiled.map((id) => `#${id}`).join(", ")} in no track (no room for track General): listed last`);
      store.change((list) => ({ list: { ...list, batch: { ...list.batch, unfiled: filed.unfiled } } }));
    }
  } catch (error) { out(`Batch stories not filed in a track: ${error.message}`); }
  return 0;
}

function run(command, rest, context) {
  if (command === "card") return card(rest, context);
  if (command === "batch") return batch(rest, context);
  return require("./orchestrate").main(rest, context);
}

module.exports = { COMMANDS, run };
