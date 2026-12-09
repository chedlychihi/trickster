// The Board components (#406): one export point. chip, button, menu, section and row each have lists of their own, so the index names them CHIP_TONES, BUTTON_TONES, MENU_LOOKS, SECTION_LOOKS, ROW_LOOKS and ROW_TONES.
const { chip, pill, TONES: CHIP_TONES } = require("./chip");
const { button, KINDS, TONES: BUTTON_TONES } = require("./button");
const { fold } = require("./fold");
const { menu, LOOKS: MENU_LOOKS } = require("./menu");
const { section, LOOKS: SECTION_LOOKS } = require("./section");
const { row, raw, LOOKS: ROW_LOOKS, TONES: ROW_TONES } = require("./row");
module.exports = { ...require("./dot"), ...require("./id-pill"), ...require("./pr-link"), chip, pill, CHIP_TONES, button, KINDS, BUTTON_TONES, fold, menu, MENU_LOOKS, section, SECTION_LOOKS, row, raw, ROW_LOOKS, ROW_TONES };

// part 10: the modal shell and the inline form
Object.assign(module.exports, require("./dialog"), require("./form"));

// part 9: the stage row's column and the stage graph
const { stageGraph, LOOKS: GRAPH_LOOKS } = require("./stage-graph");
Object.assign(module.exports, require("./column"), { stageGraph, GRAPH_LOOKS });
