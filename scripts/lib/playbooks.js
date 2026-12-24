// Project playbooks (#647): inspect both paths before writing either; never follow links or replace an existing file.
const fs = require("node:fs");
const path = require("node:path");

const missingLine = (file) => `Playbook missing: ${file}: run trickster update`;
const NOTES = {
  team: "Working rules shared by every person, clone and agent go here, one rule per line under its topic.",
  owner: "The owner's own workflow goes here, one rule per line under its topic; shared working rules go in the team playbook.",
};

// JSON.stringify leaves DEL, C1 and U+2028/2029 raw: a refused name must stay on its one line
const quoted = (file) => JSON.stringify(file).replace(/[\x7f-\x9f\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
const isGit = (part) => part.toLowerCase() === ".git";

/** The configured file's place under root; throws when refused. root null: only what the text alone decides */
function destination(root, file) {
  const refuse = (why) => { throw Object.assign(new Error(`Playbook path refused: ${quoted(file)}: ${why}; nothing written to this path`), { why }); };
  if (/[\p{Cc}\u2028\u2029]/u.test(file)) refuse("holds a control character or line separator");
  const parts = file.replace(/\\/g, "/").split("/");
  if (path.isAbsolute(file) || path.win32.isAbsolute(file) || /[:\0]/.test(file) || parts.includes("..")) refuse("must name a relative file inside the project");
  const names = parts.filter((part) => part && part !== ".");
  if (!names.length) refuse("must name a file inside the project");
  if (names.some(isGit)) refuse("must not be inside .git");
  if (root === null) return null;
  let at = root;
  let exists = false;
  for (const [index, name] of names.entries()) {
    at = path.join(at, name);
    let stat;
    try { stat = fs.lstatSync(at); } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    if (!stat) continue;
    if (stat.isSymbolicLink()) refuse("a component is a link or junction");
    const relative = path.relative(root, fs.realpathSync.native(at));
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) refuse("resolves outside the project");
    if (relative.split(path.sep).some(isGit)) refuse("resolves inside .git"); // an 8.3 alias such as GIT~1
    const last = index === names.length - 1;
    if (last ? !stat.isFile() : !stat.isDirectory()) refuse(last ? "must be a regular file" : "a parent is not a directory");
    if (last) exists = true;
  }
  return { target: at, exists };
}

/** Missing configured playbooks, freshly read from disk; `create` writes their template outlines exclusively.
 * Both destinations are checked before any directory or file is created. An interrupted run resumes from disk. */
function playbooks(root, config, { create = false } = {}) {
  const top = fs.realpathSync.native(root);
  const missing = ["team", "owner"].filter((kind) => config.playbook?.[kind]).map((kind) => {
    const file = config.playbook[kind];
    return { kind, file, ...destination(top, file) };
  }).filter((one) => !one.exists);
  if (create) {
    // Read every outline before creating either file; template prose describes the mechanism, not this project's rules.
    const outlines = missing.map(({ kind }) => {
      const template = fs.readFileSync(path.join(__dirname, "..", "..", "rules", `${kind}-playbook.md`), "utf8");
      const [title, ...headings] = template.split(/\r?\n/).filter((line) => /^##? /.test(line));
      return `${title}\n\n${NOTES[kind]}\n\n${headings.join("\n\n")}\n`;
    });
    for (const [index, one] of missing.entries()) {
      if (destination(top, one.file).exists) continue;
      fs.mkdirSync(path.dirname(one.target), { recursive: true });
      destination(top, one.file); // check new parents too, before the exclusive create
      try { fs.writeFileSync(one.target, outlines[index], { flag: "wx" }); } catch (error) {
        if (error.code !== "EEXIST") throw error;
        destination(top, one.file); // a competing regular file is kept; a link is refused
      }
    }
  }
  return missing.map(({ kind, file }) => ({ kind, file }));
}

/** Per kind, the playbooks that are missing or refused: { kind, file, refused? }; one refusal never hides the other */
function playbookStatus(root, config) {
  return Object.entries(config.playbook || {}).flatMap(([kind, file]) => {
    try { return playbooks(root, { playbook: { [kind]: file } }); } catch (error) { return [{ kind, file, refused: error.message }]; }
  });
}

/** Playbooks over docs.sizes.rule (#1298): { kind, file, text }. Once sorted, only more than 1 KB over the recorded size. */
function fullPlaybooks(root, config) {
  const { growth, sizes } = require("./config-work").docsOf(config.work);
  if (growth === "off") return [];
  const { docSize } = require("../audit/doc-sizes");
  const top = fs.realpathSync.native(root);
  return Object.entries(config.playbook || {}).flatMap(([kind, file]) => {
    let text;
    try {
      const at = destination(top, file);
      if (!at.exists) return [];
      text = fs.readFileSync(at.target, "utf8");
    } catch { return []; } // refused or unreadable: playbookStatus names a refused path
    const size = docSize(text);
    const sorted = /<!-- sorted [^>]*?: ([\d.]+) KB -->/.exec(text);
    if (size <= sizes.rule * 1024 || (sorted && size <= (Number(sorted[1]) + 1) * 1024)) return [];
    const who = kind === "team" ? "Team" : "Owner";
    return [{ kind, file, text: `${who} playbook is full (${Math.ceil(size / 102.4) / 10} KB, limit ${sizes.rule} KB): ${file}: offer the clean-up (trickster rule rule:playbook-homes); nothing moves without a yes` }];
  });
}

/** The update's repair: { config, notice }: a refused path's key is dropped, so the default applies. root: also check the disk */
function repairPlaybooks(raw, root = null) {
  const said = [];
  const kept = Object.entries(raw.playbook || {}).filter(([kind, file]) => {
    if (!["team", "owner"].includes(kind) || typeof file !== "string" || !file) return true;
    try { destination(root && fs.realpathSync.native(root), file); return true; } catch (error) {
      if (!error.why) throw error;
      said.push(`playbook.${kind} ${quoted(file)} refused (${error.why}): reset to the default`);
      return false;
    }
  });
  if (!said.length) return { config: raw, notice: null };
  return { config: { ...raw, playbook: Object.fromEntries(kept) }, notice: said.join("; ") };
}

module.exports = { playbooks, playbookStatus, fullPlaybooks, repairPlaybooks, missingLine };
