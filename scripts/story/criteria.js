// Story criteria (#855): optional fields, equal aim weights, and one shared gain-per-minute score.
const { refused } = require("./text");
const SIZES = ["S", "M", "L"];
const AIMS = ["ship", "build", "early", "cheap"];
const GAINS = ["small", "medium", "large"];
const AIM_WEIGHTS = { ship: 1, build: 1, early: 1, cheap: 1 };
const GAIN_WEIGHTS = { small: 1, medium: 3, large: 6 };
const FIELDS = { size: SIZES, aim: AIMS, gain: GAINS };

/** Pure: the criteria put on an item's copy, or a refusal before anything is saved. */
function applyFields(item, fields) {
  for (const [key, values] of Object.entries(FIELDS)) {
    if (!(key in fields)) continue;
    if (fields[key] === "none") delete item[key];
    else if (values.includes(fields[key])) item[key] = fields[key];
    else return refused(400, `A ${key} is one of: ${values.join(", ")} (or none)`);
  }
  return null;
}

/** Pure: gain for effort, null without a known gain; estimates below ten minutes count as ten. */
const score = (item, minutes) => Object.hasOwn(GAIN_WEIGHTS, item.gain)
  ? GAIN_WEIGHTS[item.gain] * (Object.hasOwn(AIM_WEIGHTS, item.aim) ? AIM_WEIGHTS[item.aim] : 1) / Math.max(10, minutes) : null;

module.exports = { SIZES, AIMS, GAINS, AIM_WEIGHTS, GAIN_WEIGHTS, FIELDS, applyFields, score };
