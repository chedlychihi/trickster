// Column placement is shared by the new Board and its needs list. It draws no markup.
const { waitingIn } = require("./registry");
const { hasSpecStage } = require("../story/stages");

const prListed = (pr, prs) => Boolean(pr) && Array.isArray(prs) && prs.some((one) => !one.draft && String(one.number) === String(pr));
const mergedByPr = (item, prs) => ["spec", "tests", "building", "checks"].includes(item.stage) && prListed(item.link?.pr, prs);
const columnOf = (item, stages, kinds = new Map(), prs = null, extra = []) => waitingIn(item, stages, kinds.get(item.id))?.id || (item.agreed && item.stage !== "inbox" && hasSpecStage(item.kind, extra) ? "spec" : item.stage === "hold" ? null : mergedByPr(item, prs) ? "merge" : item.stage);

module.exports = { columnOf, mergedByPr, prListed };
