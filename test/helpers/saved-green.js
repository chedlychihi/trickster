// Save real content from a PR's checkout, preserving the fixture's original branch or detached head.
const { gitIn } = require("./project");
const { loadConfig } = require("../../scripts/lib/config");
const { allLanes } = require("../../scripts/lanes/plan");
const { expandLane } = require("../../scripts/lanes/globs");
const Status = require("../../scripts/ship/status");
function savedGreen(p, head, names) {
  const back = gitIn(p.wt, "branch", "--show-current").trim() || gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "checkout", "-q", "--detach", head);
  try {
    const config = loadConfig(p.wt);
    return Status.save({ trust: p.trust, config }, head, allLanes(config).filter((lane) => names.includes(lane.name)).map((lane) => expandLane(p.wt, lane)), { root: p.wt });
  } finally { gitIn(p.wt, "checkout", "-q", back); }
}
module.exports = { savedGreen };
