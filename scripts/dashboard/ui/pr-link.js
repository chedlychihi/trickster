// The PR link component (#406 part 4): the PR chip with one dot, GitHub CI first, else the local check, else "No check yet".
const { esc, icon: drawIcon, githubPrUrl } = require("../html");
const { isRunning, resultOf } = require("../run-rows");
const { dot } = require("./dot");

const CI_STATUSES = Object.freeze({ success: "green", failure: "red", pending: "amber" });

function prLink({ pr, repo, ci, check, short = false, now, icon = false, sprite } = {}) {
  let status = "faint", title = "No check yet";
  if (typeof ci === "string" && Object.hasOwn(CI_STATUSES, ci)) {
    status = CI_STATUSES[ci];
    title = `GitHub CI: ${ci}`;
  } else if (check) {
    const result = isRunning(check, now) ? "running" : resultOf(check, now);
    status = { running: "amber", failed: "red", passed: "green", stopped: "faint" }[result];
    title = `Local check: ${result}`;
  }
  const url = githubPrUrl(repo, pr), label = `${short ? "" : "PR "}#${esc(String(pr))}`;
  // The object keeps a GitHub link independent of the surrounding story-card anchor.
  return `<span class="pr-pill" data-ui="pr-link" data-status="${status}" data-short="${Boolean(short)}"${icon ? ` title="${esc(title)}">${drawIcon("pr", 12, sprite)}` : ">"}${dot({ status, title })}${url ? `<object><a href="${esc(url)}">${label}</a></object>` : label}</span>`;
}

module.exports = { prLink, CI_STATUSES };
