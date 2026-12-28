// #1208 (docs/specs/refuse-early.md value 1): everything that stops a builder or test-writer, said at once, by the Agent
// hook and by `trickster story can-start`, which writes nothing and takes no place (the hook still decides). A gate that
// handles its own error keeps its answer; an error no gate handles is a reason. A recovering agent skips what it skips today.
// Tests: test/story/start-list.test.js.
const path = require("node:path");

const LISTED = ["builder", "test-writer"];
const GATED = [...LISTED, "codex"];
const SPEC_ROLES = ["spec-writer", "spec-reviewer"];

/** One reason as it is; several under one head line */
const { listText, ask } = require("../story/reason-list");

/** The story's own gates → { reasons, held: the in-flight cap alone refuses }. A Codex job is told the first only */
function storyReasons(ctx, role, story, mark = () => {}, { recovering = false } = {}) {
  // #689: unchecked points hold a first start; the spec-reviewer is asked this and nothing else
  const points = () => (recovering ? [] : ask("points", () => require("../story/points").pointsRefusal(ctx.store, story)));
  // #1406: a spec draft waits for the owner's first round; unattended, a build does too
  const first = () => {
    const spec = SPEC_ROLES.includes(role);
    if (recovering || !(spec || GATED.includes(role))) return [];
    return ask("first round", () => {
      const night = require("../story/round-cap").unattendedSince(ctx.root, ctx.store.config) !== null;
      return spec || night ? require("../story/spec-ready").firstRound(ctx.store, story, { night }) : null;
    });
  };
  if (!GATED.includes(role)) return { reasons: [...first(), ...(role === "spec-reviewer" ? points() : [])], held: false };
  const Cards = require("../story/cards");
  const reasons = recovering ? [] : [...first(), ...ask("round cap", () => require("../story/round-cap").startRefusal(story)), ...ask("line", () => Cards.batchRefusal(ctx.store, story)), ...points()];
  reasons.push(...ask("card", () => Cards.gateReasons(ctx.store, story, { for: role })));
  mark("card gate");
  let held = false;
  if (LISTED.includes(role)) {
    const capped = ask("in-flight cap", () => {
      const by = require("../story/one-list").heldBy(ctx.store.read(), story, ctx.store.config, ctx.root);
      held = Boolean(by) && !reasons.length;
      return by ? `#${story.id} is held by ${by.cap} (${by.reason}): finish one in flight first, or raise ${by.knob || `stories.caps.${by.cap}`} in trickster.config.json` : null;
    });
    reasons.push(...capped);
  }
  mark("in-flight caps");
  return { reasons: role === "codex" ? reasons.slice(0, 1) : reasons, held };
}

/** `story can-start <id> --as <role> [--model <m>] [--effort <e>] [--stronger]`: exit 0 it can start, 1 the hook's list */
function canStart(rest, { store, out, err }) {
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const role = option("--as");
  // every role that needs a story is asked, a project's own reviewers too (#1273 value 6); Codex has its own check
  const config = require("../lib/own-gates").configFor(store.root, store.config, role || "builder");
  const roles = require("../lib/own-agents").gatedRoles(config).filter((one) => one !== "codex");
  if (!roles.includes(role)) { err(`Usage: trickster story can-start <id> --as ${roles.join("|")} [--model <m>] [--effort <e>] [--stronger]`); return 1; }
  const ref = require("../story/clone").parseRef(String(rest[0] ?? "").replace(/^#/, ""));
  const found = !ref || (ref.clone && ref.clone !== store.clone()) ? { error: `A story is this clone's number, not "${rest[0] ?? ""}"` } : require("../story/stories").find(store.read(), String(ref.id));
  if (found.error) { err(found.error); return 1; }
  const story = found.item;
  const ctx = { root: store.root, store, now: Date.now(), agentsFile: path.join(store.dir, "agents-active.json") };
  const prompt = [story.route?.path === "tiny" ? "Route: tiny" : "", rest.includes("--stronger") ? "Stronger: asked" : ""].join("\n");
  const entry = require("./agents-status-lib").entryFor(role, story, new Date(ctx.now).toISOString());
  const slots = require("./agent-slots").wouldTake(ctx, { model: option("--model"), effort: option("--effort"), prompt }, entry);
  const gate = ask("review", () => require("./review-gate").atStart({ ...ctx, asking: true }, { role, story, prompt })?.refused || null);
  const reasons = [...storyReasons(ctx, role, story).reasons, ...gate, ...slots.reasons];
  if (!reasons.length) { out("can start (not checked: Away, the brief)"); return 0; }
  out(listText(role, story.id, reasons));
  return 1;
}

/** A refused start's whole list: the story's reasons with the place, model and effort → { why, held: the cap alone } */
function refused(ctx, role, story, args, entry, gate) {
  const more = LISTED.includes(role) ? require("./agent-slots").wouldTake(ctx, args, entry).reasons : [];
  return { why: more.length ? listText(role, story.id, [...gate.reasons, ...more]) : gate.why, held: gate.held && !more.length };
}

module.exports = { refused, LISTED, listText, storyReasons, canStart };
