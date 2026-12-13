// `lanes[].parts` (docs/specs/fast-tests.md, Spec value 1, #909): a lane's sorted test files cut into n parts, part i
// holding every n-th file from the i-th on. A part is named `<lane>.<i>of<n>`; one part keeps the lane's own name.
const NAME = /^(.+)\.(\d+)of(\d+)$/;

/** The part names of a lane with `files` test files: no more parts than files */
function partNames(name, parts, files) {
  const n = Math.min(parts || 1, files);
  return n <= 1 ? [name] : Array.from({ length: n }, (_, i) => `${name}.${i + 1}of${n}`);
}

/** `T.2of5` as { lane: "T", i: 2, n: 5 }; null when the name is no part name */
function readPart(name) {
  const found = NAME.exec(name);
  const [i, n] = found ? [Number(found[2]), Number(found[3])] : [];
  return found && i >= 1 && i <= n ? { lane: found[1], i, n } : null;
}

/** The files of part i of n: every n-th one of the list, from the i-th on */
const partFiles = (paths, { i, n }) => paths.filter((_, index) => index % n === i - 1);

module.exports = { partNames, readPart, partFiles };
