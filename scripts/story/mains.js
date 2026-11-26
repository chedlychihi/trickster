// Main stories are explicit themes. New work beyond a theme's cap waits in the Inbox.
const { MAX_TITLE, clean, refused } = require("./text");
const { event } = require("./management");
const active = (item) => item.level === "main" && item.stage !== "done";
const openFor = (list, id) => list.items.filter((item) => item.parent === Number(id) && !["done", "inbox"].includes(item.stage));

function queueFor(list, fields, config = {}) {
  const parent = list.items.find((item) => item.id === Number(String(fields.parent).replace(/^#/, "")));
  const cap = config.stories?.caps?.openPerMain ?? 5;
  return active(parent || {}) && openFor(list, parent.id).length >= cap && fields.stage !== "inbox" ? `#${parent.id}: ${cap}/${cap} open; queued in the Inbox` : null;
}

function findMain(list, id) {
  const found = require("./stories").find(list, id);
  if (found.error) return found;
  return active(found.item) ? found : refused(400, `#${found.item.id} is not an active main story`);
}

function mainStory(list, verb, args, { config = {}, by = "you", now } = {}) {
  const S = require("./stories");
  if (verb === "add") {
    const cap = config.stories?.caps?.mains ?? 7;
    if (list.items.filter(active).length >= cap) return refused(409, `${cap}/${cap} main stories: merge or retire one first`);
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
    const cap = config.stories?.caps?.openPerMain ?? 5;
    if (openFor(list, found.item.id).length + openFor(list, into.item.id).length > cap) return refused(409, `#${into.item.id}: the merge would exceed ${cap}/${cap} open; move its stories first`);
    return event(list, found.item, "main-merged", { into: into.item.id }, { by, now });
  }
  const open = list.items.filter((item) => item.parent === found.item.id && item.stage !== "done");
  if (open.length) return refused(409, `Move the open stories first: ${open.map((item) => `#${item.id}`).join(", ")}`);
  return event(list, found.item, "main-retired", {}, { by, now });
}

module.exports = { active, openFor, queueFor, findMain, mainStory };
