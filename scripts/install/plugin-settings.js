// Project plugin declarations (spec Flow 1, 7): the plugin pin, the ask rule for trickster approve, the deny rules for
// approvals.json. Preserve project settings; one atomic write after the OK on /trickster:setup's summary.
const fs = require("node:fs");
const path = require("node:path");
const { OWNER } = require("../../hooks/pinned");
const { writeJson } = require("../lib/artifacts");
const { REPAIRS } = require("../lib/migrations");
const VERSION = require("../../package.json").version;
const SETTINGS = ".claude/settings.json";
const ASK = ["Bash(trickster approve:*)", "Bash(trickster.cmd approve:*)", "PowerShell(trickster approve:*)", "PowerShell(trickster.cmd approve:*)",
  "Bash(node *trickster* approve*)", "PowerShell(node *trickster* approve*)"]; // the CLI through node
// An agent never writes the approvals itself (Claude's file tools; hook git-flags guards shell write targets).
// Edit(...) covers every file-writing tool; Claude Code never matches a Write(...) rule (REPAIRS removes the old one).
const DENY = ["Edit(**/trickster/approvals.json)"];
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** Prepare without writing: malformed settings must never be replaced by defaults. On channel "dev" the marketplace
 * has no ref (docs/specs/dev-pin.md): the plugin follows the dev tags, no pin PR moves it. */
function prepareSettings(top, version = VERSION, channel = "release") {
  const file = path.join(top, SETTINGS);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  let next;
  try { next = text === null ? {} : JSON.parse(text.trimStart()); } catch (error) {
    throw new Error(`${SETTINGS} is not valid JSON (${error.message}); fix it before installing trickster`);
  }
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
    source: { source: "github", repo: `${OWNER}/trickster`, ...(channel === "dev" ? {} : { ref: `v${version}` }) },
  } };
  next.enabledPlugins = { ...next.enabledPlugins, "trickster@trickster": true };
  // Claude Code asks the owner before every `trickster approve`, also in auto mode or with an allowlist (#42)
  if (Object.hasOwn(next, "permissions") && !object(next.permissions)) throw new Error(`${SETTINGS}: permissions must be an object`);
  const ask = next.permissions?.ask ?? [];
  const deny = next.permissions?.deny ?? [];
  if (!Array.isArray(ask) || !Array.isArray(deny)) throw new Error(`${SETTINGS}: permissions.ask and permissions.deny must be lists`);
  next.permissions = { ...next.permissions, ask: [...ask, ...ASK.filter((rule) => !ask.includes(rule))], deny: [...deny, ...DENY.filter((rule) => !deny.includes(rule))] };
  // Every update prepares settings, even at the same pin. All repairs and additions share one atomic write.
  const had = next.permissions.deny;
  for (const step of REPAIRS) if (step.settings) next = step.settings(next);
  const save = () => {
    if (text === null || JSON.stringify(JSON.parse(text.trimStart())) !== JSON.stringify(next)) writeJson(file, next);
  };
  save.removed = had.filter((rule) => !next.permissions.deny.includes(rule)); // the deny rules the repairs took out
  return save;
}

module.exports = { prepareSettings, SETTINGS, ASK, DENY };
