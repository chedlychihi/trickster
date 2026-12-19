// Both command paths record here: the judge owns gates, rounds and settlement; lows retain its retry semantics.
const { classesOf, designFix } = require("./fact-lines");
const Facts = require("./facts");
const lowNotes = require("./verdict-lows");

function record(ctx, { id, role, agentId = null, mine = null, said, lows = [], fix = "", findings = [], codex = null },
  { out = console.log, err = console.error } = {}) {
  const { store } = ctx;
  const fail = (message) => { err(`verdict: ${message}`); return 1; };
  const checked = lowNotes.validate(lows);
  if (checked.error) return fail(checked.error);
  const classes = classesOf(said.classes);
  said = { ...said, classes: classes.length ? classes : undefined };
  const refs = [String(id), require("./clone").refOf(id, store.clone())];
  const replay = !codex && checked.lows.length && Facts.readFacts(store.factsFile).facts.some((fact) => fact.kind === "verdict" && refs.includes(String(fact.story))
    && fact.data?.role === (said.lens ? `${role}/${said.lens}` : role) && (fact.data.agentId || null) === agentId && fact.data.verdict === said.verdict
    && String(fact.data.sha).toLowerCase() === said.sha.toLowerCase() && JSON.stringify(fact.data.classes || []) === JSON.stringify(classes));
  const lib = require("../hooks/agents-status-lib");
  const before = said.verdict === "CHANGES" ? lib.changesBefore(ctx, id, role) : 0;
  let failed = null;
  require("../hooks/review-reads").anchorAt(Date.now());
  const done = require("../hooks/agent-gates").judge(ctx, { fact: () => {}, note: (text) => {
    if (!text) return;
    out(text);
    store.change((list) => require("./stories").withItem(list, String(id), (item) => require("./management").logReport(item, String(text).replace(/\s+/g, " ").trim().slice(0, 300), { by: "hook", now: ctx.now }), { now: ctx.now }));
  }, failed: (error) => { failed = error; } },
  { id, role, agentId, report: "", mine, input: {}, parsed: { facts: [], verdict: said }, bad: [], command: true,
    fixed: designFix(`Design fix: ${fix}`) || replay, findings, codex });
  if (done?.refused) return fail(`refused, no verdict recorded: ${done.refused}`);
  if (failed) return fail(`not recorded: ${failed}`);
  if (!done?.duplicate && said.verdict === "CHANGES") lib.rounds(ctx, id, role, said.sha, before);
  lib.flush(ctx);
  out(`verdict ${done?.duplicate ? "already" : "recorded"}: ${role}${said.lens ? `/${said.lens}` : ""} ${said.verdict} on #${id} at ${said.sha.slice(0, 9)}`);
  if (checked.lows.length) {
    try {
      const filed = lowNotes.fileLows(store, id, checked.lows, { by: codex ? "codex" : "claude" });
      if (filed.error) throw new Error(filed.error);
    } catch (error) { err(`warning: verdict kept; --low filing failed (${error.message}):\n${checked.lows.join("\n")}`); }
  }
  return 0;
}

module.exports = { record };
