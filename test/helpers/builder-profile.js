// The work profile of a gating project (test/helpers/review-gate.js): `builderCheck` committed on the base beside `prGate.ci`
// (`new` and `none` count only on github; #973, #997), and a patch of story #1 in the state folder.
const fs = require("node:fs");
const path = require("node:path");

function onBase(p, builderCheck, ci = "github", name = "normal") {
  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, prGate: { ...config.prGate, ci, requiredChecks: ["check (ubuntu-latest)"] }, work: { default: name, profiles: { [name]: { builderCheck } } } }, null, 2));
  p.git("add", "trickster.config.json"); p.git("commit", "-qm", "profile");
  if (p.git("remote").trim()) p.git("push", "-q", "origin", "HEAD:main");
}

/** story #1's stored item changed by `change(item)` (a route, no link) */
function patchItem(p, change) {
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  change(list.items.find((one) => one.id === 1));
  fs.writeFileSync(file, JSON.stringify(list));
}

module.exports = { onBase, patchItem };
