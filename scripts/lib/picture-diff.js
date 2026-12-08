// The picture diff (#780; docs/specs/dashboard-plan-build.md "Picture tests …"): two PNGs compared pixel by pixel,
// decoded with Node's own zlib. `trickster shot --diff <built.png> <target.png>`. Tests: test/dashboard/picture-diff.test.js.
const fs = require("node:fs");
const zlib = require("node:zlib");

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_PIXELS = 40e6; // above a 1920 px wide picture at shot's 20000 px height cap; checked before any allocation
const TILE = 16; // changed pixels in touching 16 px tiles are one box
const USAGE = "usage: trickster shot --diff <built.png> <target.png>";

/** Undoes the PNG row filters in place: each row of `rows` is its filter byte, then `stride` bytes */
function unfilter(rows, stride, height, bpp) {
  const line = stride + 1;
  for (let y = 0; y < height; y++) {
    const filter = rows[y * line];
    if (filter > 4) throw new Error(`broken PNG (row filter ${filter})`);
    for (let i = 0, at = y * line + 1; filter && i < stride; i++, at++) {
      const a = i >= bpp ? rows[at - bpp] : 0, b = y ? rows[at - line] : 0, c = y && i >= bpp ? rows[at - line - bpp] : 0;
      let guess = filter === 1 ? a : filter === 2 ? b : (a + b) >> 1;
      if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      rows[at] += guess;
    }
  }
}

/** { width, height, pixels } (one RGBA word per pixel) of an 8-bit RGB or RGBA, non-interlaced PNG; else throws why */
function decodePng(file) {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  let header, ended = false;
  const data = [];
  for (let at = 8; !ended;) {
    if (at + 12 > file.length) throw new Error("broken PNG (cut off)");
    const length = file.readUInt32BE(at), type = file.toString("latin1", at + 4, at + 8);
    if (at + 12 + length > file.length) throw new Error("broken PNG (cut off)");
    const body = file.subarray(at + 8, at + 8 + length);
    at += 12 + length;
    if (!header) {
      if (type !== "IHDR" || length !== 13) throw new Error("broken PNG (no header)");
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    } else if (type === "IDAT") data.push(body);
    else ended = type === "IEND";
  }
  const { width, height, depth, colour, interlace } = header;
  if (!width || !height) throw new Error("broken PNG (empty size)");
  if (width * height > MAX_PIXELS) throw new Error(`too large (${width}x${height}, at most ${MAX_PIXELS / 1e6} million pixels)`);
  if (depth !== 8 || (colour !== 2 && colour !== 6)) throw new Error(`only 8-bit RGB or RGBA is read (bit depth ${depth}, colour type ${colour})`);
  if (interlace) throw new Error("interlaced PNGs are not read");
  const bpp = colour === 6 ? 4 : 3, stride = width * bpp, expected = (stride + 1) * height;
  let rows;
  try { rows = zlib.inflateSync(Buffer.concat(data), { maxOutputLength: expected }); } catch (error) {
    throw new Error(`broken PNG (${error.message})`);
  }
  if (rows.length !== expected) throw new Error("broken PNG (pixel data does not match its size)");
  unfilter(rows, stride, height, bpp);
  const pixels = new Uint32Array(width * height);
  for (let y = 0, n = 0; y < height; y++) {
    for (let x = 0, at = y * (stride + 1) + 1; x < width; x++, at += bpp, n++) {
      pixels[n] = (rows[at] << 24) | (rows[at + 1] << 16) | (rows[at + 2] << 8) | (bpp === 4 ? rows[at + 3] : 255);
    }
  }
  return { width, height, pixels };
}

/**
 * The differing boxes of two decoded pictures, top to bottom: [{ x, y, width, height, share }], share being the box's
 * differing pixels among all pixels. Different sizes: one box over both, share 1.
 */
function diffPictures(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return [{ x: 0, y: 0, width: Math.max(a.width, b.width), height: Math.max(a.height, b.height), share: 1 }];
  }
  const across = Math.ceil(a.width / TILE);
  const tiles = new Map(); // tile number: the bounds and count of its differing pixels
  for (let n = 0; n < a.pixels.length; n++) {
    if (a.pixels[n] === b.pixels[n]) continue;
    const x = n % a.width, y = (n - x) / a.width, key = Math.floor(y / TILE) * across + Math.floor(x / TILE);
    const tile = tiles.get(key);
    if (!tile) tiles.set(key, { left: x, top: y, right: x, bottom: y, count: 1 });
    else {
      tile.left = Math.min(tile.left, x); tile.right = Math.max(tile.right, x); tile.bottom = y; tile.count++;
    }
  }
  const boxes = [];
  for (const [first, box] of tiles) { // a Map's walk skips what the flood below already deleted
    tiles.delete(first);
    for (const queue = [first]; queue.length;) {
      const key = queue.pop(), column = key % across;
      for (const row of [-across, 0, across]) {
        for (let step = -1; step <= 1; step++) {
          const next = key + row + step, tile = column + step >= 0 && column + step < across && tiles.get(next);
          if (!tile) continue;
          tiles.delete(next);
          queue.push(next);
          box.left = Math.min(box.left, tile.left); box.top = Math.min(box.top, tile.top);
          box.right = Math.max(box.right, tile.right); box.bottom = Math.max(box.bottom, tile.bottom);
          box.count += tile.count;
        }
      }
    }
    boxes.push({ x: box.left, y: box.top, width: box.right - box.left + 1, height: box.bottom - box.top + 1, share: box.count / a.pixels.length });
  }
  return boxes.sort((one, two) => one.y - two.y || one.x - two.x);
}

/** `<built.png> <target.png>`: a line per differing box or "no difference", exit 0; a refused file or bad usage, exit 1 */
function main(argv) {
  if (argv.length !== 2) { process.stderr.write(`${USAGE}\n`); return 1; }
  const pictures = [];
  for (const name of argv) {
    try { pictures.push(decodePng(fs.readFileSync(name))); } catch (error) {
      process.stderr.write(`trickster shot: ${name}: ${error.code ? `unreadable (${error.code})` : error.message}\n`);
      return 1;
    }
  }
  const [built, target] = pictures;
  const sizes = built.width === target.width && built.height === target.height ? ""
    : ` (sizes differ: built ${built.width}x${built.height}, target ${target.width}x${target.height})`;
  const lines = diffPictures(built, target).map((box) =>
    `differs: x ${box.x}, y ${box.y}, ${box.width}x${box.height}, ${(box.share * 100).toFixed(2)}% of pixels${sizes}`);
  console.log(lines.join("\n") || "no difference");
  return 0;
}

module.exports = { decodePng, diffPictures, main };
