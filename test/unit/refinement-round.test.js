// #817 refinement round (docs/specs/refinement-round.md), Test plan 1-4 and 6: what the changed texts must say.
// The line caps of builder.md and notice.md (ruling 3) stay with test/docs/phase4b-docs.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
// line wraps never matter to a match
const flat = (text) => text.replace(/\s+/g, " ");
const block = (text, pattern) => flat(pattern.exec(text)?.[0] || "");
const specStep = () => block(read("skills", "feature-build", "SKILL.md"), /^3\. \*\*Spec review\*\*[\s\S]*?(?=^4\. )/m);
const notice = () => read("skills", "orchestrate", "notice.md");
const noticeBuilt = () => block(notice(), /^3\. Built[\s\S]*?(?=^4\. )/m);
const builder = () => flat(read("agents", "builder.md"));
const all = (text, patterns) => { for (const pattern of patterns) assert.match(text, pattern); };

test("feature-build step 3: the critic always runs first on the committed draft, then the refinement readers are offered, and the tiny route skips them", { timeout: 10000 }, () => {
  all(specStep(), [/trickster:spec-reviewer/, /critic[^.]*always runs/i, /never part of the offer/i, /ux-reviewer/, /screen/i, /`Pass: builder`/, /`refinement`/, /one multi-select/, /tiny route[^.]*skips/i]);
});

test("feature-build step 3: work is big when the route is risky or the Build items line is over 3, and big work gets the offer first", { timeout: 10000 }, () => {
  all(specStep(), [/big when the route is risky/i, /Build items[^.]*over 3/i, /offer comes first/i, /Recommended/]);
});

test("spec-reviewer with `Pass: builder` reports what it would guess, build differently or split, in its own hand-off", { timeout: 10000 }, () => {
  all(flat(read("agents", "spec-reviewer.md")), [/`Pass: builder`/, /would guess/i, /build differently/i, /split/i, /<job>-spec-reviewer-builder\.md/]);
});

test("ux-reviewer reads a draft for what would stop the user keeping the screen", { timeout: 10000 }, () => {
  all(flat(read("agents", "ux-reviewer.md")), [/stop the user (from )?keeping the screen/i, /multi-select/]);
});

test("ux-reviewer's draft read runs an APPROVED verdict command on the spec commit's full sha", { timeout: 10000 }, () => {
  all(flat(read("agents", "ux-reviewer.md")), [/trickster verdict APPROVED --as ux-reviewer --sha <full/, /spec commit/i]);
});

test("nothing is committed on the branch until the ux-reviewer's draft read stops", { timeout: 10000 }, () => {
  const screen = block(notice(), /^- A screen change, any route:[\s\S]*?(?=^- )/m);
  assert.match(`${specStep()} ${screen}`, /(nothing (is )?committed|commits? nothing|no commit)[^.]*until[^.]*stop/i);
});

test("2 spec-reviewers run by default and notice.md's slot line names the knob", { timeout: 10000 }, () => {
  assert.equal(require("../../scripts/hooks/agent-slots").SEVERAL["spec-reviewer"], 2);
  assert.match(block(notice(), /^## Slots[\s\S]*?(?=^## On every)/m), /`agents\.<kind>`/);
});

test("builder stops after its first visible screen only on the brief line `Look: first`, with a picture", { timeout: 10000 }, () => {
  all(builder(), [/`Look: first`/, /first visible screen/i, /first-look\.png/, /stop/i]);
});

test("builder's first-look report writes the hand-off but has no built fact line and runs no light check", { timeout: 10000 }, () => {
  all(builder(), [/DONE_WITH_CONCERNS \(first look\)/, /(no|never|without)[^.;]{0,30}(fact: built|built fact)/i, /(no|never|without|skips?)[^.;]{0,30}(light check|check --light)/i, /stub PR body/i, /tests so far/i]);
});

test("builder does not stop for a first look when no picture is possible, and says screens not checked", { timeout: 10000 }, () => {
  all(builder(), [/no picture[^.;]*(no stop|do not stop|don't stop|never stop|go on|carry on)/i, /screens not checked/]);
});

test("notice.md adds `Look: first` to the first build only: not tiny, ui.lookStep on, attended", { timeout: 10000 }, () => {
  const text = flat(notice());
  const at = text.indexOf("`Look: first`");
  assert.ok(at >= 0, "notice.md does not name `Look: first`");
  all(text.slice(Math.max(0, at - 300), at + 300), [/first build only/i, /tiny/i, /ui\.lookStep/, /(?<!un)attended/i]);
});

test("notice.md on a first look shows the picture, starts a fresh builder, then asks; Away asks nothing", { timeout: 10000 }, () => {
  all(noticeBuilt(), [/first look/i, /picture/i,
    /fresh `?(trickster:)?builder`?.{0,200}?(then|before).{0,80}?(question|ask)/i,
    /Away[^.;]{0,60}(asks? nothing|no question)|(asks? nothing|no question)[^.;]{0,60}Away/i]);
});

test("notice.md sends the owner's first-look change to the fresh builder, never records look-ok or waits for an answer", { timeout: 10000 }, () => {
  all(noticeBuilt(), [/message/i, /test first/i, /fix brief/i, /no answer[^.;]*(goes on|go on|carries on|continues)/i,
    /(never|no)[^.;]{0,40}`?look-ok`?/i]);
});

// #1424 missing cases first (docs/specs/missing-cases-first.md), Test plan 1-3: decisive words only, so a rewording stays free.
test("spec-reviewer's builder read lists at most 5 missing cases under `## Cases` and checks committed tests", { timeout: 120000 }, () => {
  all(flat(read("agents", "spec-reviewer.md")), [/## Cases \(/, /quot\w*[^.;]{0,30}words/i, /at most 5\b/i, /left out:/, /(tests committed|committed tests)/i]);
});

test("test-writer and builder take the saved report's cases, cover every Spec values row and report a `Cases:` line", { timeout: 120000 }, () => {
  for (const agent of ["test-writer.md", "builder.md"]) {
    const text = flat(read("agents", agent));
    for (const pattern of [/-r\*-spec-reviewer\.md/, /## Cases/, /every (Spec values row|row[^.;]{0,30}Spec values)/i, /`Cases: </, /no file/]) {
      assert.match(text, pattern, agent);
    }
  }
});

test("spec-reviewer, test-writer and builder name the same case shapes", { timeout: 120000 }, () => {
  for (const agent of ["spec-reviewer.md", "test-writer.md", "builder.md"]) {
    const text = flat(read("agents", agent));
    for (const shape of [/input shape/i, /another (input shape or )?caller/i, /outliv/i, /real-sized/i, /two at once/i]) {
      assert.match(text, shape, agent);
    }
  }
});

test("feature-build step 3: with tests already committed, the read's `## Cases` go to a test-writer first", { timeout: 120000 }, () => {
  all(specStep(), [/## Cases/, /committed[^.]*trickster:test-writer/i, /no file/]);
});
