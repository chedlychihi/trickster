// The story check: the open story a running check belongs to (its branch, its PR, or the ref in its branch name),
// so a local check, a lane run or the dashboard names "#id" while it runs (`trickster story of --branch <b> [--pr n]`).
// Tests: test/story/phase3-stories.test.js.
const { refIn } = require("./clone");

/** The open story of a run { branch, pr }: its link's branch, then its PR, then the ref its branch carries; else null */
function storyFor(items, { branch, pr } = {}, clone = null) {
  const open = (items || []).filter((item) => item.stage !== "done");
  const ref = refIn({ branch });
  return (branch && open.find((item) => item.link?.branch === branch))
    || (Number.isInteger(Number(pr)) && pr !== undefined && pr !== null && open.find((item) => item.link?.pr === Number(pr)))
    || (ref && ref.clone === clone ? open.find((item) => item.id === ref.id) : null) // a clone with no letter owns no lettered ref
    || null;
}

module.exports = { storyFor };
