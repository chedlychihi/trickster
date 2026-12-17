// The train PR's title and body (story #757, docs/specs/github-merge-train.md "Train PR title and body").
const { clean } = require("./pr-checks");

const line = (text) => clean(String(text ?? "").replace(/\s+/g, " "));
// no `@` mention or closing keyword acts inside a code span; a backtick in the text must not end it
const code = (text) => `\`${line(text).replace(/`/g, "'")}\``;
// 2 x 110 plus the fixed words stays within GitHub's 256
const short = (text) => Array.from(line(text)).slice(0, 110).join("");

/** members in train order ({ number, title, story }) → { title, body }; the title takes story titles only, never PR text */
function trainText(members) {
  const more = members.length - 2;
  return {
    title: `Merge train: ${members.slice(0, 2).map((pr) => short(pr.story?.title)).join(", ")}${more > 0 ? ` +${more} more` : ""}`,
    body: members.map((pr) => `- story ${pr.story?.id} ${code(pr.story?.title)}: ${code(pr.title)} (PR #${pr.number})`).join("\n"),
  };
}

module.exports = { trainText };
