// Project plugin declarations (spec Flow 1, 7). Preserve project settings; one atomic write after init's typed OK.
const fs = require("node:fs");
const path = require("node:path");
const { OWNER } = require("../../hooks/pinned");
const { writeJson } = require("../lib/artifacts");
const VERSION = require("../../package.json").version;
const SETTINGS = ".claude/settings.json";
const ASK = ["Bash(trickster approve:*)", "Bash(trickster.cmd approve:*)", "PowerShell(trickster approve:*)", "PowerShell(trickster.cmd approve:*)"];
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** Prepare without writing: malformed settings must never be replaced by defaults. */
function prepareSettings(top) {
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
    source: { source: "github", repo: `${OWNER}/trickster`, ref: `v${VERSION}` },
  } };
  next.enabledPlugins = { ...next.enabledPlugins, "trickster@trickster": true };
  // Claude Code asks the owner before every `trickster approve`, also in auto mode or with an allowlist (#42)
  if (Object.hasOwn(next, "permissions") && !object(next.permissions)) throw new Error(`${SETTINGS}: permissions must be an object`);
  const ask = next.permissions?.ask ?? [];
  if (!Array.isArray(ask)) throw new Error(`${SETTINGS}: permissions.ask must be a list`);
  next.permissions = { ...next.permissions, ask: [...ask, ...ASK.filter((rule) => !ask.includes(rule))] };
  return () => {
    if (text === null || JSON.stringify(JSON.parse(text.trimStart())) !== JSON.stringify(next)) writeJson(file, next);
  };
}

module.exports = { prepareSettings, SETTINGS, ASK };
