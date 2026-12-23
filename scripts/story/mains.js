// Main stories are explicit themes. Caps count work in flight (Tests, Build, Checks), never planned stories (#313 part 5).
const { MAX_TITLE, clean, refused } = require("./text");
const { event } = require("./management");
/** A story with work of its own, its own first part (story-pipeline R2): a branch, a PR or an agreed spec (`specOwn`, set on read) */
const ownWork = (item) => Boolean(item.link?.branch || item.link?.pr || item.specOwn);
/** A main story that only groups; one with work of its own, or a picked feature with no sub-story (`leaf`, set on read), is worked like any story */
const theme = (item) => item.level === "main" && !item.leaf && !ownWork(item);
/** A sub-story that counts as a part: no Inbox find, none dropped (wont-do, duplicate, moved) */
const part = (item) => !item.inbox && !(item.resolution && !["done", "answered"].includes(item.resolution.kind));
const active = (item) => item.level === "main" && item.stage !== "done";
const openFor = (list, id) => list.items.filter((item) => item.parent === Number(id) && !["done", "inbox"].includes(item.stage));
const { IN_FLIGHT } = require("./stages");
/** The stories in flight (under main `id`, or all of them), `except` left out */
const inFlight = (list, id, except) => list.items.filter((item) => !theme(item) && (IN_FLIGHT.includes(item.stage) || item.agent) && item.stage !== "done" && item.id !== except && (id === undefined || item.parent === Number(id)));
const capOf = (config, key) => config?.stories?.caps?.[key] ?? { inFlightPerMain: 2 }[key];

/** The overall cap of stories in flight (#813 value 13): { cap, profile, knob } from, first that applies, (a) the active profile's `stories` set in
 * the config, (b) for normal only an explicit `stories.caps.inFlight`, (c) the profile's built-in value; read at every start, never cached */
function storyCap(config, root) {
  const WM = require("../lib/workflow-mode");
  const work = config?.work || require("../lib/config").withDefaults({}).work;
  const name = root ? WM.profileName(root, { work }) : work.default;
  const knob = `work.profiles.${name}.stories`;
  const legacy = config?.stories?.caps?.inFlight;
  if (name === "normal" && legacy !== undefined && !work.storiesSet?.includes("normal")) return { cap: legacy, profile: name, knob: "stories.caps.inFlight" };
  return { cap: work.profiles[name].stories, profile: name, knob };
}

/** The cap a start of `item` would break: { cap, reason } naming inFlightPerMain or inFlight and the stories in flight, else null (a story already in flight is no new start) */
function heldBy(list, item, config, root) {
  if (!item || IN_FLIGHT.includes(item.stage) || theme(item)) return null;
  const ids = (stories) => stories.map((one) => `#${one.id}`).join(", ");
  // #973: a story whose diff is short holds no start; git is asked only when a cap is full
  const short = (one) => one.link?.branch && require("../checks/short-path").pathOf(root, { config }, one.link.branch).path === "short";
  const counted = (stories, cap) => (!root || stories.length < cap ? stories : stories.filter((one) => !short(one)));
  const mine = item.parent ? counted(inFlight(list, item.parent, item.id), capOf(config, "inFlightPerMain")) : [];
  if (item.parent && mine.length >= capOf(config, "inFlightPerMain")) return { cap: "inFlightPerMain", reason: `#${item.parent}: ${mine.length}/${capOf(config, "inFlightPerMain")} in flight (${ids(mine)})` };
  const { cap, profile, knob } = storyCap(config, root), all = counted(inFlight(list, undefined, item.id), cap);
  return all.length >= cap ? { cap: "inFlight", knob, reason: `${all.length}/${cap} in flight (${ids(all)}; profile ${profile}: ${knob})` } : null;
}

function findMain(list, id) {
  const found = require("./stories").find(list, id);
  if (found.error) return found;
  return active(found.item) ? found : refused(400, `#${found.item.id} is not an active main story`);
}

function mainStory(list, verb, args, { config = {}, by = "you", now } = {}) {
  const S = require("./stories");
  if (verb === "add") {
    const added = S.addStory(list, { title: args[0] }, { by: "you", now, config });
    if (added.error) return added;
    return event(added.list, added.item, "main-added", { title: added.item.title }, { by, now });
  }
  if (!["rename", "merge", "retire"].includes(verb)) return refused(400, "Usage: story main add | rename | merge | retire");
  const found = findMain(list, args[0]);
  if (found.error) return found;
  if (verb === "rename") {
    const title = clean(args[1]);
    if (!title || title.length > MAX_TITLE) return refused(400, `A main story name needs text, at most ${MAX_TITLE} characters`);
    return event(list, found.item, "main-renamed", { title }, { by, now });
  }
  if (verb === "merge") {
    const into = findMain(list, args[1]);
    if (into.error) return into;
    if (into.item.id === found.item.id) return refused(400, "A main story can't merge into itself");
    return event(list, found.item, "main-merged", { into: into.item.id }, { by, now });
  }
  const open = list.items.filter((item) => item.parent === found.item.id && item.stage !== "done");
  const lines = require("./links").openMainLines(list, found.item);
  if (lines.length) return refused(409, `#${found.item.id} has open Done-when lines: ${lines.join("; ")}`);
  if (open.length) return refused(409, `Move the open stories first: ${open.map((item) => `#${item.id}`).join(", ")}`);
  return event(list, found.item, "main-retired", {}, { by, now });
}

module.exports = { active, ownWork, theme, part, openFor, inFlight, capOf, storyCap, heldBy, findMain, mainStory };
