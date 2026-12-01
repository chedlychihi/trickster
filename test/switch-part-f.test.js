"use strict";
// #380 (docs/specs/switch-part-f.md): isolation-reviewer, qa-runner, module-reviewer, screens-checker, ux-research, routes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
const flat = (file) => read(file).replace(/\s+/g, " ");
const front = (file) => Object.fromEntries((/^---\n([\s\S]*?)\n---/.exec(read(file))?.[1] || "").split("\n").map((l) => /^(\w+):\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
const NEW_AGENTS = ["isolation-reviewer", "qa-runner", "module-reviewer", "screens-checker"];

test("the new agents exist with a Use-when description, tools, a model, an effort below high; 40 lines at most", () => {
  for (const name of NEW_AGENTS) {
    const file = `agents/${name}.md`;
    const head = front(file);
    assert.equal(head.name, name);
    assert.match(head.description, /^Use when\b/, name);
    assert.ok(head.tools, `${name}: tools`);
    assert.match(head.model, /^(haiku|sonnet|opus)$/, name);
    assert.match(head.effort, /^(low|medium)$/, name);
    assert.ok(read(file).split("\n").length <= 40, `${name}: lines`);
  }
});

test("isolation-reviewer: read-only like the card-reviewer, six shared-state groups, two passes, must-fix outside the checkout", () => {
  const head = front("agents/isolation-reviewer.md");
  assert.equal(head.tools, front("agents/card-reviewer.md").tools);
  const text = flat("agents/isolation-reviewer.md");
  for (const g of [/worktrees/i, /temp folders/i, /ports/i, /global git config/i, /user's home/i, /other clones/i]) assert.match(text, g, String(g));
  assert.match(text, /spec pass/i);
  assert.match(text, /isolation-list\.md/);
  assert.match(text, /outside (its|the) checkout[^.]*must-fix|must-fix[^.]*outside (its|the) checkout/i);
  assert.match(text, /parallel agents/i);
  assert.match(text, /rule `agent-reports`/);
  assert.match(text, /Processes left: none/);
  assert.match(text, /verdict: APPROVED\|CHANGES\|BLOCKED sha=<full 40-character head sha>/);
  assert.match(text, /file:line/);
});

test("qa-runner: haiku low, failing lines only (30), a log file, counts, changes no file, approves nothing", () => {
  const head = front("agents/qa-runner.md");
  assert.equal(head.model, "haiku");
  assert.equal(head.effort, "low");
  const text = flat("agents/qa-runner.md");
  assert.match(text, /failing lines only/i);
  assert.match(text, /30 (lines )?at most/i);
  assert.match(text, /-qa\.log/);
  assert.match(text, /pass\/fail\/skipped/);
  assert.match(text, /changes no file/i);
  assert.match(text, /never approves/i);
  assert.match(text, /Processes left: none/);
});

test("builder names a long check for the main conversation's qa-runner and does not wait for it", () => {
  const builder = flat("agents/builder.md");
  assert.match(builder, /main conversation[^.]*`?trickster:qa-runner`?|`?trickster:qa-runner`?[^.]*main conversation/i);
  assert.match(builder, /qa-runner[^.]*(does not|do not|never) wait|(does not|do not|never) wait[^.]*qa-runner/i);
  const notice = flat("skills/orchestrate/notice.md");
  assert.match(notice, /qa-runner[^.]*(does not|never) wait/i);
});

test("pr-shipper's ship check is the only full suite run; it never asks for a qa-runner", () => {
  const shipper = flat("agents/pr-shipper.md");
  assert.doesNotMatch(shipper, /run the tests the conflicted files touch/i);
  assert.doesNotMatch(shipper, /qa-runner/);
  assert.match(shipper, /ship check in step 3 runs them/i);
  const notice = flat("skills/orchestrate/notice.md");
  assert.doesNotMatch(notice, /never run the suite themselves/i);
  assert.match(notice, /full suite runs only in[^.]*ship check/i);
});

test("module-reviewer and skill module-review: map, prove, rank in order; owner decides; no schedule; ideas not steps", () => {
  assert.equal(front("skills/module-review/SKILL.md").name, "module-review");
  assert.match(front("skills/module-review/SKILL.md").description, /^Use (when|before|whenever)\b/);
  const skill = flat("skills/module-review/SKILL.md");
  const at = (w) => skill.search(new RegExp(`\\b${w}\\b`, "i"));
  assert.ok(at("map") >= 0 && at("map") < at("prove") && at("prove") < at("rank"), "order");
  assert.match(skill, /top 5/i);
  assert.match(skill, /story idea/);
  assert.match(skill, /no claim without proof/i);
  assert.match(flat("agents/module-reviewer.md"), /skill `module-review`/);
  const notice = flat("skills/orchestrate/notice.md");
  assert.match(notice, /module-reviewer[^.]*owner decides|owner decides[^.]*module-reviewer/i);
  assert.match(notice, /no schedule|never scheduled/i);
});

test("screens-checker: before at spec time, after at the end, trickster shot, never judges", () => {
  const text = flat("agents/screens-checker.md");
  assert.match(text, /before-/);
  assert.match(text, /after-/);
  assert.match(text, /trickster shot/);
  assert.match(text, /never judges/i);
  assert.match(text, /spec time/i);
});

test("ux-reviewer names the screen kind and hands a missing kind back to the main conversation as BLOCKED", () => {
  const ux = flat("agents/ux-reviewer.md");
  assert.match(ux, /screen kind/i);
  assert.match(ux, /rule:ux-references/);
  assert.match(ux, /BLOCKED: kind <[^>]+> has no ux-references section/);
  assert.match(ux, /main conversation[^.]*skill `ux-research`/i);
  assert.doesNotMatch(ux, /then the review goes on/i);
});

test("skill ux-research runs in the main conversation: the owner picks 2-3 products, one researcher per pick, patterns never from memory", () => {
  assert.equal(front("skills/ux-research/SKILL.md").name, "ux-research");
  assert.match(front("skills/ux-research/SKILL.md").description, /^Use (when|before|whenever)\b/);
  const skill = flat("skills/ux-research/SKILL.md");
  assert.match(skill, /main conversation/i);
  assert.match(skill, /2-3 comparable products/);
  assert.match(skill, /owner picks/i);
  assert.match(skill, /never invent/i);
  assert.match(skill, /override/i);
  assert.match(skill, /`trickster:researcher`[^.]*per pick/);
  assert.match(skill, /docs\/references\/<name>\.md/);
  assert.match(skill, /never from memory/i);
  assert.match(skill, /start(s)? the `trickster:ux-reviewer` again/i);
});

test("notice.md routes: isolation-reviewer on the risky route, screens-checker on a screen change", () => {
  const notice = flat("skills/orchestrate/notice.md");
  assert.match(notice, /risky[^.]*`?trickster:isolation-reviewer`?/i);
  assert.match(notice, /`?trickster:screens-checker`?[^.]*spec time|spec time[^.]*`?trickster:screens-checker`?/i);
  assert.match(notice, /screens-checker[^.]*(after|end)/i);
});

test("the new files name no project, no personal path", () => {
  const bad = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["\\bw", "ow\\b"], ["war", "craft"]].map((p) => p.join("")).join("|") + "|[A-Za-z]:[\\\\/]+Users|/home/\\w", "i");
  for (const f of [...NEW_AGENTS.map((n) => `agents/${n}.md`), "skills/module-review/SKILL.md", "skills/ux-research/SKILL.md"]) {
    if (fs.existsSync(path.join(ROOT, f))) assert.doesNotMatch(read(f), bad, f);
    else assert.fail(`${f} missing`);
  }
});
