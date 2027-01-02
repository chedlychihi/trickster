// Spec ready (docs/features/reviews-and-building.md, story #857), the journeys ready-lost-critic, ready-changed-values and ready-other-clone
// and the Rules line of the Test plan (values 1, 2, 3, 5, 11, 12, 14, 15): which critic stops write the `critiqued` fact, what a
// changed "## Spec values" does, the section standing in for the fact in another clone, and who needs no spec.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { readySpec, critic, stop, doors, kinds, written, cardFile, elsewhere, hash8, VALUES, start, specText } = require("../helpers/spec-ready");

function withStory(t, kind = "fix", config = {}) {
  const p = storyProject(t, config);
  p.ok("add", "Cart é", "--kind", kind);
  p.ok("log", "1", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é"); // #1406: a critic starts after the first round
  p.card = cardFile(p);
  return p;
}
const said = (p, id = 1) => { const done = p.run("spec-ready", String(id)); return `${done.stdout}${done.stderr}`; };
const blocked = (p) => start(p, "test-writer");

test("ready-lost-critic: only a spec-reviewer's good line records the fact; no line, a wrong branch, a commit without the spec and a builder's line record none", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.match(blocked(p).text, /no critique/, "no critic ran: refused");
  assert.equal(stop(p, "spec-reviewer", { spec: draft, line: "Findings: none, no fact line" }).status, 0);
  assert.equal(stop(p, "spec-reviewer", { spec: draft, branch: "feature/9-elsewhere" }).status, 0);
  assert.equal(stop(p, "spec-reviewer", { spec: draft, commit: gitIn(p.main, "rev-parse", "main").trim() }).status, 0);
  assert.equal(kinds(p, "critiqued").length, 0, "none of the lost critics recorded a fact");
  assert.match(blocked(p).text, /no critique/, "still refused after the lost critics");
  assert.equal(critic(p, draft, { findings: 0 }).status, 0);
  assert.equal(kinds(p, "critiqued").length, 1, "a fresh critic's good line records it");
  assert.doesNotMatch(blocked(p).text, /no critique/);
});

test("ready-lost-critic: the same line from a builder records no fact, while a critic's does", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const spec = readySpec(p, 1);
  assert.equal(written(p).status, 0);
  assert.equal(stop(p, "builder", { spec }).status, 0);
  assert.equal(kinds(p, "critiqued").length, 0, "a builder never writes critiqued");
  assert.equal(critic(p, spec).status, 0);
  assert.equal(kinds(p, "critiqued").length, 1);
});

test("ready-changed-values: after the Owner line a changed Spec value refuses every door with the one question; a new hash passes; Status and Touches may change", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const first = readySpec(p, 1);
  assert.equal(critic(p, first).status, 0);
  assert.doesNotMatch(said(p), /not ready/, "agreed values: ready");
  const line = /#1: the spec is not ready: "## Spec values" changed since the owner agreed \(ask once, before and after, then write the new Owner line\)/;
  const changed = `${VALUES}\n3. A third value.`;
  readySpec(p, 1, { at: first.sha.slice(0, 9), values: changed, hash: hash8(VALUES) });
  const shown = new RegExp(line.source.replace("#1", "Cart é \\(#1\\)"));
  for (const [name, ask] of Object.entries(doors(p, p.card))) { const answer = ask(); assert.equal(answer.blocked, true, name); assert.match(answer.text, name.startsWith("card ") ? shown : line, name); }
  assert.match(said(p), shown);
  assert.doesNotMatch(said(p), /ask the critic/, "a normal spec gets no new critic read");
  readySpec(p, 1, { at: first.sha.slice(0, 9), values: changed });
  assert.doesNotMatch(said(p), /not ready/, "the new hash passes, no new critic needed");
  readySpec(p, 1, { at: first.sha.slice(0, 9), values: changed, parts: { Touches: "- `src/other.js`", Status: "Changed after the yes." } });
  assert.doesNotMatch(said(p), /not ready/, "another section changed: still ready");
});

test("ready-other-clone: with no fact, a valid section whose commit is an ancestor passes; a commit that is no ancestor is refused", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  readySpec(p, 1, { at: elsewhere(p) });
  assert.equal(kinds(p, "critiqued").length, 0, "this clone has no fact");
  assert.match(blocked(p).text, /no critique/, "a commit that is no ancestor of the branch");
  const good = readySpec(p, 1);
  assert.equal(kinds(p, "critiqued").length, 0);
  assert.equal(blocked(p).blocked, false, `${said(p)}`);
  assert.equal(good.at, gitIn(p.main, "rev-parse", "main").trim().slice(0, 9));
});

test("rules: the tiny route, Docs and Chore need no spec, where a Fix with none is refused", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  p.ok("add", "Docs é", "--kind", "docs");
  p.ok("add", "Chore é", "--kind", "chore");
  p.ok("add", "Tiny é", "--kind", "fix");
  const tiny = cardFile(p, "tiny-card", { files: ["docs/note.md"] });
  assert.match(p.run("card", "save", "1", p.card).stderr, /the spec is not ready: no spec found/);
  for (const id of [2, 3]) { const saved = p.run("card", "save", String(id), cardFile(p, `c${id}`, { files: [`docs/n${id}.md`] })); assert.equal(saved.status, 0, `#${id}: ${saved.stderr}`); }
  const saved = p.run("card", "save", "4", tiny);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /[^\n]*\(#4\) route tiny/);
});

test("rules: a story with a tests-written or a built fact passes while its spec has no Critique section", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  p.ok("add", "Second é", "--kind", "fix");
  p.ok("add", "Third é", "--kind", "fix");
  assert.match(p.run("card", "save", "3", p.card).stderr, /the spec is not ready/, "a story with no work fact is refused");
  assert.equal(written(p, 1).status, 0);
  assert.equal(p.run("fact", "2", "built", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", JSON.stringify({ branch: "feature/2-ready", commit: "abc1234" })).status, 0);
  for (const id of [1, 2]) assert.equal(p.run("card", "save", String(id), cardFile(p, `old${id}`)).status, 0, `#${id} keeps going`);
});

test("rules: a kind outside prGate.testsFirst needs no spec, a kind inside does", { timeout: 300000 }, (t) => {
  const p = storyProject(t, { prGate: { testsFirst: ["feature"] } });
  p.ok("add", "Fix é", "--kind", "fix");
  p.ok("add", "Feature é", "--kind", "feature");
  const card = cardFile(p);
  assert.match(p.run("card", "save", "2", card).stderr, /the spec is not ready/);
  assert.equal(p.run("card", "save", "1", card).status, 0);
});

test("rules: findings are counted by lines and `->` is read as the arrow; the unattended Owner line counts as agreed", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 2 }).status, 0);
  const at = draft.sha.slice(0, 9);
  readySpec(p, 1, { at, count: 2, findings: ["one → Spec value 1"] });
  assert.match(said(p), /1 of 2 findings have no line in "## Critique"/);
  assert.match(said(p), /→ declined: <why>" or "- 1: <finding> → owner: <answer>"/);
  readySpec(p, 1, { at, count: 2, findings: ["one -> Spec value 1", "two -> declined: not needed"], owner: "unattended" });
  assert.doesNotMatch(said(p), /not ready/);
  readySpec(p, 1, { at, count: 2, findings: ["one -> Spec value 1", "two -> declined: not needed"], owner: "unattended", hash: "00000000" });
  assert.match(said(p), /"## Spec values" changed since the owner agreed/, "the unattended line carries the hash too");
});

test("rules: a normal story whose critic ran and no test-writer keeps the normal route (card save and brief name no spec-reviewer)", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft).status, 0);
  readySpec(p, 1, { at: draft.sha.slice(0, 9) });
  const saved = p.run("card", "save", "1", p.card);
  assert.equal(saved.status, 0, saved.stderr);
  const brief = p.run("card", "brief", "1");
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /Chain: builder, card-reviewer\b/);
});

// docs/specs/smoother-work.md value 8
test("rules: the branch's only new spec that does not name the story is told so, by its file", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  readySpec(p, 1, { branch: "feature/1-ready", file: "cart.md", text: specText(1).replace(" (story #1)", "") });
  const out = said(p);
  assert.match(out, /#1\)?: the spec is not ready: docs\/specs\/cart\.md does not name #1 in its first heading/);
  assert.doesNotMatch(out, /no spec found/);
});

test("rules: specReady is one function in scripts/story/spec-ready.js and the five doors ask it before the tests-first gate", { timeout: 60000 }, () => {
  assert.equal(typeof require("../../scripts/story/spec-ready").specReady, "function");
  const chain = require("../../scripts/story/cards").fullChain.toString();
  assert.doesNotMatch(chain, /spec-reviewer/, "the critic is not a step of the full chain");
});

// #1492 (docs/specs/planning-gets-simpler-data.md, "Counting settled findings")
const head = (at, count, under) => [`Critic: spec-reviewer 12-12 at ${at}, ${count} findings`, ...under.map((one) => `- ${one}`)].join("\n");
/** Story 1's spec with these heads in "## Critique", no Owner line */
function headed(p, ...heads) {
  const text = specText(1, { owner: null }).replace(/^Critic:[\s\S]*?(?=\n\n## )/m, () => heads.join("\n"));
  return readySpec(p, 1, { text });
}
const answered = (count) => Array.from({ length: count }, (_, at) => `finding ${at + 1} → Spec value 1`);

test("#1492 count: with no recorded read the newest head's number counts, not the sum, and only the lines under it", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const at = gitIn(p.main, "rev-parse", "main").trim().slice(0, 9);
  headed(p, head(at, 8, ["1 to 8: all taken in"]), head(at, 8, answered(8))); // this spec's own shape
  assert.match(said(p), /no "Owner: agreed" line/, "eight lines under the second head settle it");
  headed(p, head(at, 8, answered(8)), head(at, 8, answered(2)));
  assert.match(said(p), /6 of 8 findings have no line/, "the older head's lines do not count");
});

test("#1492 count: any dash line under the newest head counts, and the recorded read's commit may be the short form", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  const data = { branch: draft.branch, commit: draft.sha.slice(0, 9), spec: draft.file, findings: 2 };
  assert.equal(require("../../scripts/story/store").openStore(p.main).record({ story: 1, kind: "critiqued", data }).error, undefined);
  headed(p, head(draft.sha, 2, ["1: one → Spec value 1", "a note with a dash"]));
  assert.match(said(p), /no "Owner: agreed" line/);
});

test("#1492 count: an agreed spec whose values hash still matches stays agreed after a later read", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const spec = readySpec(p, 1, { findings: answered(3) });
  assert.doesNotMatch(said(p), /not ready/);
  assert.equal(critic(p, spec, { findings: 3 }).status, 0);
  assert.doesNotMatch(said(p), /not ready/, "the commit match is not asked");
});

test("#1492 count: a head of another commit is named beside the recorded read's, never only \"no line\"", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 2 }).status, 0);
  const old = gitIn(p.main, "rev-parse", "main").trim().slice(0, 9);
  headed(p, head(old, 2, answered(2)));
  assert.match(said(p), new RegExp(`2 of 2 findings have no line.*head says 2 findings at ${old}, the recorded read 2 at ${draft.sha.slice(0, 9)}.*new "Critic:" head`));
});

test("#1492 count: a second read at the first one's commit with another number leaves its findings open", { timeout: 300000 }, (t) => {
  const p = withStory(t);
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 8 }).status, 0);
  headed(p, head(draft.sha.slice(0, 9), 8, answered(8)));
  assert.match(said(p), /no "Owner: agreed" line/, "the first read is settled");
  assert.equal(critic(p, draft, { findings: 3 }).status, 0);
  assert.match(said(p), /3 of 3 findings have no line.*head says 8 findings.*the recorded read 3/);
});
