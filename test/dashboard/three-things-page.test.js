// docs/specs/story-three-things-data.md, "The page" (#1192): no page file changes, the server answers each old control.
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { storyProject } = require("../helpers/story-mgmt");
const { serve, ask, move, lib, TOKEN, ROOT } = require("../helpers/dashboard-live");

test("journey page: On hold asks, Not doing ends with its reason, a sent milestone changes nothing, a tick is the user's own without a branch, and no screen file changed", { timeout: 180000 }, async (t) => {
  const p = storyProject(t);
  for (const n of [1, 2, 3]) p.ok("add", `Story ${n} é`, "--kind", "docs");
  p.ok("set", "3", "--done-when", "it works");
  p.ok("step", "add", "3", "task", "A line é", "--serves", "1");
  const dashboard = await serve(t, p.main);
  const post = (route, body) => ask(dashboard, route, { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, token: TOKEN, body });
  const expect = (id) => p.item(id).updatedAt;
  const ok = (answer) => assert.equal(answer.status, 200, answer.body);

  ok(await move(dashboard, 1, { stage: "hold", expect: expect(1) }));
  assert.match(String(p.item(1).hold?.ask), /^\d{4}-\d{2}-\d{2}$/, "On hold is \"ask the user\"");

  ok(await post("/api/stories/2/edit", { fields: { milestone: "v9" }, expect: expect(2) }));
  assert.equal(p.item(2).milestone ?? null, null, "a sent milestone changes nothing");
  ok(await post("/api/stories/2/not-doing", { milestone: "v9", expect: expect(2) }));
  assert.equal(p.item(2).resolution?.kind, "dropped");
  assert.match(p.item(2).resolution.reason, /not doing \(owner, at the dashboard\)/);
  assert.equal(p.item(2).milestone ?? null, null);

  assert.equal(p.item(3).link ?? null, null, "no branch");
  ok(await post("/api/stories/3/steps/1", { done: true, expect: expect(3) }));
  const step = p.item(3).steps[0];
  assert.deepEqual([step.done, step.doneBy, step.commit ?? null], [true, "you", null], "ticked by you");

  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 }).trim();
  const name = process.env.GITHUB_HEAD_REF || git("rev-parse", "--abbrev-ref", "HEAD");
  if (!/(^|\/)a-1192-/.test(name)) return; // the guard of this story's own branch
  const changed = git("diff", "--name-only", git("merge-base", "origin/main", "HEAD")).split("\n").filter(Boolean); // throws: an unreadable diff fails
  const config = lib("lib", "config.js").loadConfig(ROOT);
  assert.ok(config.ui.files.length, "this repository names its screen files");
  const { isScreenChange } = lib("lib", "ui-targets.js");
  assert.deepEqual(changed.filter((file) => isScreenChange([file], config)), []);
});
