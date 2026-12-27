// #1369: an older `update --from-chat` took the retired text rules out of the settings file, uncommitted and unrecorded,
// before the new plugin's own update ran. Real CLI runs; the scene is test/helpers/update-finishes.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");
const { text, read, real, onOne, pushedElsewhere } = require("../helpers/update-finishes");
const { ASK, DENY } = require(path.join(ROOT, "scripts", "install", "plugin-settings.js"));

const slow = { timeout: 240000 };
const RETIRED = ["Write(**/trickster/approvals.json)", ...["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"]
  .flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`])];

/** A committed (and pushed) deny list `head`, the file then rewritten with `now` */
function state(t, head, now, allow = ["Read"]) {
  const p = real(t);
  const settings = (deny, list) => text({ permissions: { allow: list, ask: ASK, deny } });
  fs.writeFileSync(p.settings, settings(head, ["Read"]));
  p.git("commit", "-qam", "the project's rules"); p.git("push", "-q", "origin", "main");
  fs.writeFileSync(p.settings, settings(now, allow));
  return p;
}

test("the retired rules an older update removed, uncommitted, block no update and are all back", slow, (t) => {
  const p = state(t, [...RETIRED, ...DENY], DENY);
  const ran = p.update(["--from-chat", PIN]);
  assert.equal(ran.status, 0, ran.text);
  onOne(p, PIN);
  const { deny } = read(p.settings).permissions;
  assert.deepEqual(RETIRED.filter((rule) => !deny.includes(rule)), []);
});

// #1285: the allow rules an older version offered and this one no longer does are still trickster's lines
const OLDER = ["Bash(git worktree remove *)", "PowerShell(git worktree remove *)"];
test("an older version's allow rules, uncommitted, block no update and stay through the pull", slow, (t) => {
  const p = state(t, DENY, DENY, ["Read", ...OLDER]);
  const pushed = pushedElsewhere(p, { "from elsewhere é.txt": "one\n" });
  const ran = p.update(["--from-chat", PIN]);
  assert.equal(ran.status, 0, ran.text);
  assert.equal(p.head(), pushed, ran.text);
  const { allow } = read(p.settings).permissions;
  assert.deepEqual(OLDER.filter((rule) => !allow.includes(rule)), []);
});

const USERS = [
  ["another edit beside the removal", [...RETIRED, ...DENY], DENY, ["Read", "Bash(my own tool)"]],
  ["a retired rule the user added", DENY, [...DENY, RETIRED[0]], ["Read"]],
];
test("a user's own edit of the settings file still stops the update", slow, async (t) => {
  for (const [what, head, now, allow] of USERS) {
    await t.test(what, slow, (t) => {
      const p = state(t, head, now, allow);
      const before = fs.readFileSync(p.settings, "utf8");
      const ran = p.update(["--from-chat", PIN]);
      assert.equal(ran.status, 1, ran.text);
      assert.match(ran.text, /uncommitted files in the main checkout: \.claude\/settings\.json/);
      assert.equal(fs.readFileSync(p.settings, "utf8"), before);
    });
  }
});
