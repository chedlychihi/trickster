// Card validation reads every selected copy independently. Unlike legacy start gates, errors refuse the card.
const Ready = require("./spec-ready");
const { ask } = require("./reason-list");

function reasons(store, item, { route, err, readOnly }) {
  if (route === "tiny" || !require("./cards").needsTests(item, store.config)) return [];
  const sources = Ready.findSpecs(store, item);
  // a side spec is not judged: out before each file is asked alone, else it answers "no spec found"
  sources.specs = new Map([...sources.specs].filter(([, one]) => !Ready.SIDE.test(one.text)));
  const grandfather = [...sources.specs.values()].every((one) => !Ready.critiqueOf(one.text));
  const check = (selected) => {
    const { line, stale, warnings = [] } = Ready.assess(store, item, { route, sources: selected, strict: true, grandfather, readOnly });
    warnings.forEach((one) => err(`warning: ${one}`));
    if (line && Ready.modeOf(store, stale ? "staleSpecs" : "specReady") === "warn") { err(`warning: ${line}`); return null; }
    return line;
  };
  if (!sources.specs.size) return check(sources);
  const problems = [...sources.specs].flatMap(([file, source]) => ask(`spec ${file}`, () => {
    const line = check({ ...sources, specs: new Map([[file, source]]) });
    return line && sources.specs.size > 1 ? `${file}: ${line}` : line;
  }));
  if (sources.found.note) problems.push(`specs could not be read: ${sources.found.note}`);
  return problems;
}

module.exports = { reasons };
