// Drafts are observable work, never a shipped fact. These readers do not change a PR or a story.
function forStory(item, view = {}) {
  if (!item) return null;
  const entry = Object.entries(view.prs || {}).find(([number, pr]) => pr.state === "OPEN" && pr.draft &&
    (String(number) === String(item.link?.pr) || (item.link?.branch && pr.branch === item.link.branch)));
  return entry ? { number: Number(entry[0]), ...entry[1] } : null;
}

function leftovers(items, prs, repo) {
  return prs.filter((pr) => pr.state === "OPEN" && pr.isDraft && !pr.isCrossRepository).flatMap((pr) => {
    const item = items.find((one) => one.link?.branch === pr.headRefName || one.link?.pr === pr.number);
    if (!item || !(item.hold || item.stage === "hold" || ["dropped", "drop", "wont-do", "parked"].includes(item.resolution?.kind))) return [];
    return [`#${item.id}: draft PR #${pr.number} left open; close it: gh pr close ${pr.number} --repo ${repo}`];
  });
}

module.exports = { forStory, leftovers };
