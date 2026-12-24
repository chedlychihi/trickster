// Report sources shared by the band, bounded reader and dashboard cache. Never follow a file link or leave the repo.
const fs = require("node:fs");
const path = require("node:path");
const { StringDecoder } = require("node:string_decoder");
const { handoffDir, inside } = require("../story/handoff-folder");
const LIMIT = 200 * 1024;
const NIGHT = /^night-report-.*\.md$/;
const HEAD = 4 * 1024;
const headings = new Map(); // file -> { sig, title }
const CHIP_WORD = /^(hand-?off|night report|spec|review|pictures)\s*[:,-]\s*/i;

/** `session-reports/` of each worktree under devEnv.worktreeRoot (#1194): night reports only; a linked folder is left out */
function worktreeSources(root, config) {
  const top = config?.devEnv?.worktreeRoot;
  if (!top) return [];
  try {
    return fs.readdirSync(path.resolve(root, top), { withFileTypes: true }).filter((one) => one.isDirectory() && /^[\w.-]+$/.test(one.name))
      .map(({ name }) => ({ id: `wt-${name}`, label: `${name} · session-reports/`, folder: path.resolve(root, top, name, "session-reports"), accepts: (file) => NIGHT.test(file), kind: "night" }));
  } catch { return []; } // no worktree yet
}

// `kind` puts a source in the Plan's document listing (#980); `docs`: listed there only, so the state signature never scans it.
function reportSources(root, config) {
  const handoffs = handoffDir(root, config);
  return [
    { id: "handoff", kind: "handoff", label: `Hand-off · ${path.relative(root, handoffs).replace(/\\/g, "/")}`, folder: handoffs, accepts: (name) => name.endsWith(".md") },
    { id: "root", label: "Repo root", folder: root, accepts: (name) => /^plan-.*\.md$/.test(name) },
    { id: "session", kind: "night", label: "session-reports/", folder: path.join(root, "session-reports"), accepts: (name) => name.endsWith(".md") },
    { id: "spec", kind: "spec", docs: true, label: "docs/specs/", folder: path.join(root, "docs", "specs"), accepts: (name) => name.endsWith(".md") },
    ...worktreeSources(root, config),
  ];
}

function folderOf(root, source) {
  const folder = fs.realpathSync.native(source.folder);
  return inside(fs.realpathSync.native(root), folder) ? folder : null;
}

function filesOf(root, source) {
  try {
    const folder = folderOf(root, source);
    if (!folder) return [];
    return fs.readdirSync(folder).filter(source.accepts).flatMap((name) => {
      try {
        const stat = fs.lstatSync(path.join(folder, name));
        return stat.isFile() && !stat.isSymbolicLink() ? [{ name, at: stat.mtime.toISOString(), size: stat.size }] : [];
      } catch { return []; } // removed during the listing
    }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.name.localeCompare(b.name));
  } catch { return []; } // absent or unreadable folders are empty
}

/** Opens a regular file of `folder`, never a link, and only if it is still the file just looked at: { fd, stat }, else null */
function openChecked(folder, file) {
  const real = fs.realpathSync.native(file);
  const listed = fs.lstatSync(file);
  if (!inside(folder, real) || !listed.isFile() || listed.isSymbolicLink()) return null;
  const fd = fs.openSync(real, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  let kept = false;
  try {
    const stat = fs.fstatSync(fd);
    kept = stat.isFile() && stat.dev === listed.dev && stat.ino === listed.ino && inside(folder, fs.realpathSync.native(file));
    return kept ? { fd, stat } : null;
  } finally { if (!kept) fs.closeSync(fd); }
}

function listReports(root, config) {
  return reportSources(root, config).filter((source) => !source.docs).map((source) => ({ id: source.id, label: source.label, files: filesOf(root, source) })).filter((group) => group.files.length);
}

function headingOf(file, sig) {
  const kept = headings.get(file);
  if (kept?.sig === sig) return kept.title;
  let fd, title = "";
  try {
    fd = openChecked(path.dirname(file), file)?.fd;
    if (fd === undefined) return ""; // swapped since the list
    const bytes = Buffer.alloc(HEAD);
    const head = bytes.toString("utf8", 0, fs.readSync(fd, bytes, 0, HEAD, 0));
    title = (/^#{1,6}[ \t]+(.+)$/m.exec(head)?.[1] ?? "").trim().replace(CHIP_WORD, "").slice(0, 200);
  } catch { return ""; } // removed during the listing
  finally { if (fd !== undefined) fs.closeSync(fd); }
  headings.set(file, { sig, title });
  return title;
}

/** The newest night report written after `since`, of the checkout or a worktree: { dir, name, title, at }, else undefined */
function nightReport(root, config, since) {
  const newest = reportSources(root, config).filter((source) => source.id === "session" || source.id.startsWith("wt-"))
    .flatMap((source) => filesOf(root, source).filter((file) => NIGHT.test(file.name) && Date.parse(file.at) > since).map((file) => ({ ...file, source })))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  if (!newest) return undefined;
  const { source, name, at, size } = newest;
  const title = headingOf(path.join(source.folder, name), `${at}:${size}`);
  return { dir: source.id, name, title: title || name.replace(/\.md$/, ""), at };
}

function readReport(root, config, group, name) {
  const missing = { status: 404 };
  if (typeof name !== "string" || /[\\/\x00:]/.test(name) || name.includes("..") || path.win32.isAbsolute(name)) return missing;
  let fd;
  try {
    const source = reportSources(root, config).find((one) => one.id === group);
    if (!source || !filesOf(root, source).some((file) => file.name === name)) return missing;
    const folder = folderOf(root, source);
    const opened = openChecked(folder, path.join(folder, name));
    if (!opened) return missing;
    fd = opened.fd;
    const { stat } = opened;
    const bytes = Buffer.alloc(Math.min(stat.size, LIMIT));
    let length = 0;
    while (length < bytes.length) {
      const read = fs.readSync(fd, bytes, length, bytes.length - length, length);
      if (!read) break;
      length += read;
    }
    const truncated = stat.size > LIMIT;
    const decoder = new StringDecoder("utf8");
    const text = decoder.write(bytes.subarray(0, length)) + (truncated ? "" : decoder.end());
    return { status: 200, name, at: stat.mtime.toISOString(), size: stat.size, text, truncated };
  } catch { return missing; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
}

module.exports = { NIGHT, headingOf, listReports, nightReport, readReport, reportSources, filesOf, folderOf, openChecked };
