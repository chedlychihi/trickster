// Parts B and C of the next steps (#1256 values 5, 6, 9, 10): the snapshot keys openSteps cannot know alone, the call
// lines of `trickster next` and the session start, and the overdue lines. Reads the facts, the story list, the specs and
// cards and the saved GitHub answer; never GitHub. Tests: test/story/{open-steps,next-step-round,before-build,overdue}.test.js.
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { openSteps } = require("./open-steps");
const { shipMore, partText } = require("./steps-ship");
const { localIdOf } = require("./sync");
const { isAbove } = require("./one-list");
const { oneLine } = require("./text");
const Cards = require("./cards");
const Merge = require("./steps-merge");
const { sinceOf } = Merge;
const { resultAt, runningOn, start, shipperCall } = require("./steps-start");
const Review = require("./steps-review");

const DOING = ["builder", "test-writer", "ci-fixer", "pr-shipper"]; // one of these at work: the story gets no call
const quietOf = (store) => require("../lib/workflow-mode").profileOf(store.root, store.config).quietMinutes || 10;
const nowOf = (store) => Number(process.env.TRICKSTER_HOOK_NOW) || store.now();

const atWork = (store, id) => runningOn(store, id).some((one) => DOING.includes(one.role));

const headOf = (store, branch) => (branch ? spawnSync("git", ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 10000 }).stdout.trim() : "");

/** The spec snapshot of one story that is not built (value 10), or undefined */
function specOf(store, list, item, facts, sources) {
  const Ready = require("./spec-ready");
  const agreedFact = facts.findLast((one) => one.kind === "spec-agreed" && nowOf(store) - Date.parse(one.ts) <= store.config.state.retentionDays * 86400000);
  const found = [...(sources.get(item.id)?.sources || [])].filter((one) => !one.key.startsWith("card:") && one.ids.includes(item.id));
  const texts = found.map((one) => ({ key: one.key, ref: one.ref, text: String(spawnSync("git", ["show", `${one.ref}:${one.key}`], { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 10000 }).stdout || "").replace(/\r\n?/g, "\n") }));
  const own = texts.filter((one) => one.text && !/^(?:Belongs to|Replaced by) \S/m.test(one.text));
  if (!own.length) return texts.length ? { side: true } : agreedFact ? { critiqued: true, agreed: true, findings: 0, answered: 0 } : undefined;
  const read = own.map((one) => {
    const critique = Ready.critiqueOf(one.text);
    const fact = facts.findLast((each) => each.kind === "critiqued" && each.data?.spec === one.key && each.data.pass !== "builder");
    return { ...one, critiqued: Boolean(fact || critique?.at), findings: Number(fact ? fact.data.findings : critique?.count) || 0, answered: critique?.lines ?? 0, agreed: critique?.owner?.hash === Ready.valuesHash(one.text) };
  });
  const open = read.find((one) => !one.agreed) || read[0]; // one spec at a time: the first the owner has not agreed
  return {
    file: open.key, ref: open.ref, critiqued: open.critiqued, findings: open.findings, answered: open.answered, agreed: open.agreed,
    readAsBuilder: !Ready.readRefusal(store, item), unroutedRisky: !item.route && Ready.riskySpec(store, undefined, open.text), aboveLine: isAbove(list, item),
  };
}

/** openSteps' `more` for parts B and C */
function planMore(store, list, { sources = new Map(), seen = {}, unread = new Set(), named = false } = {}) {
  const Results = require("./watch-results");
  const saved = { ...Results.read(store.dir).stories, ...seen };
  const unattended = require("./next-start").unattendedOf(store);
  return (item, story, facts) => {
    const running = runningOn(store, item.id);
    const built = Boolean(story.built);
    const branch = facts.findLast((one) => one.kind === "built")?.data?.branch || item.link?.branch;
    const card = Cards.readCard(store.dir, item.id);
    const starts = facts.filter((one) => one.kind === "agent-started");
    const head = story.head || (starts.length ? headOf(store, branch) : ""); // git only where a start is compared with it (1000 stories)
    const counted = require("./steps-ship").sinceBuilt(item, facts);
    const agents = [...new Set(starts.map((one) => (one.data.lens ? `${one.data.role}/${one.data.lens}` : one.data.role)))].flatMap((key) => {
      const [role, lens = ""] = key.split("/");
      const busy = running.some((one) => one.role === role && (one.lens || "") === lens);
      const seen = /-reviewer\b/.test(role) && role !== "spec-reviewer" ? counted : facts; // the others' results are no verdicts
      return busy || resultAt(seen, key, head) ? [{ role: key, head }] : []; // a lens's result is its own verdict
    });
    const more = { head, branch, agents, running, unattended: story.unattended || unattended, roundCap: Boolean(require("./round-cap").openOf(item)) };
    Object.assign(more, card && { card: true }, facts.some((one) => one.kind === "tests-written" && (!branch || one.data?.branch === branch)) && { testsWritten: true });
    if (!built && !story.pr && !starts.some((one) => one.data.role === "builder")) more.spec = specOf(store, list, item, facts, sources);
    if (!built) return more;
    const { needed, called } = Review.reviewersFor(store, item, story, facts, head, named), review = Review.reviewOf(store, counted, head, needed, running);
    more.reviewers = called;
    // shortcut: every shipped pull request has its turn (reviewers start beside the run); a merge order, when one exists, decides here
    Object.assign(more, review && { review }, { mergeTurn: true });
    Object.assign(more, Merge.keysOf(store, item, head, story.pr));
    if (story.ci === "github" && story.pr && story.ship?.head === story.built.head) {
      const answer = saved[item.id];
      const at = answer?.head === head ? answer.at : sinceOf(facts);
      // no answer yet for this head: the run is open (reviewers start beside it); a read that failed guesses nothing
      more.run = unread.has(item.id) ? { state: "unread" } : answer?.head === head ? { state: answer.state, failing: answer.failing || [] } : { state: "open" };
      if (unread.has(item.id) || nowOf(store) - Date.parse(at) > quietOf(store) * 60000) more.notRead = true;
    }
    return more;
  };
}

/** → { list, steps: openSteps' rows with every key }; `budgetMs`: the spec reads' time limit */
function stepsOf(store, { budgetMs = null, unread, only } = {}) {
  const whole = store.read(), list = only ? { ...whole, facts: whole.facts, items: whole.items.filter((item) => item.id === only) } : whole; // `only`: one story's rows
  const specs = (only ? [] : list.items).filter((item) => item.stage !== "done" && !item.inbox && item.route?.path !== "tiny" && isAbove(list, item));
  const sources = specs.length ? require("./specs").specSources(store, specs.map((one) => ({ ...one, level: "story", stage: "todo" })), { punch: true, shared: true, budgetMs }) : new Map();
  const ship = shipMore(store), plan = planMore(store, list, { sources, unread, named: Boolean(only) });
  const stories = new Map();
  let steps = openSteps(store, { list, more: (item, story, facts) => {
    const own = ship(item, story, facts);
    const more = { ...own, ...plan(item, { ...story, ...own }, facts) };
    stories.set(item.id, { item, story: { ...story, ...more }, facts });
    return more;
  } });
  if (!only) Merge.addMerged(store, list, steps, stories);
  steps = steps.filter(Merge.recent(store, stories));
  // value 8: only the first n of startsOf get their builder's call; the others say why
  const ready = new Set(steps.filter((one) => one.row === "card-saved").map((one) => one.item.id));
  if (ready.size) {
    const { blocked } = require("./next-start").startsOf(list, { store, ready });
    for (const step of steps) if (step.row === "card-saved") step.waits = blocked.find((one) => one.item.id === step.item.id)?.reason;
  }
  return { list, steps, stories };
}

/** Why `role` cannot start on the story now (the hook's own reasons), or null */
function waitsFor(store, item, role) {
  const ctx = { root: store.root, store, now: nowOf(store), agentsFile: path.join(store.dir, "agents-active.json") };
  const Start = require("../hooks/start-list"), entry = require("../hooks/agents-status-lib").entryFor(role, item, new Date(ctx.now).toISOString());
  const reasons = Start.LISTED.includes(role) ? [...Start.storyReasons(ctx, role, item).reasons] : [];
  reasons.push(...[require("../hooks/agent-slots").placeFor(ctx, entry)].filter(Boolean));
  return reasons.length ? oneLine(reasons[0]).slice(0, 200) : null;
}

const minutesOf = (store, ts) => (ts ? Math.floor((nowOf(store) - Date.parse(ts)) / 60000) : null);

/** Is the call the session's: the one that started the story's last agent; after quietMinutes, or with no agent, everyone's */
function sees(store, session, facts) {
  const owner = facts.findLast((one) => one.kind === "agent-started" && one.data?.session)?.data.session;
  const age = minutesOf(store, sinceOf(facts));
  return !owner || owner === session || age === null || age >= quietOf(store);
}

const findings = (story) => `the review's findings at ${story.head.slice(0, 9)} (its report)`;
/** What one open row says, after `"Title" (#id): ` */
function textOf(store, { item, story, row, who, missing }, facts, session) {
  const id = item.id, card = () => [Cards.brief({ id, branch: story.branch, limit: require("./route").tinyLimit(item, store.config) }),
    ...require("../docs/pages").areaLines(store.root, Cards.filesOf(Cards.readCard(store.dir, id)?.text || ""))].join("\n");
  const failing = (story.run?.failing || []).join(", ");
  const red = `PR ${story.pr}, failing: ${failing}`;
  const spec = story.spec?.file || "the spec", builder = () => {
    if (who === "main") return `do the fix yourself (builders are 0): ${failing ? `${red}; ` : ""}${findings(story)}`;
    const stopped = facts.findLast((one) => one.kind === "agent-stopped" && one.data?.role === "builder")?.data.agentId;
    const by = facts.findLast((one) => one.kind === "agent-started" && one.data?.role === "builder")?.data.session;
    const brief = `Fix round on #${id}, one brief: ${failing ? `${red}; ` : ""}${findings(story)}`;
    const gaps = require("./gap-place").takeLines(store, item).map((line) => `. ${line}`).join(""); // #1190: taken before the round starts
    return (stopped && by && by === session ? `${failing ? "run red and changes" : "changes"}. Message the builder (agent ${stopped}): "${brief}"` : `${failing ? "run red and changes" : "changes"}. ${start("builder", `${card()} ${brief}`)}`) + gaps;
  };
  const review = () => Review.startLines(missing, card(), start, item, store, story.head);
  switch (row) {
    case "spec-committed": return `spec committed, no critique. ${start("spec-reviewer", `Story #${id}: read ${spec} on ${story.branch}`)}`;
    case "spec-critiqued": return `main conversation: answer the findings in ${spec}'s Critique`;
    case "spec-unread": return `not read as its builder. ${start("spec-reviewer", `Story #${id}: read ${spec} on ${story.branch}. Pass: builder`)}`;
    case "spec-answered": return who === "owner" ? `waits for your yes to ${spec}`
      : require("./spec-ready").firstRound(store, item, { night: true }) ? "needs your answer: questions wait for you" : `no owner here: trickster story spec-ready ${id} --unattended`;
    case "spec-ready": return who === "test-writer" ? `spec agreed. ${start("test-writer", card())}` : `spec agreed: save its job card (trickster story card save ${id} <file>)`;
    case "tests-written": return `tests written: save its job card (trickster story card save ${id} <file>)`;
    case "card-saved": {
      if (who === "main") return `card saved: build it (trickster story card show ${id})`;
      const saved = Cards.readCard(store.dir, id);
      const codex = story.testsWritten && saved.for !== "builder" && require("../codex/settings").settings(store.config).enabled
        && !require("../codex/kinds").kindOf(saved.text, store.config, store.root).never;
      return codex ? `card saved: trickster codex run ${id}` : `card saved. ${start("builder", card())}`;
    }
    case "built": return who === "trickster" ? `built: trickster ships it` : who === "main" ? `built: ship it (trickster ship --story ${id})` : `built. ${review()}`;
    case "built-open": return `built with concerns: read the builder's report, then ship it (trickster ship --story ${id})`;
    case "part-build": case "part-tick": return partText(story.part, id, story.head);
    case "ship-stopped": { const why = story.ship.reason ? `: ${oneLine(story.ship.reason)}` : ""; return who === "main" ? `ship stopped${why}. Ship it yourself (trickster ship --story ${id})` : `ship stopped. ${shipperCall(id, story.branch, why)}`; }
    case "shipped": return `shipped, PR #${story.pr}. ${review()}`;
    case "round-due": {
      const called = Review.callRound(store, require("./steps-ship").sinceBuilt(item, facts), story.head);
      return called ? `no fix round: a card-reviewer called for a security look. ${Review.startLines(called, card(), start, item, store, story.head)}` : builder();
    }
    case "run-red": return `run red, PR #${story.pr}. ${who === "main" ? `Fix it yourself: ${red}` : start("ci-fixer", `${card()} ${red}`)}`;
    case "round-cap": return `round cap reached: your answer (trickster next ${id})`;
    case "run-missing": return `no run for this head on PR #${story.pr}: check GitHub Actions`;
    default: return Merge.textOf(row, who, story, id, card, start);
  }
}

/** Session start: no `can-start` (git per story in flight) and no line past `deadline`; what is left out goes into `left` */
const skips = (options, id, role) => {
  const out = (options?.deadline && Date.now() > options.deadline) || (options?.left && require("../hooks/start-list").LISTED.includes(role));
  if (out) options.left?.add(id);
  return Boolean(out);
};

/** The call lines `session` sees: `"Title" (#id): …`; a red base first. `options.heads`: filled with line → its story's short head */
function callLines(store, session, options) {
  const { steps, stories } = options?.all || stepsOf(store, options); // `all`: one stepsOf for both
  const base = Merge.baseLines(store, session), lines = [...base.first]; // a required red first
  for (const [id, { item, story, facts }] of stories) {
    if (!sees(store, session, facts)) continue;
    const name = `"${oneLine(item.title)}" (#${id}): `;
    if (story.notRead && !options?.watch) lines.push(`${name}runs not read (PR #${story.pr}; the watch and trickster doctor read GitHub)`);
    if (story.running.some((one) => DOING.includes(one.role))) continue;
    for (const step of steps.filter((one) => one.item.id === id)) {
      const { row, who } = step;
      // trickster runs it itself; a reviewer that works, or a run not yet ended, holds the call
      if (who === "trickster" && ["built", "approved"].includes(row) && !skips(options, id)) { // no ship will start now: the call says why
        const why = require("../ship/auto-ship").whyNot(store.root, store, id);
        if (why && !(story.running.length && why.includes("still working"))) lines.push(`${name}main conversation: ${why.replace("auto-ship: ", "")}`); // that agent's end asks again
      }
      if (options?.watch && step.missing && story.running.some((one) => one.role === who && !one.lens)) continue; // #1375: that reviewer is at work, not only a lens of it; `next` still shows the wait
      if ((who === "trickster" && !step.waits) || (!step.missing && story.running.some((one) => one.role === who))) continue;
      // #1385: the watch asks for no job card the story does not need
      if (options?.watch && who === "main" && ((row === "spec-ready" && item.route?.path === "tiny") || (row === "tests-written" && !Cards.needsTests(item, store.config)))) continue;
      let missing = step.missing;
      if (options?.watch && missing) { // #1382: no call for a reviewer that judged this work, none after the merge
        const said = require("./watch-results").saidOf(store, item, facts, story.head, story.pr);
        missing = missing.filter((key) => !said.merged && !said.judged.includes(key));
        if (!missing.length) continue;
      }
      let text = textOf(store, { ...step, missing }, facts, session);
      const next = ["spec-ready", "tests-written"].includes(row) && who === "main" ? "builder" : ["main", "owner", "trickster"].includes(who) || /codex run/.test(text) ? null : who;
      if (next && !step.waits && skips(options, id, next)) continue;
      const why = step.waits ? oneLine(step.waits) : next && !text.includes("Message the builder") ? waitsFor(store, item, next) : null;
      if (why) {
        const label = row.replace("-", " ");
        text = step.waits && row === "approved" ? `${text} (waits for: ${why})` : step.waits || who === next ? `${label}, ${next || "builder"} waits for: ${why}` : `${text}; the ${next} then waits for: ${why}`;
      }
      lines.push(name + (who === "main" && !text.includes("main conversation") ? "main conversation: " : "") + text);
      options?.heads?.set(lines.at(-1), story.head?.slice(0, 9));
    }
  }
  return [...lines, ...base.last];
}

const LATE = { // row: [what happened, what did not]
  "spec-committed": ["spec committed", "not read by a critic"], "spec-critiqued": ["critiqued", "findings not answered"], "spec-unread": ["critiqued", "not read as its builder"],
  "spec-ready": ["spec agreed", "not started"], "tests-written": ["tests written", "no job card"], "card-saved": ["card saved", "no builder"],
  built: ["built", "not shipped"], "built-open": ["built", "not shipped"], "ship-stopped": ["ship stopped", "no pr-shipper"], shipped: ["shipped", "not reviewed"],
  "round-due": ["changes", "no fix started"], "run-red": ["run red", "no fix started"], "run-missing": ["shipped", "no run"], approved: ["approved", "not merged"], "merge-refused": ["merge refused", "not merged"],
};

/** Value 9: the steps that could start and have not after quietMinutes, at most 5, then `+N more` */
function overdueLines(store, options) {
  const { steps, stories } = options?.all || stepsOf(store, options); // `all`: one stepsOf for both
  const lines = [];
  for (const [id, { item, story, facts }] of stories) {
    if (options?.unread?.has(id)) { lines.push(`${oneLine(item.title)}: runs not read (GitHub not reached)`); continue; }
    const step = steps.find((one) => one.item.id === id);
    const age = minutesOf(store, sinceOf(facts));
    if (!step || !LATE[step.row] || step.who === "owner" || step.waits || age === null || age < quietOf(store) || story.running.length) continue;
    const { row, who } = step;
    if (row === "approved" && Merge.running(store, id, story.head)) continue;
    if (skips(options, id, who)) continue;
    const agent = !["trickster", "main"].includes(who);
    if (agent && waitsFor(store, item, who)) continue;
    const said = row === "built" && who === "trickster" ? require("../ship/auto-ship").whyNot(store.root, store, id) : null;
    const reason = said ? said.replace(/^auto-ship: (?:\S+ skipped: )?/, "")
      : who === "trickster" ? (row === "approved" ? "no merge started yet" : "no ship started yet") : row === "run-missing" ? `no run for this head on PR #${story.pr}`
        : agent ? `no ${who} started` : "waits for the main conversation";
    lines.push(`${oneLine(item.title)}: ${LATE[row][0]} ${age} min ago, ${LATE[row][1]}: ${oneLine(reason).slice(0, 200)}`);
  }
  return lines.length > 5 ? [...lines.slice(0, 5), `+${lines.length - 5} more`] : lines;
}

/** `trickster doctor`'s part (it and the watch alone read GitHub): reads the open runs, then the overdue lines */
function doctorLines(store) {
  const Results = require("./watch-results"), unread = new Set();
  for (const one of Results.openOf(store, null)) if ((one.kind === "run" || one.kind === "ran") && Results.readRun(store, one, quietOf(store)) === null) unread.add(one.id);
  Merge.readBase(store);
  return overdueLines(store, { unread });
}

module.exports = { atWork, callLines, overdueLines, doctorLines, stepsOf };
