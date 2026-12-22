// Setup and install, part 1 (docs/specs/setup-install.md, Test plan): the deny list trimmed with its settings repair
// and the git rules of the allow list (moved from test/install/setup-install.test.js unchanged, #388 step 1).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));

const TEXT_RULES = ["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"]
  .flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]);
const KEPT_PREFIX = ["git commit --no-verify:*", "git commit -n:*", "git push --no-verify:*"].flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]);

test("denyRules keeps the prefix rules and the guarded-branch pushes, and no text-matching rule", () => {
  const { withDefaults } = lib("config");
  const rules = lib("settings-deny").denyRules(withDefaults({ version: 1, trickster: "0.1.3", project: { name: "x" }, branches: { base: "main", live: "main" } }));
  for (const rule of KEPT_PREFIX) assert.ok(rules.includes(rule), `kept: ${rule}`);
  assert.ok(rules.includes("Bash(git push origin main:*)"));
  for (const rule of TEXT_RULES) assert.ok(!rules.includes(rule), `removed: ${rule}`);
});

test("the settings deny rules are the Edit rules for approvals.json, the check profile's profile.json (#641) and the switches' switches.json (#749)", () => {
  const { DENY } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  assert.deepEqual(DENY, ["Edit(**/trickster/approvals.json)", "Edit(**/trickster/profile.json)", "Edit(**/trickster/switches.json)", "Edit(.git/trickster/settings.json)", "Edit(**/trickster/settings.json)", "Edit(**/trickster/lanes-shown.json)"]); // #972: the shown lane list; #631: the clone settings layer
});

// #641 (docs/specs/check-profiles.md, "Owner proof", security round 2): Claude Code's Allow prompt is the owner's proof of a
// looser profile, as for `trickster approve`: the ask rules sit on the verb, never on an argument (a quoted or expanded
// name matched no argument rule, and `trickster *` allowed it), in both shells and all three launcher forms.
const PROFILE_ASK = ["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster profile:*)`, `${shell}(trickster.cmd profile:*)`, `${shell}(node *trickster* profile*)`]);

test("the settings ask rules cover the verb `trickster profile` in both shells and forms, and name no argument", () => {
  const { ASK } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  for (const rule of PROFILE_ASK) assert.ok(ASK.includes(rule), rule);
  assert.ok(ASK.includes("Bash(trickster approve:*)"), "the approve rules stay");
  for (const shell of ["Bash", "PowerShell"]) assert.ok(ASK.includes(`${shell}(*trickster* hook lane-ok*)`), `${shell}: a hand-run lane approval hook asks (#972)`);
  assert.deepEqual(ASK.filter((rule) => /profile/.test(rule)).sort(), [...PROFILE_ASK].sort(), "one entry per shell and form, no other profile rule");
  assert.equal(ASK.some((rule) => /profile\s+(?:quick|standard|strict|--)/.test(rule)), false, "no rule names an argument");
});

test("the profile ask rules match every `trickster profile` call: a print, strict and a quoted name too", () => {
  const { ASK } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["trickster profile", "trickster profile strict", "trickster profile quick", "trickster profile --clear --story 4",
      'trickster profile "quick"', "trickster.cmd profile standard", "node .trickster/pkg/v1/bin/trickster.js profile quick"]) {
      assert.equal(denies(ASK, shell, command), true, `${shell} asks: ${command}`);
    }
  }
});

test("setup and update (prepareSettings) write the profile rules once into existing settings, keeping every other rule", (t) => {
  const { prepareSettings } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  const top = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } catch { /* never throws */ } });
  fs.mkdirSync(path.join(top, ".claude"));
  const file = path.join(top, ".claude", "settings.json");
  fs.writeFileSync(file, JSON.stringify({ permissions: { allow: ["Read"], ask: ["Bash(rm:*)", "Bash(trickster approve:*)"], deny: ["Bash(curl:*)"] } }));
  prepareSettings(top)();
  const { permissions } = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(permissions.allow, ["Read"]);
  assert.deepEqual(permissions.ask.slice(0, 2), ["Bash(rm:*)", "Bash(trickster approve:*)"]);
  for (const rule of PROFILE_ASK) assert.equal(permissions.ask.filter((one) => one === rule).length, 1, rule);
  assert.deepEqual(permissions.deny.slice(0, 1), ["Bash(curl:*)"]);
  assert.ok(permissions.deny.includes("Edit(**/trickster/profile.json)"));
  const once = fs.readFileSync(file, "utf8");
  prepareSettings(top)();
  assert.equal(fs.readFileSync(file, "utf8"), once, "a second run adds nothing");
});

// #813 (docs/specs/work-profiles.md, value 11): a change of work profile or away asks, as profile and switch do
const WORK_ASK = ["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster work:*)`, `${shell}(trickster.cmd work:*)`, `${shell}(node *trickster* work*)`]);

test("setup and update write the ask rules of `trickster work` once, in both shells and forms, and they match a change", (t) => {
  const { ASK, prepareSettings } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  for (const rule of WORK_ASK) assert.ok(ASK.includes(rule), rule);
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["trickster work turbo", "trickster work --away off", "trickster.cmd work night", "node .trickster/pkg/v1/bin/trickster.js work --away open"]) {
      assert.equal(denies(ASK, shell, command), true, `${shell} asks: ${command}`);
    }
  }
  const top = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } catch { /* never throws */ } });
  fs.mkdirSync(path.join(top, ".claude"));
  const file = path.join(top, ".claude", "settings.json");
  fs.writeFileSync(file, JSON.stringify({ permissions: { ask: ["Bash(rm:*)"] } }));
  prepareSettings(top)();
  const { ask } = JSON.parse(fs.readFileSync(file, "utf8")).permissions;
  for (const rule of ["Bash(rm:*)", ...WORK_ASK]) assert.equal(ask.filter((one) => one === rule).length, 1, rule);
});

test("the settings repair removes exactly the text rules once; the owner's rules and the kept ones stay", () => {
  const { REPAIRS } = lib("migrations");
  const repair = (settings) => REPAIRS.reduce((next, step) => step.settings ? step.settings(next) : next, structuredClone(settings));
  const own = ["Bash(curl:*)", "Bash(git * --no-verify-docs*)", "Bash(rm -rf:*)"];
  const before = { model: "x", permissions: { allow: ["Read"], ask: ["Bash(trickster approve:*)"], deny: [...own.slice(0, 1), ...TEXT_RULES, ...KEPT_PREFIX, "Edit(**/trickster/approvals.json)", ...own.slice(1)] } };
  const after = repair(before);
  assert.deepEqual(after.permissions.deny, [own[0], ...KEPT_PREFIX, "Edit(**/trickster/approvals.json)", ...own.slice(1), "Edit(**/trickster/switches.json)", "Edit(.git/trickster/settings.json)", "Edit(**/trickster/settings.json)"]); // #749, #631: the repair also adds the switches and clone settings deny rules
  assert.deepEqual(after.permissions.allow, ["Read"]);
  assert.equal(after.model, "x");
  assert.deepEqual(repair(after), after, "a second run changes nothing");
});

test("update runs the repair: prepareSettings drops the old text rules from a project's settings", (t) => {
  const { prepareSettings } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  const top = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } catch { /* never throws */ } });
  fs.mkdirSync(path.join(top, ".claude"));
  const file = path.join(top, ".claude", "settings.json");
  fs.writeFileSync(file, JSON.stringify({ permissions: { deny: ["Bash(curl:*)", ...TEXT_RULES, ...KEPT_PREFIX] } }));
  prepareSettings(top)();
  const deny = JSON.parse(fs.readFileSync(file, "utf8")).permissions.deny;
  for (const rule of TEXT_RULES) assert.ok(!deny.includes(rule), rule);
  for (const rule of ["Bash(curl:*)", ...KEPT_PREFIX, "Edit(**/trickster/approvals.json)"]) assert.ok(deny.includes(rule), rule);
});

/** Claude Code's rule matching (the same reading as test/lib/phase2-config.test.js): `prefix:*` is `prefix *` and the bare prefix */
function denies(rules, shell, command) {
  return rules.some((item) => {
    const found = /^(\w+)\((.*)\)$/.exec(item);
    if (!found || found[1] !== shell) return false;
    const pattern = found[2].endsWith(":*") ? `${found[2].slice(0, -2)} *` : found[2];
    const regex = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    return (pattern.endsWith(" *") && pattern.indexOf("*") === pattern.length - 1 && command === pattern.slice(0, -2)) || new RegExp(`^${regex}$`, "s").test(command);
  });
}

// #697 (docs/specs/fresh-repo-setup.md, value 4): the owner's Allow tap is the proof of `trickster first-push`, as for `approve`
test("the settings ask rules cover the verb `trickster first-push` in both shells and forms, and update writes them once", (t) => {
  const { ASK, prepareSettings } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  const rules = ["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster first-push:*)`, `${shell}(trickster.cmd first-push:*)`, `${shell}(node *trickster* first-push*)`]);
  for (const rule of rules) assert.ok(ASK.includes(rule), rule);
  for (const shell of ["Bash", "PowerShell"]) for (const command of ["trickster first-push", "trickster.cmd first-push", "node .trickster/pkg/v1/bin/trickster.js first-push"]) assert.equal(denies(ASK, shell, command), true, `${shell} asks: ${command}`);
  const top = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } catch { /* never throws */ } });
  fs.mkdirSync(path.join(top, ".claude"));
  const file = path.join(top, ".claude", "settings.json");
  fs.writeFileSync(file, JSON.stringify({ permissions: { ask: ["Bash(trickster approve:*)"] } }));
  prepareSettings(top)(); prepareSettings(top)();
  const { ask } = JSON.parse(fs.readFileSync(file, "utf8")).permissions;
  for (const rule of rules) assert.equal(ask.filter((one) => one === rule).length, 1, rule);
});

test("no pin loaded (the hook skipped): git commit -n and --no-verify are still refused by the kept prefix rules", () => {
  const rules = lib("settings-deny").denyRules(lib("config").withDefaults({ version: 1, trickster: "0.1.3", project: { name: "x" }, branches: { base: "main", live: "main" } }));
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["git commit -n", "git commit -n -m x", "git commit --no-verify -m x", "git push --no-verify origin x"]) {
      assert.equal(denies(rules, shell, command), true, `${shell}: ${command}`);
    }
    assert.equal(denies(rules, shell, 'git commit -m "x --no-verify"'), false, "a message naming the flag is no longer denied");
  }
});

// #383: the git rules of the allow list, read as Claude Code matches them: git status in both shells, fetch and branch
// only as the exact commands, so an option that deletes a branch, runs a command or moves a ref still prompts; owner
// 30-11: diff, log and show prompt (their --output bypasses are story #388)
test("the allow list lets git status through and no diff, log, show or fetch and branch command with other options", () => {
  const { ALLOW } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["git status", "git status --short", "git fetch origin", "git fetch origin main", "git branch --list", "git branch --show-current"]) {
      assert.equal(denies(ALLOW, shell, command), true, `${shell} allows: ${command}`);
    }
    for (const command of ["git log --oneline -n 3", "git diff HEAD", "git show HEAD",
      "git branch --list --no-list -D main", "git branch --list -D x", "git fetch --upload-pack=calc origin", "git fetch --upload-p=calc .",
      "git fetch . +HEAD:refs/tags/v0.1.0", "git fetch origin --update-head-ok +x:main", "git fetch origin main --upload-pack=calc"]) {
      assert.equal(denies(ALLOW, shell, command), false, `${shell} prompts: ${command}`);
    }
  }
});
