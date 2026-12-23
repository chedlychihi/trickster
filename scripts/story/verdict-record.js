// Both command paths record here: the judge owns gates, rounds and settlement; lows retain its retry semantics.
const { classesOf, designFix } = require("./fact-lines");
const Facts = require("./facts");
const lowNotes = require("./verdict-lows");

function record(ctx, { id, role, agentId = null, mine = null, said, lows = [], risks = [], fix = "", findings = [], codex = null },
  { out = console.log, err = console.error } = {}) {
  const { store } = ctx;
  const fail = (message) => { err(`verdict: ${message}`); return 1; };
  const checked = lowNotes.validate(lows), risked = lowNotes.validate(risks);
  if (checked.error || risked.error) return fail(checked.error || risked.error);
  const finds = [...checked.lows, ...risked.lows];
  // #1151: a low in the story's own files refuses the whole verdict; a Codex review is never refused for one
  const own = finds.length ? lowNotes.ownFiles(store, id, { lows: checked.lows, risks: risked.lows, sha: said.sha }) : {};
  if (own.error && !codex) return fail(`refused, no verdict recorded: ${own.error}`);
  const classes = classesOf(said.classes);
  said = { ...said, classes: classes.length ? classes : undefined };
  const refs = [String(id), require("./clone").refOf(id, store.clone())];
  const replay = !codex && finds.length && Facts.readFacts(store.factsFile).facts.some((fact) => fact.kind === "verdict" && refs.includes(String(fact.story))
    && fact.data?.role === (said.lens ? `${role}/${said.lens}` : role) && (fact.data.agentId || null) === agentId && fact.data.verdict === said.verdict
    && String(fact.data.sha).toLowerCase() === said.sha.toLowerCase() && JSON.stringify(fact.data.classes || []) === JSON.stringify(classes));
  const lib = require("../hooks/agents-status-lib");
  const before = said.verdict === "CHANGES" ? lib.changesBefore(ctx, id, role) : 0;
  let failed = null;
  const noted = { lows: checked.lows, risks: risked.lows, sha: said.sha, by: codex ? "codex" : "claude", note: own.note };
  require("../hooks/review-reads").anchorAt(Date.now());
  const done = require("../hooks/agent-gates").judge(ctx, { fact: () => {}, note: (text) => {
    if (!text) return;
    out(text);
    store.change((list) => require("./stories").withItem(list, String(id), (item) => require("./management").logReport(item, String(text).replace(/\s+/g, " ").trim().slice(0, 300), { by: "hook", now: ctx.now }), { now: ctx.now }));
  }, failed: (error) => { failed = error; } },
  { id, role, agentId, report: "", mine, input: {}, parsed: { facts: [], verdict: said }, bad: [], command: true,
    fixed: designFix(`Design fix: ${fix}`) || replay, findings,
    // A recorded Codex role is never run again (codex/review.js): its lows are written first, so no find is lost
    codex: codex && { ...codex, lows: () => lowNotes.put(store, id, noted) } });
  if (done?.refused) return fail(`refused, no verdict recorded: ${done.refused}`);
  if (failed) return fail(`not recorded: ${failed}`);
  if (!done?.duplicate && said.verdict === "CHANGES") lib.rounds(ctx, id, role, said.sha, before);
  lib.flush(ctx);
  out(`verdict ${done?.duplicate ? "already" : "recorded"}: ${role}${said.lens ? `/${said.lens}` : ""} ${said.verdict} on #${id} at ${said.sha.slice(0, 9)}`);
  if (finds.length) {
    try {
      const added = lowNotes.add(store, id, noted);
      if (added.error) throw new Error(added.error);
      if (own.note) out(own.note);
      for (const low of added.open) out(`low ${id}.${low.n}${low.risk ? " (risk: tell the user)" : ""}: ${low.file}: ${low.text}\n  the main conversation answers it: ${lowNotes.answerWith(id, low)}`);
    } catch (error) { err(`warning: verdict kept; its lows were not recorded (${error.message}): run the same command again:\n${finds.join("\n")}`); }
  }
  return 0;
}

module.exports = { record };
