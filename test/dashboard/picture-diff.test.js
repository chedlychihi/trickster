// #780 (#404 part 2, owner Q12; docs/specs/dashboard-plan-build.md "Test plan" 2): `trickster shot --diff <built.png>
// <target.png>` compares two pictures pixel by pixel and names the differing boxes. The PNGs are built here with zlib.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { spawnSync } = require("node:child_process");
const { ROOT, withoutPlatformNote } = require("../helpers/project");

const BIN = path.join(ROOT, "bin", "trickster.js");
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  return Buffer.concat([length, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]); // the decoder reads no CRC
}

function header(width, height, { depth = 8, colour = 2, interlace = 0 } = {}) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data.set([depth, colour, 0, 0, interlace], 8);
  return chunk("IHDR", data);
}

const paeth = (a, b, c) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** A grey gradient PNG, `changed` rectangles painted red; `filter` is every row's PNG filter, `bpp` 3 (RGB) or 4 */
function png(width, height, { changed = [], filter = 0, bpp = 3 } = {}) {
  const stride = width * bpp;
  const raw = Buffer.alloc(stride * height, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const red = changed.some((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height);
      const grey = (x * 7 + y * 13) % 200;
      raw.set(red ? [255, 0, 0] : [grey, grey, grey], y * stride + x * bpp);
    }
  }
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    rows[y * (stride + 1)] = filter;
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? raw[y * stride + i - bpp] : 0;
      const up = y ? raw[(y - 1) * stride + i] : 0;
      const corner = y && i >= bpp ? raw[(y - 1) * stride + i - bpp] : 0;
      const guess = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter];
      rows[y * (stride + 1) + 1 + i] = (raw[y * stride + i] - guess) & 255;
    }
  }
  const packed = zlib.deflateSync(rows);
  return Buffer.concat([SIGNATURE, header(width, height, { colour: bpp === 3 ? 2 : 6 }),
    chunk("IDAT", packed.subarray(0, 10)), chunk("IDAT", packed.subarray(10)), chunk("IEND", Buffer.alloc(0))]);
}

/** Writes the two pictures to a fresh folder and runs `trickster shot --diff built.png target.png` */
function diff(t, built, target, args = ["built.png", "target.png"]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster diff é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  if (built) fs.writeFileSync(path.join(dir, "built.png"), built);
  if (target) fs.writeFileSync(path.join(dir, "target.png"), target);
  // a missing TRICKSTER_BROWSER means "no browser": without --diff, `shot` would otherwise start the installed one
  const env = { ...process.env, TRICKSTER_BROWSER: path.join(dir, "no-browser.js") };
  const run = spawnSync(process.execPath, [BIN, "shot", "--diff", ...args], { cwd: dir, env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  return { ...run, stderr: withoutPlatformNote(run.stderr), files: fs.readdirSync(dir).sort() };
}

const NONE = "no difference\n";

test("says no difference for two equal pictures and writes nothing", (t) => {
  const run = diff(t, png(40, 30), png(40, 30));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, NONE);
  assert.deepEqual(run.files, ["built.png", "target.png"]);
});

test("reads every PNG row filter, and RGBA, as the same pixels", async (t) => {
  for (const [name, options] of [["sub", { filter: 1 }], ["up", { filter: 2 }], ["average", { filter: 3 }], ["paeth", { filter: 4 }], ["RGBA", { filter: 4, bpp: 4 }]]) {
    await t.test(name, (sub) => {
      const run = diff(sub, png(40, 30, options), png(40, 30));
      assert.equal(run.status, 0, run.stderr);
      assert.equal(run.stdout, NONE);
    });
  }
});

test("flags a changed box with its bounds and share of pixels", (t) => {
  const run = diff(t, png(200, 100, { changed: [{ x: 21, y: 33, width: 40, height: 10 }] }), png(200, 100));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, "differs: x 21, y 33, 40x10, 2.00% of pixels\n");
});

test("flags two changes far apart as two boxes", (t) => {
  const changed = [{ x: 0, y: 0, width: 2, height: 2 }, { x: 190, y: 90, width: 10, height: 10 }];
  const run = diff(t, png(200, 100, { changed }), png(200, 100));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, "differs: x 0, y 0, 2x2, 0.02% of pixels\ndiffers: x 190, y 90, 10x10, 0.50% of pixels\n");
});

test("flags pictures of different sizes whole", (t) => {
  const run = diff(t, png(40, 30), png(50, 20));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, "differs: x 0, y 0, 50x30, 100.00% of pixels (sizes differ: built 40x30, target 50x20)\n");
});

const good = png(40, 30);
const made = (...chunks) => Buffer.concat([SIGNATURE, ...chunks, chunk("IEND", Buffer.alloc(0))]);
const REFUSED = [
  ["a file that is no PNG", Buffer.from("hello"), /not a PNG/],
  ["a cut-off file", good.subarray(0, good.length - 40), /broken/],
  ["a damaged pixel stream", made(header(4, 4), chunk("IDAT", Buffer.from("garbage"))), /broken/],
  ["pixel data shorter than the size says", made(header(4, 4), chunk("IDAT", zlib.deflateSync(Buffer.alloc(5)))), /broken/],
  ["an unknown row filter", made(header(1, 1), chunk("IDAT", zlib.deflateSync(Buffer.from([9, 0, 0, 0])))), /broken/],
  ["a palette picture", made(header(4, 4, { colour: 3 })), /8-bit RGB or RGBA/],
  ["a 16-bit picture", made(header(4, 4, { depth: 16 })), /8-bit RGB or RGBA/],
  ["an interlaced picture", made(header(4, 4, { interlace: 1 })), /interlaced/],
  ["a size beyond the cap", made(header(100000, 100000)), /too large/],
];

test("refuses by name, with no crash,", async (t) => {
  for (const [name, bytes, reason] of REFUSED) {
    await t.test(name, (sub) => {
      const run = diff(sub, good, bytes);
      assert.equal(run.status, 1);
      assert.equal(run.stdout, "");
      assert.match(run.stderr, /^trickster shot: target\.png: [^\n]+\n$/);
      assert.match(run.stderr, reason);
    });
  }
  await t.test("a missing file", (sub) => {
    const run = diff(sub, null, good);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^trickster shot: built\.png: [^\n]+\n$/);
  });
});

test("refuses --diff with one picture and prints its usage", (t) => {
  const run = diff(t, null, null, ["one.png"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /trickster shot --diff <built\.png> <target\.png>/);
});

test("the help text lists shot --diff", () => {
  const run = spawnSync(process.execPath, [BIN, "--help"], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.match(run.stdout, /shot --diff <built\.png> <target\.png>/);
});
