// What the built-gate hook tests share (test/unit/builder-end-check-hook*.test.js): reports, the stop, the hand-back.
const assert = require("node:assert/strict");

const wording = (p) => `built: no green "trickster check --no-post --story 1" at ${p.sha9()}`;

const REPORTS = {
  fact: (p) => `DONE: built é\nNot run: none\nProcesses left: none\nfact: built branch=feature/x commit=${p.head()}`,
  done: () => "DONE: built é\nNot run: none\nProcesses left: none",
};
/** one builder start and stop with `form`'s report → the stop's run */
const build = (p, form) => { assert.equal(p.start("builder").status, 0); return p.stop("builder", REPORTS[form](p)); };
const said = (p) => p.findings().filter((one) => one.text.includes(wording(p))).length;
/** the builder's hand-back (PreToolUse of SubagentHandback) after its start */
const handBack = (p, message, id = "builder-hb") => p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: id, tool_input: { message } });
const LINE = (p) => `Run trickster check --no-post --story 1 at ${p.sha9()}, then report again; if it stays red, report DONE_WITH_CONCERNS or BLOCKED without the fact line`;

module.exports = { REPORTS, build, said, handBack, LINE, wording };
