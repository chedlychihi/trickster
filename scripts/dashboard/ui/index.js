// The Board components (#406): one export point. chip and button each have a TONES list, so the index names them CHIP_TONES and BUTTON_TONES.
const { chip, pill, TONES: CHIP_TONES } = require("./chip");
const { button, KINDS, TONES: BUTTON_TONES } = require("./button");
module.exports = { ...require("./dot"), ...require("./id-pill"), ...require("./pr-link"), chip, pill, CHIP_TONES, button, KINDS, BUTTON_TONES };
