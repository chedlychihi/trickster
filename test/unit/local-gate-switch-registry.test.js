// #749 part 1 (docs/specs/local-gate-switch.md, "Registry rules", values 2, 4, 14; Test plan rows 14, 21): scripts/lib/switches.js is the
// one table of switches; setup and update write the ask rules on the verb `trickster switch` and the deny rule on switches.json.
// Interfaces fixed by these tests (the spec leaves them): scripts/lib/switches.js exports SWITCHES (rows { name, type, default, owner,
// reader (a path or a list), line, looser, min, max }), NOT_SWITCHABLE (the names of the gates no row may take), auditTable(rows) ->
// a list of problems ([] when the table is fine), parseValue(row, text) -> the value or a throw with the value 13 text, and
// switchLine(root, name) -> the one-line print every reader calls.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const switches = () => require(path.join(ROOT, "scripts", "lib", "switches"));
const settings = () => require(path.join(ROOT, "scripts", "install", "plugin-settings"));

test("the table has localGate: onoff, default on, owner, read by ship/merge.js and ship/ci-merge.js", () => {
  const row = switches().SWITCHES.find((one) => one.name === "localGate");
  assert.ok(row, "a localGate row");
  assert.equal(row.type, "onoff");
  assert.equal(row.default, "on");
  assert.equal(row.owner, true);
  assert.deepEqual([].concat(row.reader).sort(), ["scripts/ship/ci-merge.js", "scripts/ship/merge.js"]);
  assert.ok(row.line && row.looser, "a line and a looser text");
});

/** Every file under a folder, any depth (the tests sit in lane folders) */
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test("the audit looks for switch tests in the lane folders: a row no test names gets 'has no test row' (#1135)", () => {
  const { SWITCHES, auditTable } = switches();
  const ghost = { ...SWITCHES[0], name: ["zz", "ghost", "row"].join("-") };
  assert.ok(auditTable([ghost]).some((problem) => /has no test row/.test(problem)));
});

test("every row of the table passes its own audit: a reader that calls the print helper, and a test row", () => {
  const { SWITCHES, auditTable } = switches();
  assert.deepEqual(auditTable(SWITCHES), []);
  const tests = walk(path.join(ROOT, "test")).filter((file) => /^local-gate-switch.*\.test\.js$/.test(path.basename(file)));
  assert.ok(tests.length > 0, "the walk over the lane folders finds the local-gate-switch tests");
  for (const row of SWITCHES) {
    // a silent row (its reader prints nothing, and says why) is printed by doctor alone
    if (row.silent) assert.equal(typeof row.silent, "string");
    for (const reader of row.silent ? ["scripts/checks/doctor.js"] : [].concat(row.reader)) {
      const text = fs.readFileSync(path.join(ROOT, reader), "utf8");
      assert.match(text, /lib\/switches/, `${reader} reads the table`);
      assert.match(text, /switchLine\(/, `${reader} prints the line through the helper`);
    }
    assert.ok(tests.some((file) => fs.readFileSync(file, "utf8").includes(row.name)), `a test row for ${row.name}`);
  }
});

test("the audit refuses a row without a reader, with a reader that does not print, and with a wrong type or default", () => {
  const { SWITCHES, auditTable } = switches();
  const row = SWITCHES.find((one) => one.name === "localGate");
  for (const bad of [{ ...row, reader: undefined }, { ...row, reader: "package.json" }, { ...row, reader: "scripts/not-there.js" }, { ...row, type: "text" }, { ...row, default: "maybe" }, { ...row, owner: false }]) {
    assert.ok(auditTable([...SWITCHES.filter((one) => one !== row), bad]).length > 0, JSON.stringify(bad));
  }
});

test("the table refuses a row named after a gate that is not switchable (secret scan, protected branches, --no-verify, hooks, pin SHA, tests first)", () => {
  const { SWITCHES, NOT_SWITCHABLE, auditTable } = switches();
  const row = SWITCHES.find((one) => one.name === "localGate");
  for (const gate of [/secret/i, /protected/i, /verify/i, /hook/i, /pin/i, /tests?-?first/i]) {
    assert.ok(NOT_SWITCHABLE.some((name) => gate.test(name)), `a not-switchable name for ${gate}`);
  }
  for (const name of NOT_SWITCHABLE) {
    const problems = auditTable([...SWITCHES, { ...row, name }]);
    assert.ok(problems.some((one) => one.includes(name)), `${name} refused: ${problems.join("; ")}`);
  }
  assert.equal(SWITCHES.some((one) => NOT_SWITCHABLE.includes(one.name)), false);
});

test("an extension cannot add a row: the config check refuses a switch kind and the table has no other source", () => {
  const { SWITCHES } = switches();
  const { validateConfig } = require("../../scripts/lib/config");
  assert.deepEqual(SWITCHES.map((one) => one.name).filter((name) => !["localGate", "approvalCarry", "behindOk", "dashboardStart", "autoMerge", "nightRun"].includes(name)), [], "the table has localGate, approvalCarry, behindOk, dashboardStart, autoMerge and nightRun only");
  assert.notEqual(validateConfig({ version: 9, trickster: "1.0.0", extensions: [{ kind: "switch", name: "mine" }] }).join("\n"), "");
});

test("a number outside min and max, and an on/off word that is neither, are refused with the value 13 text", () => {
  const { parseValue, SWITCHES } = switches();
  const number = { name: "laneTimeoutMinutes", type: "number", min: 1, max: 120, default: 30 };
  assert.equal(parseValue(number, "45"), 45);
  for (const text of ["0", "121", "-3", "1.5", "many", ""]) assert.throws(() => parseValue(number, text), /laneTimeoutMinutes takes a number from 1 to 120/, text);
  const onoff = SWITCHES.find((one) => one.name === "localGate");
  assert.equal(parseValue(onoff, "off"), "off");
  for (const text of ["maybe", "true", ""]) assert.throws(() => parseValue(onoff, text), /localGate takes on\|off/, text);
});

// --- row 14: the settings rules ----------------------------------------------------------------------------------------------
const SWITCH_ASK = ["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster switch:*)`, `${shell}(trickster.cmd switch:*)`, `${shell}(node *trickster* switch*)`]);
const DENY_SWITCH = "Edit(**/trickster/switches.json)";
const tmp = (t) => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } catch { /* never throws */ } });
  fs.mkdirSync(path.join(top, ".claude"));
  return { top, file: path.join(top, ".claude", "settings.json") };
};
/** Claude Code's rule matching, as test/install/setup-install-deny.test.js reads it */
function asks(rules, shell, command) {
  return rules.some((item) => {
    const found = /^(\w+)\((.*)\)$/.exec(item);
    if (!found || found[1] !== shell) return false;
    const pattern = found[2].endsWith(":*") ? `${found[2].slice(0, -2)} *` : found[2];
    const regex = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    return (pattern.endsWith(" *") && pattern.indexOf("*") === pattern.length - 1 && command === pattern.slice(0, -2)) || new RegExp(`^${regex}$`, "s").test(command);
  });
}

test("the settings rules: ask on the verb `trickster switch` in both shells and forms (no argument named), deny Edit of switches.json", () => {
  const { ASK, DENY } = settings();
  for (const rule of SWITCH_ASK) assert.ok(ASK.includes(rule), rule);
  assert.deepEqual(ASK.filter((rule) => /\bswitch\b/.test(rule) && !/hook switch-chat/.test(rule)).sort(), SWITCH_ASK.filter((rule) => !/hook switch-chat/.test(rule)).sort(), "one entry per shell and form, no other switch rule"); // #998: the chat hook's rule is checked in switches-from-chat-guards
  assert.ok(DENY.includes(DENY_SWITCH));
  for (const shell of ["Bash", "PowerShell"]) for (const command of ["trickster switch", "trickster switch localGate off", 'trickster switch "localGate" --clear', "trickster.cmd switch localGate",
    "node .trickster/pkg/v1/bin/trickster.js switch localGate off"]) assert.equal(asks(ASK, shell, command), true, `${shell} asks: ${command}`);
});

test("setup and update (prepareSettings) give an older install the switch rules once, keeping every other rule", (t) => {
  const { top, file } = tmp(t);
  const { ASK, DENY, prepareSettings } = settings();
  const older = ASK.filter((rule) => !/\bswitch\b/.test(rule)), olderDeny = DENY.filter((rule) => rule !== DENY_SWITCH);
  fs.writeFileSync(file, JSON.stringify({ permissions: { allow: ["Read"], ask: ["Bash(rm:*)", ...older], deny: ["Bash(curl:*)", ...olderDeny] } }));
  prepareSettings(top)();
  const { permissions } = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const rule of SWITCH_ASK) assert.equal(permissions.ask.filter((one) => one === rule).length, 1, rule);
  assert.equal(permissions.deny.filter((rule) => rule === DENY_SWITCH).length, 1);
  assert.deepEqual(permissions.allow, ["Read"]);
  assert.deepEqual([permissions.ask[0], permissions.deny[0]], ["Bash(rm:*)", "Bash(curl:*)"]);
  const once = fs.readFileSync(file, "utf8");
  prepareSettings(top)();
  assert.equal(fs.readFileSync(file, "utf8"), once, "a second run adds nothing");
});

test("REPAIRS: the settings repair adds the ask and deny rules to an install that has neither, and a second run changes nothing", () => {
  const { REPAIRS } = require("../../scripts/lib/migrations");
  const repair = (raw) => REPAIRS.reduce((next, step) => (step.settings ? step.settings(next) : next), structuredClone(raw));
  const after = repair({ model: "x", permissions: { allow: ["Read"], ask: ["Bash(trickster approve:*)"], deny: ["Edit(**/trickster/approvals.json)"] } });
  for (const rule of SWITCH_ASK) assert.ok(after.permissions.ask.includes(rule), rule);
  assert.ok(after.permissions.deny.includes(DENY_SWITCH));
  assert.ok(after.permissions.ask.includes("Bash(trickster approve:*)") && after.permissions.deny.includes("Edit(**/trickster/approvals.json)"), "the owner's rules stay");
  assert.equal(after.model, "x");
  assert.deepEqual(repair(after), after);
});

test("the table has approvalCarry (#611): onoff, default on, owner, read by ship/approval-carry.js, never a gate that cannot be switched", () => {
  const { SWITCHES, NOT_SWITCHABLE } = switches();
  const row = SWITCHES.find((one) => one.name === "approvalCarry");
  assert.ok(row, "an approvalCarry row");
  assert.deepEqual([row.type, row.default, row.owner, row.reader], ["onoff", "on", true, ["scripts/ship/approval-carry.js"]]);
  assert.equal(NOT_SWITCHABLE.includes("approvalCarry"), false);
});

test("the table has behindOk (#866): onoff, default on, owner, stricter, read by ship/ci-merge.js, never a gate that cannot be switched", () => {
  const { SWITCHES, NOT_SWITCHABLE } = switches();
  const row = SWITCHES.find((one) => one.name === "behindOk");
  assert.ok(row, "a behindOk row");
  assert.deepEqual([row.type, row.default, row.owner, row.stricter, row.reader], ["onoff", "on", true, true, ["scripts/ship/ci-merge.js"]]);
  assert.equal(NOT_SWITCHABLE.includes("behindOk"), false);
});

test("the table has dashboardStart (#259): onoff, default on, owner, read by hooks/setup-check.js, never a gate that cannot be switched", { timeout: 120000 }, () => {
  const { SWITCHES, NOT_SWITCHABLE } = switches();
  const row = SWITCHES.find((one) => one.name === "dashboardStart");
  assert.ok(row, "a dashboardStart row");
  assert.deepEqual([row.type, row.default, row.owner, row.reader], ["onoff", "on", true, ["scripts/hooks/setup-check.js"]]);
  assert.equal(NOT_SWITCHABLE.includes("dashboardStart"), false);
});

test("the table has autoMerge and nightRun (#978): owner switches, default off, read by ship/auto-merge.js; nightRun takes HH:MM or off", { timeout: 120000 }, () => {
  const { SWITCHES, NOT_SWITCHABLE, parseValue } = switches();
  for (const [name, type] of [["autoMerge", "onoff"], ["nightRun", "time"]]) {
    const row = SWITCHES.find((one) => one.name === name);
    assert.ok(row, `a ${name} row`);
    assert.deepEqual([row.type, row.default, row.owner, row.reader], [type, "off", true, ["scripts/ship/auto-merge.js"]]);
    assert.equal(NOT_SWITCHABLE.includes(name), false);
  }
  const night = SWITCHES.find((one) => one.name === "nightRun");
  assert.equal(parseValue(night, "06:30"), "06:30");
  for (const bad of ["24:00", "6:30", "06:60", "late"]) assert.throws(() => parseValue(night, bad), /nightRun takes HH:MM/, bad);
});
