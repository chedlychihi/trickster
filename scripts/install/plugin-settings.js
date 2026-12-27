// Project plugin declarations (spec Flow 1, 7): the pin and owner permission rules for approvals and profiles.
// Preserve project settings; one atomic write after the OK on /trickster:setup's summary.
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const { OWNER } = require("../../hooks/pinned");
const { writeJson } = require("../lib/artifacts");
const { REPAIRS } = require("../lib/migrations");
const { SWITCH_ASK, SWITCH_DENY } = require("../lib/switch-rules");
const { FOLDERS } = require("./source");
const VERSION = require("../../package.json").version;
const SETTINGS = ".claude/settings.json";
// #383: `trickster setup` too, so only the owner widens the allow list (hook git-flags refuses it to a subagent)
const ASK = ["Bash(trickster approve:*)", "Bash(trickster.cmd approve:*)", "PowerShell(trickster approve:*)", "PowerShell(trickster.cmd approve:*)",
  "Bash(node *trickster* approve*)", "PowerShell(node *trickster* approve*)", // the CLI through node
  "Bash(trickster setup *)", "Bash(trickster.cmd setup *)", "PowerShell(trickster setup *)", "PowerShell(trickster.cmd setup *)",
  "Bash(node *trickster* setup*)", "PowerShell(node *trickster* setup*)",
  // profile: the verb asks on every call (printing too); argument text is never matched, `trickster "quick"` would slip past
  "Bash(trickster profile:*)", "Bash(trickster.cmd profile:*)", "PowerShell(trickster profile:*)", "PowerShell(trickster.cmd profile:*)",
  "Bash(node *trickster* profile*)", "PowerShell(node *trickster* profile*)",
  // work (#813): the verb asks on every call, as profile does; a subagent's change is refused by the command and fact-guard
  "Bash(trickster work:*)", "Bash(trickster.cmd work:*)", "PowerShell(trickster work:*)", "PowerShell(trickster.cmd work:*)",
  "Bash(node *trickster* work*)", "PowerShell(node *trickster* work*)",
  // first-push (#697): the owner's Allow tap is the proof of the one push of a new project's base
  ...["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster first-push:*)`, `${shell}(trickster.cmd first-push:*)`, `${shell}(node *trickster* first-push*)`]),
  // audit --stories (#1212): the one form of `audit` that writes
  ...["Bash", "PowerShell"].flatMap((shell) => [`${shell}(trickster audit --stories:*)`, `${shell}(trickster.cmd audit --stories:*)`, `${shell}(node *trickster* audit --stories*)`]),
  "Bash(*trickster* hook lane-ok*)", "PowerShell(*trickster* hook lane-ok*)", // #972: a hand-run lane approval hook asks
  ...SWITCH_ASK]; // switch (#749): the same, from the one list the repair also uses
// An agent never writes approvals or profile choices itself (file tools; git-flags guards shell write targets).
// Edit(...) covers every file-writing tool; Claude Code never matches a Write(...) rule.
const DENY = ["Edit(**/trickster/approvals.json)", "Edit(**/trickster/profile.json)", ...SWITCH_DENY, "Edit(**/trickster/lanes-shown.json)"];
// The deny rules older versions wrote and, before #1369, removed again; only onlyTrickster reads them
const RETIRED = ["Write(**/trickster/approvals.json)", ...["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"]
  .flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`])];
// #294 trickster's own allow list, written only on the owner's yes (setup, or `setup --allow` later, also after an
// update's offer): its CLI, the tests and the git flow in both shells, the read-only PowerShell helpers. Never an arbitrary-code
// pattern: no `node --test *` (`--import data:` runs inline code). #383: git fetch and branch only as exact commands
// (`--upload-pack` runs a command, `--no-list -D` deletes a branch). No `git diff/log/show *` (owner 30-11): their
// `--output` bypasses through wrappers and PowerShell escapes are story #388. #1285: no `git worktree remove *`, it
// deletes an ignored drawing never saved; `trickster worktree remove` looks first.
const ALLOW = [
  ...["trickster *", "npm test", "git worktree add *", "git merge origin/*", "git switch *",
    "git add *", "git commit *", "git status *", "git fetch origin",
    "git fetch origin main", "git branch --list", "git branch --show-current"].flatMap((command) => [`Bash(${command})`, `PowerShell(${command})`]),
  ...["Get-Content *", "Select-String *", "Get-ChildItem *", "Get-CimInstance Win32_Process *", "Get-Process *", "Test-Path *"].map((command) => `PowerShell(${command})`),
];
// Allow rules older versions offered: never offered again, but an install's uncommitted one is still trickster's line
const OLDER = ["Bash(git worktree remove *)", "PowerShell(git worktree remove *)"];

const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** Prepare without writing: malformed settings must never be replaced by defaults. On channel "dev" the marketplace
 * follows the branch `main`, every other one the branch `stable` (docs/specs/update-no-chore-pr.md): no PR moves it. `allow`: the rules of ALLOW
 * the owner said yes to (or of OLDER, put back after a pull), appended once; `save.unallowed`: the rules of ALLOW the settings do not allow yet. */
function prepareSettings(top, version = VERSION, channel = "stable", allow = []) { // `version` stays for the callers: the ref is a branch now
  const file = path.join(top, SETTINGS);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  let next;
  try { next = text === null ? {} : JSON.parse(text.trimStart()); } catch (error) {
    throw new Error(`${SETTINGS} is not valid JSON (${error.message}); fix it before installing trickster`);
  }
  const { next: full, unallowed, add, ask, deny } = withTrickster(next, channel, allow);
  const save = () => {
    if (text !== null && JSON.stringify(JSON.parse(text.trimStart())) === JSON.stringify(full)) return false;
    writeJson(file, full);
    return true;
  };
  // the added allow rules a user ask or deny rule overrides (Claude Code: deny, then ask, beat allow)
  Object.assign(save, { unallowed, added: add, overridden: add.filter((rule) => ask.includes(rule) || deny.includes(rule)) });
  return save;
}

/** #1193: do the two settings texts differ only in trickster's own lines (its marketplace, plugin entry and rules,
 * lists without order, leftovers of older versions too: RETIRED, OLDER)? Any other difference is the user's, an allow rule of ALLOW that
 * `right` no longer has too (an update never adds one unasked). A RETIRED rule only `left` has is an older update's removal,
 * trickster's too; one only `right` has is the user's. Unreadable: no. */
function onlyTrickster(left, right) {
  const full = (text, gone = []) => {
    const { next } = withTrickster(JSON.parse(text.trimStart()), "stable", [...ALLOW, ...OLDER]);
    next.permissions.deny = next.permissions.deny.filter((rule) => !gone.includes(rule));
    for (const list of ["allow", "ask", "deny"]) next.permissions[list] = [...(next.permissions[list] ?? [])].sort();
    return next;
  };
  const rules = (text, list) => JSON.parse(text.trimStart()).permissions?.[list] ?? [];
  const allows = (text) => rules(text, "allow");
  const gone = () => RETIRED.filter((rule) => !rules(right, "deny").includes(rule));
  try { return isDeepStrictEqual(full(left, gone()), full(right)) && ![...ALLOW, ...OLDER].some((rule) => allows(left).includes(rule) && !allows(right).includes(rule)); } catch { return false; }
}

/** `next` (parsed settings) with trickster's entries and rules put in; pure, throws on a malformed shape */
function withTrickster(next, channel, allow) {
  if (!object(next)) throw new Error(`${SETTINGS} must be an object`);
  for (const key of ["extraKnownMarketplaces", "enabledPlugins"]) {
    if (Object.hasOwn(next, key) && !object(next[key])) throw new Error(`${SETTINGS}: ${key} must be an object`);
  }
  const markets = next.extraKnownMarketplaces || {};
  const current = markets.trickster || {};
  if (!object(current) || (Object.hasOwn(current, "source") && !object(current.source))) {
    throw new Error(`${SETTINGS}: extraKnownMarketplaces.trickster and its source must be objects`);
  }
  next.extraKnownMarketplaces = { ...markets, trickster: { ...current,
    source: { source: "github", repo: `${OWNER}/trickster`, ref: channel === "dev" ? "main" : "stable", sparsePaths: [...FOLDERS] }, // a branch, never a version: no update changes this file
  } };
  next.enabledPlugins = { ...next.enabledPlugins, "trickster@trickster": true };
  // Claude Code's Allow prompt proves consent for approve, setup and profile choices, even with an allowlist.
  if (Object.hasOwn(next, "permissions") && !object(next.permissions)) throw new Error(`${SETTINGS}: permissions must be an object`);
  const ask = next.permissions?.ask ?? [];
  const deny = next.permissions?.deny ?? [];
  const allowed = next.permissions?.allow ?? [];
  if (!Array.isArray(ask) || !Array.isArray(deny) || !Array.isArray(allowed)) throw new Error(`${SETTINGS}: permissions.allow, permissions.ask and permissions.deny must be lists`);
  const unallowed = ALLOW.filter((rule) => !allowed.includes(rule));
  const add = allow.filter((rule) => unallowed.includes(rule) || (OLDER.includes(rule) && !allowed.includes(rule)));
  next.permissions = { ...next.permissions, ...(add.length ? { allow: [...allowed, ...add] } : {}), ask: [...ask, ...ASK.filter((rule) => !ask.includes(rule))], deny: [...deny, ...DENY.filter((rule) => !deny.includes(rule))] };
  // Every update prepares settings, even at the same pin. All repairs and additions share one atomic write.
  for (const step of REPAIRS) if (step.settings) next = step.settings(next);
  return { next, unallowed, add, ask, deny };
}

/** doctor's hint (#383): the rules of ALLOW not yet allowed, read only; malformed settings are named, never thrown */
function allowHint(top) {
  let missing;
  try { missing = prepareSettings(top).unallowed; } catch (error) {
    return [`hint: trickster's allow list not checked: ${String(error.message).replace(/\s+/g, " ")}`];
  }
  return missing.length ? [`hint: not allowed yet in ${SETTINGS}: ${missing.join(", ")}; on the owner's yes run: trickster setup --allow`] : [];
}

module.exports = { onlyTrickster, prepareSettings, allowHint, SETTINGS, ASK, DENY, ALLOW, OLDER };
