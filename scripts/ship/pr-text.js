// The title and text of an open PR on a later ship (#1264): a changed body file is sent, never over a text edited on
// GitHub since. What ship sent last is kept per PR in the clone's state. Tests: test/ship/remark-ships.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { gh } = require("../lib/gh");
const { readJson, writeJson } = require("../lib/artifacts");

const norm = (text) => String(text ?? "").replace(/\r\n?/g, "\n").trim();

/** `pr`: as `pr list` shows it (with `body`); `created`: this ship just opened it with the body file */
function sendText(ctx, { repo, pr, title, bodyFile, created }) {
  const file = path.join(ctx.state, "pr-texts.json"), saved = readJson(file, {}), key = `${repo}#${pr.number}`;
  const body = norm(fs.readFileSync(bodyFile, "utf8")), last = saved[key], now = norm(pr.body);
  const keep = () => writeJson(file, { ...saved, [key]: body });
  if (created) return keep();
  // nothing sent from here yet: a draft holds the end check's placeholder, an open PR's text may be a person's
  const theirs = now !== body && (last === undefined ? !pr.isDraft : now !== last);
  if (theirs && body !== last) console.log(`PR ${pr.number}: its text on GitHub is not what ship sent last, kept; change it there`);
  const send = !theirs && (pr.isDraft || now !== body);
  const args = [...(pr.isDraft ? ["--title", title] : []), ...(send ? ["--body-file", bodyFile] : [])];
  if (args.length) gh(["pr", "edit", String(pr.number), "--repo", repo, ...args], { cwd: ctx.root });
  if (!theirs) keep();
}

module.exports = { sendText };
