// #1328 (docs/specs/auto-look.md value 13): the tips about a switch, one row each. A tip is printed at its moment to the main
// conversation, once: only while the switch is off, was never set and was not offered. The `offered` fact is the only memory.
// Tests: test/unit/offers.test.js.
const Switches = require("./switches");
const { readFacts, appendFact } = require("../story/facts");

// count: how many stories must have a fact of every kind in `kinds`
const TIPS = {
  autoLook: {
    count: 2, kinds: ["look-asked", "spec-agreed"],
    when: (store) => store.config.ui?.lookStep && require("../ship/design-gate").on(store.root, store.config),
    text: 'Tip: type "auto look on" and screen work that was checked against the drawing you agreed is added without waiting for your Look OK; you get the pictures afterwards. Screens without a drawing still ask.',
  },
  autoMerge: {
    count: 2, kinds: ["merged"],
    text: 'Tip: type "auto merge on" and checked, reviewed work is added to the main version without asking you. Risky work still waits for you.',
  },
};

/** Prints the tip of switch `name` when it is due; `agent`: the calling agent, which gets none. Never fails its command */
function offer(store, name, agent = null, out = console.log) {
  try {
    const tip = TIPS[name];
    if (agent || Switches.get(store.root, name).value !== "off" || (tip.when && !tip.when(store))) return;
    const { facts } = readFacts(store.factsFile);
    if (facts.some((one) => (one.kind === "switch-set" && one.data?.name === name) || (one.kind === "offered" && one.data?.switch === name))) return;
    const [first, ...more] = tip.kinds.map((kind) => new Set(facts.filter((one) => one.kind === kind && one.story).map((one) => String(one.story))));
    if ([...first].filter((story) => more.every((set) => set.has(story))).length < tip.count) return;
    appendFact(store.factsFile, { kind: "offered", story: null, by: "tool", data: { switch: name } }, store.now());
    out(tip.text);
  } catch (error) { console.error(`note: no tip for ${name}: ${error.message}`); } // a tip is never worth a failed command
}

module.exports = { offer };
