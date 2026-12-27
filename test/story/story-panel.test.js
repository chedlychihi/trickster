// Journey panel (docs/specs/real-descriptions.md, #1356), part 1: the plain words the story window is sent, read as the data
// of /api/state/story/<id>: explain { what, why, how, changes, stands } and each line's part, asks and top.
require("../helpers/inbox-work"); // drops an agent session's own variables before any child starts
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { world } = require("../helpers/board-sections-sample");
const { ask, json } = require("../helpers/dashboard-live");
const { ROOT } = require("../helpers/project");

const PARTS_LATER = "The parts come with the spec.";
const FEATURE = "A cart that keeps its items.";
const GOAL = "Nothing is lost.";

/** A story, its server and `read()`: what its window is sent now */
async function panel(t, fields = {}, title = "Cart") {
  const w = world(t);
  const id = w.add(title, { details: title, ...fields });
  const server = await w.server();
  const read = async () => {
    const answer = await ask(server, `/api/state/story/${id}`);
    assert.equal(answer.status, 200, answer.body);
    return json(answer);
  };
  return { w, id, read };
}

/** The story's spec, committed on its branch only, and the critic's fact that names it */
function spec({ w, id }, head) {
  const branch = "feature/cart", name = "docs/specs/cart.md", file = path.join(w.main, ...name.split("/"));
  const made = fs.existsSync(path.join(w.main, ".git", "refs", "heads", "feature", "cart"));
  w.git("checkout", "-q", ...(made ? [branch] : ["-b", branch]));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `# Cart (story #${id})\n\n${head.join("\n")}\n\n## Status\n\nDraft.\n`);
  w.git("add", "--", name);
  w.git("commit", "-q", "-m", "Spec");
  w.git("checkout", "-q", "main");
  if (made) return;
  w.patch(id, { link: { branch } });
  w.fact(id, "critiqued", { branch, spec: name });
}

test("panel: the four head lines of the branch's spec are shown whole, and a changed line shows on the next read", { timeout: 120000 }, async (t) => {
  const p = await panel(t, { about: "An older text. It is not used." });
  const what = `The cart ${"keeps every item you put in it and ".repeat(14)}shows them again.`;
  const lines = (why) => [`Feature: ${FEATURE}`, `Goal: ${GOAL}`, `What it is: ${what}`, `Why: ${why}`, "How it works for you: You open the shop again.", "What changes: Your items are still there."];
  spec(p, lines("Items vanish overnight."));
  const first = (await p.read()).explain;
  assert.deepEqual({ ...first, stands: undefined }, { what, why: "Items vanish overnight.", how: "You open the shop again.", changes: "Your items are still there.", stands: undefined });
  spec(p, lines("Buyers give up."));
  assert.equal((await p.read()).explain.why, "Buyers give up.");
});

test("panel: without a spec, a two-sentence about is why and changes, one sentence is what, nothing known leaves only where it stands", { timeout: 120000 }, async (t) => {
  const p = await panel(t);
  const stands = `Not started. ${PARTS_LATER}`;
  const bare = await p.read();
  assert.deepEqual([bare.explain, bare.own, bare.notes], [{ stands }, "", undefined]);
  p.w.patch(p.id, { about: "Items vanish. They will stay." });
  assert.deepEqual((await p.read()).explain, { why: "Items vanish.", changes: "They will stay.", stands });
  p.w.patch(p.id, { about: "A cart that stays." });
  assert.deepEqual((await p.read()).explain, { what: "A cart that stays.", stands });
});

test("panel: a spec without the four lines gives Feature as what and Goal as why, never split", { timeout: 120000 }, async (t) => {
  const p = await panel(t);
  spec(p, [`Feature: ${FEATURE}`, `Goal: ${GOAL}`]);
  const fromSpec = { what: FEATURE, why: GOAL, stands: "Not started." };
  assert.deepEqual((await p.read()).explain, fromSpec, "no about");
  p.w.patch(p.id, { about: `${FEATURE} ${GOAL}` });
  assert.deepEqual((await p.read()).explain, fromSpec, "about is Feature and Goal");
});

test("panel: an about of its own stands in place of the spec's Feature and Goal", { timeout: 120000 }, async (t) => {
  const p = await panel(t, { about: "A cart that stays." });
  spec(p, [`Feature: ${FEATURE}`, `Goal: ${GOAL}`]);
  assert.deepEqual((await p.read()).explain, { what: "A cart that stays.", stands: "Not started." });
  p.w.patch(p.id, { about: "Items vanish. They will stay." });
  assert.deepEqual((await p.read()).explain, { why: "Items vanish.", changes: "They will stay.", stands: "Not started." });
});

test("panel: a filed text of three sentences and a table shows two sentences in what and the whole as notes", { timeout: 120000 }, async (t) => {
  const details = "Items vanish overnight. Buyers give up. The shop loses money.\n\n| day | lost |\n|---|---|\n| Monday | 4 |";
  const p = await panel(t, { details });
  const data = await p.read();
  assert.deepEqual([data.explain.what, data.notes, data.own], ["Items vanish overnight. Buyers give up.", details, details]);
});

const at = () => new Date().toISOString();
const ended = (kind) => ({ resolution: { kind, by: "you", at: at() }, doneAt: at() });
const held = () => ({ hold: { reason: "later", at: at(), by: "you" } });
const STANDS = [
  ["a finished story", (p) => p.w.finish(p.id), "Finished."],
  ["a story closed without a build", (p) => p.w.patch(p.id, ended("wont-do")), "Closed, not built."],
  ["a finished story that still carries a question", (p) => { p.w.finish(p.id); p.w.patch(p.id, { needs: "Answer me" }); }, "Finished."],
  ["a story that waits for the owner", (p) => p.w.patch(p.id, { needs: "Answer me" }), `It waits for you. ${PARTS_LATER}`],
  ["a story on hold", (p) => p.w.patch(p.id, held()), `On hold. ${PARTS_LATER}`],
  ["an idea in the inbox", (p) => p.w.patch(p.id, { stage: "inbox", inbox: true, expiresAt: "2999-01-01T00:00:00.000Z" }), `Not started. ${PARTS_LATER}`],
  ["a story being built", (p) => p.w.move(p.id, "building", { branch: "feature/cart" }), `In progress. ${PARTS_LATER}`],
];
for (const [name, set, words] of STANDS) {
  test(`panel: without steps, ${name} stands as "${words}"`, { timeout: 120000 }, async (t) => {
    const p = await panel(t);
    set(p);
    assert.equal((await p.read()).explain.stands, words);
  });
}

test("panel: an open question is a line with its whole text, the head's one marked, and takes its part's line until answered", { timeout: 120000 }, async (t) => {
  const p = await panel(t);
  const story = (...args) => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.w.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  };
  const step = (type, text) => story("step", "add", String(p.id), type, text, ...(type === "task" ? ["--serves", "1"] : []));
  const whole = `Which of these ${"long and careful ".repeat(12)}ways do you want?`;
  step("task", "Part 1: The items are saved.");
  step("task", "Part 2: You see them again.");
  step("task", "Tidy the page");
  step("question", "Part 2: Keep them a week or a year?");
  step("question", whole);
  const lines = (await p.read()).lines;
  const second = lines.filter((line) => line.part === "2");
  assert.deepEqual(second.map((line) => [line.text, line.asks, line.top]), [["Part 2: You see them again.", "Keep them a week or a year?", true]]);
  const other = lines.find((line) => line.asks === whole);
  assert.ok(other && !other.top && !("part" in other), `the question of no part: ${JSON.stringify(lines)}`);
  assert.deepEqual(lines.filter((line) => !line.asks).map((line) => [line.part, line.text]), [["1", "Part 1: The items are saved."], [undefined, "Tidy the page"]]);
  story("answer", `${p.id}.4`, "a year");
  const after = (await p.read()).lines.filter((line) => line.part === "2");
  assert.deepEqual(after.map((line) => [line.text, line.asks]), [["Part 2: You see them again.", undefined]]);
});
