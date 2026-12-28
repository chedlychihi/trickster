// The After picture a screen change needs (#892 value 11; #1086 value 3): one question for the builder's stop
// (hooks/built-gate.js) and `trickster ship`. Tests: test/story/story-screens.test.js, test/ship/story-pictures-ship.test.js.
const fs = require("node:fs");
const { git, changedFiles } = require("../checks/files");
const { remoteBase } = require("./branches");
const { isScreenChange, wordsStory, targetEntries, linePieces, heads } = require("./ui-targets");

/** The reason a builder reports instead of an After picture; the stop copies it into the story's log. It counts only where a
 * line or a sentence starts (list or bold mark, "there is"): a mention, a quoted rule or a `<why>` placeholder is none */
function noPictureOf(message) {
  const found = /(?:^|[.!?](?=[ \t]))[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]+)?(?:\*\*)?(?:there is )?no picture(?:\*\*)?:(?![*<])[ \t]*(?![ \t<])(\S.*)/im.exec(String(message ?? ""));
  return found ? `no picture: ${found[1].replace(/\*\*\s*$/, "").trim()}` : null;
}

/** The base to compare with: origin's, else (no remote) the local branch */
function baseOf(root, base) {
  try { git(root, "rev-parse", "--verify", "-q", `${remoteBase(base)}^{commit}`); return remoteBase(base); } catch { return base; }
}

/** The story's specs confirm words only; no spec read: ask */
const wordsOnly = (root, base, head, id) => { try { return wordsStory(root, base, head, id); } catch { return false; } };

/** Committer time (ms) of the newest own, non-merge commit that touches a screen file, -1 for none */
function lastChange(root, from, head, config) {
  const log = git(root, "-c", "core.quotepath=off", "log", "--no-merges", "--no-renames", "--name-only", "--format=%x01%ct", `${from}..${head}`, "--");
  return Math.max(-1, ...log.split("\x01").slice(1).map((commit) => {
    const [time, ...files] = commit.split(/\r?\n/);
    return isScreenChange(files.filter(Boolean), config) ? Number(time) * 1000 : -1;
  }));
}

/**
 * A screen change (the head's files against the base) needs an `After: <screen> <width>` newer than the last screen commit,
 * one for each `<screen> <width>: final` picture, or one at all without a drawing → null (nothing to ask), { reason } (a
 * newer `no picture:` line stands in) or { ask }. Anything unreadable (git, the base, the lists) asks nothing.
 */
function afterPicture(root, store, { id, base, head, config, message }) {
  try {
    const item = store.read().items.find((one) => one.id === id);
    if (!config.ui || !item || item.route?.path === "tiny" || noPictureOf(message)) return null;
    const from = baseOf(root, base);
    if (!isScreenChange(changedFiles(root, from, head), config)) return null;
    if (wordsOnly(root, from, head, id)) return null;
    const since = lastChange(root, from, head, config);
    const newer = (one) => (Date.parse(one.at) || 0) > since;
    const pictures = item.pictures || [];
    const label = (one) => String(one?.label ?? "").trim();
    const fresh = pictures.filter((one) => /^after\b/i.test(label(one)) && newer(one));
    const afterOf = (screen) => fresh.some((one) => label(one).replace(/^after:?\s*/i, "").toLowerCase() === screen.toLowerCase());
    const finals = [...new Set(pictures.map(label).filter((one) => /: final$/i.test(one)).map((one) => one.replace(/: final$/i, "").trim()))];
    const missing = finals.length ? finals.filter((screen) => !afterOf(screen)) : fresh.length ? [] : ["<screen> <width>"];
    if (!missing.length) return null;
    const reason = noPictureOf((item.log || []).findLast((one) => newer(one) && noPictureOf(one.text))?.text);
    if (reason) return { reason };
    const cmd = (screen) => `trickster story picture ${id} <png> --label "After: ${screen}"`;
    return { ask: `no After picture newer than the last screen change for ${missing.map((screen) => `"After: ${screen}"`).join(", ")}. Commit, shoot, add each: ${missing.map(cmd).join(" ; ")}. A picture that cannot be shot: a report line "no picture: <reason>", or trickster story log ${id} --kind note "no picture: <reason>"` };
  } catch { return null; }
}

/** #1252: a screen change's specs with confirmed Targets and no Built: line → the command that writes it, else null */
function builtAsk(root, store, { id, base, head, config }, asked) {
  try {
    const item = store.read().items.find((one) => one.id === id);
    if (!config.ui || !item || item.route?.path === "tiny" || !(asked || (item.pictures || []).some((one) => /^after\b/i.test(String(one.label ?? ""))))) return null;
    const from = baseOf(root, base), files = changedFiles(root, from, head);
    if (!isScreenChange(files, config)) return null;
    const open = files.filter((file) => /^docs\/specs\/[^/]+\.md$/i.test(file)).filter((file) => {
      let text;
      try { text = git(root, "show", `${head}:${file}`); } catch { return false; } // the branch removes it
      return heads(text, id) && targetEntries(text)?.length && !linePieces(text, "Built").length; // the story's own specs only
    });
    return open.length ? `the spec still shows the drawing: ${open.map((file) => `trickster story drawings built ${file.slice("docs/specs/".length, -3)}`).join(" ; ")}, then commit the spec` : null;
  } catch { return null; }
}

/** Ship's side → the refusal, or null; a `no picture:` line that stands in is written once under "How it was tested" */
function shipAsk(root, store, { bodyFile, ...options }) {
  const found = afterPicture(root, store, options);
  if (found?.reason) {
    const body = fs.readFileSync(bodyFile, "utf8");
    if (!body.includes(found.reason)) {
      const heading = /^## How it was tested[^\n]*\n/m;
      fs.writeFileSync(bodyFile, heading.test(body) ? body.replace(heading, (line) => `${line}${found.reason}\n\n`) : `${body.trimEnd()}\n\n${found.reason}\n`);
    }
  }
  const built = found?.reason ? null : builtAsk(root, store, options, Boolean(found?.ask));
  const asks = [found?.ask, built].filter(Boolean);
  return asks.length ? `ship: ${asks.join(". Then, ")}` : null;
}

module.exports = { noPictureOf, afterPicture, shipAsk, lastChange, baseOf };
