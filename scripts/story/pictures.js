// A story's pictures (a screenshot of what is wrong, a sketch): stored in <state>/pictures/ (gitignored, never
// committed), their absolute paths listed on the story so agents read them. Only png, jpg, gif and webp, checked by
// their first bytes, 10 MB at most. Tests: test/story/phase3-stories.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_PICTURE = 10 * 1024 * 1024;
const FOLDER = "pictures";
const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const BY_EXTENSION = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
const SIGNATURES = {
  "image/png": (data) => data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  "image/jpeg": (data) => data[0] === 0xff && data[1] === 0xd8,
  "image/gif": (data) => data.subarray(0, 3).toString("latin1") === "GIF",
  "image/webp": (data) => data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP",
};

/** null when a picture of that type and size is allowed, else { status, error } */
function checkPicture({ type, size } = {}) {
  if (!TYPES[type]) return { status: 400, error: "A picture is a png, jpg, gif or webp" };
  if (!(size > 0)) return { status: 400, error: "That picture is empty" };
  if (size > MAX_PICTURE) return { status: 413, error: "A picture is 10 MB at most" };
  return null;
}

/** A file's picture type by its extension, null when it is none */
const typeOfFile = (file) => BY_EXTENSION[path.extname(String(file)).slice(1).toLowerCase()] || null;

/** Stores a picture in <state>/pictures/ (nothing written when refused): { path } or { status, error } */
function savePicture(stateDir, { type, data }) {
  const refusal = checkPicture({ type, size: data?.length });
  if (refusal) return refusal;
  if (!SIGNATURES[type](data)) return { status: 400, error: `That file is not a ${TYPES[type]} picture` };
  const dir = path.join(stateDir, FOLDER);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${crypto.randomBytes(4).toString("hex")}.${TYPES[type]}`);
  fs.writeFileSync(file, data);
  return { path: file };
}

// A label is shown on a page and a terminal: 1-120 characters, no control, line or paragraph separator, bidi control or quote
const BAD_LABEL = /[\p{Cc}\p{Zl}\p{Zp}‪-‮⁦-⁩"]/u;
const labelProblem = (label) => (typeof label === "string" && [...label].length >= 1 && [...label].length <= 120 && !BAD_LABEL.test(label) ? null
  : "--label is 1-120 characters with no control, line-break, bidi or quote character");

/** Deletes the listed files that are real files inside the real <state>/pictures/ (a sibling folder, the folder itself, a link out stay) */
function removePictures(stateDir, files) {
  let root;
  try { root = fs.realpathSync.native(path.join(stateDir, FOLDER)); } catch { return; }
  for (const file of files) {
    try {
      const real = fs.realpathSync.native(file);
      const relative = path.relative(root, real);
      if (relative && !path.isAbsolute(relative) && !relative.startsWith("..") && fs.statSync(real).isFile()) fs.rmSync(real, { force: true, maxRetries: 3 });
    } catch { continue; } // gone already, or not ours
  }
}

module.exports = { MAX_PICTURE, FOLDER, checkPicture, typeOfFile, savePicture, labelProblem, removePictures };
