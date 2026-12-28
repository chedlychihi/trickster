// The files the dashboard serves under /assets: read once at start. The tag names the version and the bytes, so a browser keeps its copy
// until another version (or another asset) answers.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ASSETS = { "app.js": "text/javascript; charset=utf-8", "app.css": "text/css; charset=utf-8", "rows.js": "text/javascript; charset=utf-8",
  "inter-latin-wght-normal.woff2": "font/woff2" }; // the licence text lies beside the font (inter-OFL.txt)

/** name -> { body (bytes), type, etag } */
const loadAssets = () => new Map(Object.entries(ASSETS).map(([name, type]) => {
  const body = fs.readFileSync(path.join(__dirname, ...(name === "rows.js" ? [] : ["assets"]), name)); // rows.js is read by the server and the page
  return [name, { body, type, etag: `"${require("../../package.json").version}-${crypto.createHash("sha256").update(body).digest("hex").slice(0, 16)}"` }];
}));

module.exports = { loadAssets };
