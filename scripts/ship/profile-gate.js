// The profile a gate works out and prints (#677 P5, P9): the base's definitions
// (never the branch's), a 5 second limit on reading them, one `profile:` line. merge works it out in `ready`.
const { baseGate } = require("./context");
const { linkedStory } = require("./story");
const { profileAt } = require("../lib/profile");
const { loadBaseConfig } = require("../lib/config-base");
const { systemsFor } = require("../lib/ci-systems");

/** `profile: strict (forced: scripts/hooks/x.js) · local affected · CI linux, windows · review risky · proof ci · parallel on` */
const lineOf = ({ name, why, knobs, proof, parallel }, pr) =>
  `profile: ${name} (${why}) · local ${knobs.local} · CI ${(knobs.ci.runs.length && (pr || knobs.ci.runs).join(", ")) || "off"} · review ${knobs.review} · proof ${proof} · parallel ${parallel ? "on" : "off"}`;

/** check --light and ship: the branch's own diff (`files()` may throw: unread), the base's config (null when unread, offline included).
 * `github`: the base's route (an unread base is not GitHub, so nothing is narrowed) */
function printAt(ctx, { base, story: id, files }) {
  let config = null, list = null;
  // no base given (check): its name comes from the base loader, never the checkout's config, which could point at a GitHub-route branch
  try { config = baseGate(ctx.root, base || loadBaseConfig(ctx.root).branches.base, { timeout: 5000 }).config; } catch { config = null; /* unread base: strict from the code's defaults */ }
  try { list = files(); } catch { list = null; /* unread diff: strict */ }
  const { story } = linkedStory(ctx.root, ctx.config, { id, branch: ctx.branch });
  const profile = profileAt(ctx, { config, story, files: list, settings: require("./settings-diff").ofWork(ctx.root, base || config?.branches.base) });
  // shortcut: the config's systems of `pr`, not GitHub's variable (this line is printed offline too); `trickster profile` reads it
  console.log(lineOf(profile, config?.prGate.ci === "github" ? systemsFor({ config, check: "pr" }).systems : null));
  return { ...profile, github: config?.prGate.ci === "github" };
}

module.exports = { lineOf, printAt };
