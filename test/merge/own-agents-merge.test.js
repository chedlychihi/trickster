// #1198 (docs/features/reviews-and-building.md, journey own-agents-merge): the merge and `next` ask for a project's own agent from
// the fetched base's entries. A real `trickster` run, fake `gh`, a bare remote.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { world, agentFile, NAME, FILE, ENTRY } = require("../helpers/own-agents");

const T = { timeout: 300000 };
const NEXT = new RegExp(`also start ${NAME} \\(stops the merge\\) with: Job card on story #1, branch feature/x`);
const DOCS = [{ ...ENTRY, files: ["docs/**"] }];

test("a `stop` agent with no verdict: a matching change is refused by name, also with check profile quick", T, (t) => {
  const p = world(t);
  p.place();
  const sha = p.change("A/input.txt");
  p.refusedFor(p.merge(), sha);
  const quick = p.run("profile", ["quick"], { cwd: p.main });
  assert.equal(quick.status, 0, p.say(quick));
  p.refusedFor(p.merge(), sha);
});

test("a change that touches none of the agent's files merges without it", T, (t) => {
  const p = world(t);
  p.place();
  p.change("B/input.txt");
  p.mergedOk(p.merge());
});

test("documents only: `next` names the agent before any build and the merge asks for it", T, (t) => {
  const p = world(t);
  p.place(DOCS);
  const sha = p.change("docs/guide.md", { built: false });
  assert.match(p.next(), NEXT);
  p.refusedFor(p.merge(), sha);
});

test("`next` gives the verdict command under the agent's own name", T, (t) => {
  const p = world(t);
  p.place();
  p.change("A/input.txt");
  assert.match(p.next(), new RegExp(`trickster verdict <APPROVED\\|CHANGES> --as ${NAME} --sha`));
});

test("`next` drops the line once the agent answered", T, (t) => {
  const p = world(t);
  p.place();
  p.change("A/input.txt");
  assert.match(p.next(), NEXT);
  p.ownSays("APPROVED");
  assert.doesNotMatch(p.next(), new RegExp(`also start ${NAME}`));
});

test("an APPROVED is asked again after a new commit under the agent's files", T, (t) => {
  const p = world(t);
  p.place();
  p.change("A/input.txt");
  p.ownSays("APPROVED");
  const sha = p.change("A/input.txt");
  p.refusedFor(p.merge(), sha);
});

test("an APPROVED stands after a new commit outside the agent's files", T, (t) => {
  const p = world(t);
  p.place();
  p.change("A/input.txt");
  p.ownSays("APPROVED");
  p.change("B/input.txt");
  p.mergedOk(p.merge());
});

test("with approval carry off an APPROVED counts only at its own commit", T, (t) => {
  const p = world(t);
  p.place();
  put(p.trust, "switches.json", JSON.stringify({ approvalCarry: { value: "off", at: new Date().toISOString(), by: "owner" } }));
  p.change("A/input.txt");
  p.ownSays("APPROVED");
  const sha = p.change("B/input.txt");
  p.refusedFor(p.merge(), sha);
});

for (const [what, file, text] of [
  ["takes the entry out", "trickster.config.json", (p) => { const { extensions, ...rest } = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8")); return JSON.stringify(rest, null, 2); }],
  ["empties the agent file", FILE, () => ""],
]) {
  test(`a PR that ${what} and changes code is still asked for by the base's entry, and read by security`, T, (t) => {
    const p = world(t);
    p.place();
    p.commit(file, text(p));
    const sha = p.change("A/input.txt", { roles: ["card-reviewer", "security-reviewer"] });
    p.refusedFor(p.merge(), sha);
  });
}

test("a PR that changes the agent's file beside code needs the security-reviewer", T, (t) => {
  const p = world(t);
  p.place([{ ...ENTRY, files: ["B/**"] }]);
  p.commit(FILE, agentFile({ description: "Use when the commands change" }));
  p.change("A/input.txt");
  const run = p.merge();
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /security-reviewer/);
  assert.equal(p.state1(), "OPEN");
});

test("an entry pushed from another clone is asked for after the fetch, by `next` and merge alike", T, (t) => {
  const p = world(t);
  const sha = p.change("A/input.txt");
  const other = path.join(p.dir, "other clone é");
  gitIn(p.dir, "clone", "-q", "-b", "main", p.remote, other);
  const config = JSON.parse(fs.readFileSync(path.join(other, "trickster.config.json"), "utf8"));
  put(other, "trickster.config.json", JSON.stringify({ ...config, extensions: [ENTRY] }, null, 2));
  put(other, FILE, agentFile());
  gitIn(other, "add", "-A");
  gitIn(other, "-c", "user.email=o@example.com", "-c", "user.name=o", "-c", "commit.gpgsign=false", "commit", "-qm", "own agent");
  gitIn(other, "push", "-q", "origin", "main");
  assert.doesNotMatch(p.next(), NEXT);
  p.git("fetch", "-q", "origin");
  assert.match(p.next(), NEXT);
  p.refusedFor(p.merge(), sha);
});

test("the agent's file is gone on the base: the refusal says so", T, (t) => {
  const p = world(t);
  p.place([ENTRY], {});
  p.change("A/input.txt");
  const run = p.merge();
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), new RegExp(`PR #1: #1 needs ${NAME}, but its file is gone: take its entry out in a PR of its own`));
  assert.equal(p.state1(), "OPEN");
});

test("the file is gone: the PR that only takes the entry out merges, asking for no own agent", T, (t) => {
  const p = world(t);
  p.place([{ ...ENTRY, files: ["**"] }], {});
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  p.change("trickster.config.json", { roles: ["card-reviewer", "security-reviewer"], text: JSON.stringify({ ...config, extensions: [] }, null, 2) });
  p.mergedOk(p.merge());
});

test("a `report` agent (the default) that did not run prints one line and the PR merges", T, (t) => {
  const p = world(t);
  p.place([{ kind: "agent", name: NAME }]);
  p.change("A/input.txt");
  const run = p.merge();
  p.mergedOk(run);
  assert.equal(p.say(run).split(`${NAME} did not run`).length - 1, 1, p.say(run));
});
