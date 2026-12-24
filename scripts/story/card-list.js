// #1273 values 2 and 3: collect every independent check before a save or a branch is made.
const Cards = require("./cards");
const Route = require("./route");
const { ask, listText } = require("./reason-list");

function missing(text, config, who) {
  const result = Cards.check(text, config, { for: who });
  return result.ok ? null : `Card is missing: ${result.missing.join(", ")}${result.refusal ? `\n${result.refusal}` : ""}`;
}

function collect(store, item, text, { who = "either", flag, brief = false, cwd = store.root, env, err, readOnly = false }) {
  const reasons = [], add = (name, check) => reasons.push(...ask(name, check));
  let route = item.route || { path: brief ? "normal" : "risky" }, comparison = {}, saved;
  add("saved card", () => {
    saved = Cards.readCard(store.dir, item.id);
    if (brief) { text = saved?.text; who = saved?.for || "builder"; }
  });
  if (text !== undefined && !brief) add("route", () => {
    const chosen = Route.chooseRoute(item, text, { config: store.config, root: store.root, flag, savedAt: saved?.at });
    route = chosen.route || (flag ? { path: flag } : item.route?.by === "owner" ? item.route : Route.routeOf(text, store.config, store.root));
    return chosen.error ? `Card refused: ${chosen.error}` : null;
  });
  if (route.path === "tiny" && who === "codex") reasons.push(`Card refused: #${item.id} is on the tiny route: its builder writes the test; save it --for builder, or --route normal for Codex`);
  if (route.path === "tiny" && who === "either") who = "builder";
  add("design probe", () => require("./design-probe").cardRefusal(store, item, { route: route.path, all: true, warn: (line) => err(`warning: ${line}`) }));
  const specs = ask("spec", () => require("./card-spec-reasons").reasons(store, item, { route: route.path, err, readOnly }));
  for (const line of specs) {
    const duplicate = /no spec found/.test(line) ? reasons.findIndex((one) => /no spec found/.test(one)) : -1;
    if (duplicate >= 0) reasons[duplicate] += `\n${line}`;
    else reasons.push(line);
  }
  add("tests", () => Cards.testsRefusal(store, item, route.path, who));
  if (text !== undefined) {
    if (who === "codex") add("Codex", () => require("../codex/kinds").refusal(item.id, text, store.config, store.root));
    add("card rows", () => missing(text, store.config, who));
    if (brief) {
      add("card", () => { const old = Cards.unreadable(text); return old ? `#${item.id}'s card can't be read (${old}): save it again in the new shape (trickster story card save <id> <card.md>)` : null; });
      add("target comparison", () => { comparison = Cards.targetComparison(text, cwd, store.config, item.id); return comparison.reason; });
    }
  } else reasons.push(`No job card on story #${item.id}: trickster story card save ${item.id} <card.md>`);
  return { reasons, route, who, comparison, text };
}

/** The clashing files as reasons; the caller holds the start lock while it saves on them */
function clashes(store, id, text, { env, err }) {
  return ask("clashing files", () => {
    const check = require("./overlap").startCheck(store, id, text === undefined ? [] : Cards.filesOf(text), { env, readOnly: true });
    check.warn.forEach(err);
    const lines = [];
    for (const line of check.refuse) {
      if (line.startsWith("or fold ") && lines.length) lines[lines.length - 1] += `\n${line}`;
      else lines.push(line);
    }
    return lines;
  });
}

module.exports = { collect, clashes, missing, listText };
