// Starting a night (#1072, docs/specs/night-run.md values 1-2): Away on profile `night`, ending at the typed time else the knob
// `work.profiles.night.until`, the owner's answers stored with that end (auto merge on|off, the weekly cap) so they lapse with it.
// The callers prove the owner: `trickster work` (an Allow tap, never a subagent) and the owner's chat phrase.
const WM = require("./workflow-mode");
const Switches = require("./switches");

const clock = (at) => `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;

/** Away on, profile night. `time`: HH:MM typed; none keeps a night already on, else the knob. `autoMerge` "on"|"off" and `cap` (percent) are the start's answers. → { ends: Date } */
function startNight(root, config, { time, autoMerge, cap } = {}) {
  const on = WM.currentMode(root, config) === "Away";
  const end = time ? WM.nextMorning(time) : on && WM.profileName(root, config) === "night" && WM.awayEndsAt(root) || WM.nextMorning(config.work.profiles.night.until);
  WM.setProfile(root, "night");
  if (on) WM.tuneAway(root, { until: end }); else WM.startAway(root, { until: end });
  return answer(root, { ends: end, night: true, autoMerge, cap });
}

/** The answers of a start, bound to the Away's end `ends`: the auto merge entry, the night run entry (a night only), the cap record */
function answer(root, { ends, night, autoMerge, cap }) {
  const until = ends.toISOString();
  if (night) Switches.setAnswer(root, { name: "nightRun", value: clock(ends), until });
  if (autoMerge) Switches.setAnswer(root, { name: "autoMerge", value: autoMerge, until });
  if (cap) WM.tuneAway(root, { cap });
  return { ends };
}

module.exports = { startNight, answer, clock };
