// `trickster story …`, the orchestrator's part (cli.js keeps the list, cli-more.js the memory):
//   card save <id> <card.md> [--for builder|codex|either] [--route tiny|normal|risky] [--check] | card show <id> | card brief <id> [--cloud]
//   card check <card.md> [--for builder|codex|either] | card review <card.md> <diff-stat.txt> [--base <ref> --branch <b>]
//   card rules builder|codex|either [--scratchpad <dir>]
//   orchestrate [--fix] [--limits]  the usage limits, then the left-out stories (orchestrate.js)
//   orchestrate --ready             each story above the line, ready or not (ready-list.js)
// Small-route builders write tests first; risky and already started full chains keep the test-writer's fact gate.
// Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const Cards = require("./cards");
const { withLock } = require("../lib/artifacts");
const { find, withItem } = require("./stories");
const Route = require("./route");
const { branchName } = require("./clone");
const Branch = require("./branch-setting");
const { hasSpecStage, extensionKinds } = require("./stages");
const { logEntry } = require("./management");
const CardList = require("./card-list");

const COMMANDS = ["card", "orchestrate"];
const readFile = (file) => (file && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null);
const saveAgain = (card, why) => `${card} can't be read (${why}): save it again in the new shape (trickster story card save <id> <card.md>)`;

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
      if (sub === "check") {
        const forWho = option("--for") || "either";
        if (!Cards.FORS.includes(forWho)) return fail(`--for is one of ${Cards.FORS.join(", ")}`);
        const missing = CardList.missing(text, store.config, forWho);
        out(missing || "Card complete");
        return missing ? 1 : 0;
      }
      const found = storyOf();
      if (found.error) return fail(found.error);
      const id = found.item.id;
      if (env?.TRICKSTER_AGENT) return fail(`Card refused: #${id}: only the main conversation saves a card or picks its route (--route)`);
      if (rest.includes("--path") && option("--path") !== "light") return fail("--path is gone: --route tiny|normal|risky");
      if (rest.includes("--path")) err("note: --path light is read as --route tiny (the light path became the tiny route)");
      const flag = rest.includes("--path") ? "tiny" : option("--route");
      if (rest.includes("--route") && !Route.ROUTES.includes(flag)) return fail(`--route is one of ${Route.ROUTES.join(", ")}`);
      const who = option("--for") || "either";
      if (!Cards.FORS.includes(who)) return fail(`--for is one of ${Cards.FORS.join(", ")}`);
      const checked = CardList.collect(store, found.item, text, { who, flag, env, err, readOnly: rest.includes("--check") });
      const save = () => {
        const unchecked = require("./points").pointsRefusal(store, found.item); // #689
        const reasons = [...checked.reasons, ...CardList.clashes(store, id, text, { env, err }), ...(unchecked ? [`Blocked: ${unchecked}`] : [])];
        if (reasons.length) return fail(CardList.listText("job card", id, reasons));
        if (rest.includes("--check")) { out("the card can be saved"); return 0; }
        const { route, who: forWho } = checked;
        const items = Route.buildItems(text), big = items > Route.NIGHT_ITEMS && !require("./spec-parts").partSteps(found.item).length; // #438 Fix 9c: the mark rides on the route, which each save replaces
        const { tooBig: _, ...plain } = route;
        const stored = store.change((list) => withItem(list, id, (item) => { const { freed, ...own } = item; return { item: { ...own, route: big ? { ...plain, tooBig: true } : plain, storyBranchRule: Branch.ruleOf(store, item, text) } }; }, { now: store.now() }));
        if (stored.error) return fail(stored.error);
        Cards.saveCard(store.dir, id, text, { for: forWho, now: store.now() });
        if (forWho !== who) err(`note: #${id} is on the tiny route: saved --for builder (its builder writes the test)`);
        out(`Card saved on #${id} (for ${forWho})`);
        out(`#${id} route ${route.path}: ${route.why}`);
        for (const line of require("./gap-place").takeLines(store, found.item)) out(line); // #1190: the builder starts next
        const old = require("./links").leftBehind(found.item, require("./view").readView(store.dir), require("./facts").readFacts(store.factsFile).facts);
        if (old) out(`#${id} was reopened after PR #${old.pr} merged and is still on its branch ${old.branch}: trickster story set ${id} --branch <new branch>`);
        if (big) {
          out(`#${id} is too big for a night: ${items} code files, at most ${Route.NIGHT_ITEMS} fit; split it into parts: one "## Parts" row per part in its spec, then trickster story spec-ready ${id} --agreed`);
        }
        // a missing `Probe` row is a note, never a refusal (rule design-probe)
        if (!Cards.parseCard(text).know?.Probe && hasSpecStage(found.item.kind, extensionKinds(store.config))) err(`note: #${id}'s card has no Probe row (rule design-probe)`);
        return 0;
      };
      if (rest.includes("--check")) return save();
      const code = withLock(path.join(store.dir, "story-start"), save);
      // #1252: restore only after a save; outside the lock, as it fetches from the remote
      if (code === 0) require("./drawings").restoreStory(store, found.item, require("./ready-check").worktreeOf(store.root, found.item.link?.branch) || store.root, { err });
      return code;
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
      const found = storyOf();
      if (found.error) return fail(found.error);
      const checked = CardList.collect(store, found.item, undefined, { brief: true, cwd, env, err });
      let base, branch, refused = false;
      try {
        base = withLock(path.join(store.dir, "story-start"), () => {
          const reasons = [...checked.reasons, ...CardList.clashes(store, found.item.id, checked.text, { env, err })];
          if (reasons.length) { fail(CardList.listText("job card", found.item.id, reasons)); refused = true; return null; }
          found.item = require("./shared-branch").moveOwn(store, found.item); // #1142: the shared docs branch builds on its own
          branch = found.item.link?.branch || Cards.testsWrittenOf(store, found.item.id)?.data?.branch || branchName(found.item, store.clone(), store.config.branches.prefixes, store.kinds);
          const started = require("./overlap").started(store, found.item.id);
          if (started?.error) throw new Error(started.error);
          return require("../ship/story-branch").open(store, found.item.id, { env });
        });
      } catch (error) { return fail(`Story branch: ${error.message}`); }
      if (refused) return 1;
      out(Cards.brief({ id: found.item.id, branch, compare: checked.comparison.compare, limit: Route.tinyLimit(found.item, store.config) }));
      for (const line of require("../docs/pages").areaLines(cwd, Cards.filesOf(checked.text))) out(line);
      for (const line of require("./gap-place").takenLines(store, found.item)) out(line);
      const profile = require("../lib/workflow-mode").profileOf(store.root, store.config);
      for (const line of require("../lib/config-work").startLines(profile.agents, "builder")) out(line);
      if (found.item.route?.path !== "tiny") out(`Chain: ${Cards.chainOf(store, found.item)}`);
      if (base) out(`Part base: origin/${base}`);
      const building = require("./steps-ship").openPartStep(found.item);
      if (building) out(`Builds Part ${require("./spec-parts").partLetter(building)}: the report's built line ends with part=${require("./spec-parts").partLetter(building)}`);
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
      const old = Cards.unreadable(text);
      if (old) return fail(saveAgain("The card", old));
      const result = Cards.review(text, stat, store.config);
      out(Cards.formatReview(result));
      const base = option("--base");
      const branch = option("--branch");
      const files = base && branch ? require("../ship/context").git(cwd, "diff", "--no-renames", "--name-only", "-z", `${base}...${branch}`, "--").split("\0").filter(Boolean) : Cards.changedFiles(stat);
      for (const line of require("../docs/pages").areaLines(cwd, files)) out(line);
      if (!base || !branch) return result.ok ? 0 : 1;
      let log;
      try { log = execFileSync("git", ["log", "--reverse", "--no-merges", "--name-only", "-z", "--format=%x01%B%x02", `${base}..${branch}`], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); } catch (error) {
        out(`Order: git can't read ${base}..${branch} (${String(error.stderr || error.message).trim().split("\n")[0]})`);
        return 1;
      }
      for (const line of require("../checks/deleted-tests").reviewLines(cwd, { base, branch, config: store.config, store })) out(line); // #1274
      const order = Cards.testsFirst(Cards.commitsOf(log), store.config);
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

function run(command, rest, context) {
  if (command === "card") return card(rest, context);
  return require("./orchestrate").main(rest, context);
}

module.exports = { COMMANDS, run };
