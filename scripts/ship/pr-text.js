// The title and text of an open PR on a later ship (#1264): a changed body file is sent, never over a text edited on
// GitHub since. What ship sent last is kept per PR in the clone's state. Tests: test/ship/remark-ships.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { gh } = require("../lib/gh");
const { readJson, writeJson, withLock } = require("../lib/artifacts");

const PLACEHOLDER = "A builder works on this story."; // the body of the end check's draft (lanes/check-github.js)
const norm = (text) => String(text ?? "").replace(/\r\n?/g, "\n").trim();

/** The title and text go to GitHub (#1293): the secret scan's refusal lines, or "" */
function secretsIn(title, bodyFile) {
  const { scanText, hitLine } = require("../checks/secrets");
  return [...scanText("PR title", title), ...scanText("PR body", fs.readFileSync(bodyFile, "utf8"))].map(hitLine).join("\n");
}

/** `pr`: as `pr list` shows it (with `body`); `created`: this ship just opened it with the body file */
function sendText(ctx, { repo, pr, title, bodyFile, created }) {
  const file = path.join(ctx.state, "pr-texts.json"), saved = readJson(file, {}), key = `${repo}#${pr.number}`, pending = `${key} pending`;
  const body = norm(fs.readFileSync(bodyFile, "utf8")), last = saved[key], now = norm(pr.body);
  // read again under the lock: another ship may have saved its PR's text during the gh call
  const save = (change) => withLock(file, () => { const all = readJson(file, {}); change(all); writeJson(file, all); });
  const keep = () => save((all) => { all[key] = body; delete all[pending]; });
  if (created) return keep();
  // ours: what was sent last, or was about to be; nothing saved: only a draft's placeholder (or no text) is
  const ours = now === body || now === last || now === saved[pending]
    || (last === undefined && saved[pending] === undefined && pr.isDraft && (!now || now === PLACEHOLDER));
  if (!ours && body !== last) console.log(`PR ${pr.number}: its text on GitHub is not what ship sent last, kept; change it there`);
  const send = ours && (pr.isDraft || now !== body);
  const args = [...(pr.isDraft ? ["--title", title] : []), ...(send ? ["--body-file", bodyFile] : [])];
  if (send) save((all) => { all[pending] = body; }); // before the edit: a text sent is never taken for a person's
  if (args.length) gh(["pr", "edit", String(pr.number), "--repo", repo, ...args], { cwd: ctx.root });
  if (ours) keep();
}

module.exports = { sendText, secretsIn, PLACEHOLDER };
