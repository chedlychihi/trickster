// Shared by test/story/design-polish.test.js and test/merge/design-gate.test.js (#1181): story #1 on feature/x with a screen
// change (web/page.html), an After picture and a built fact, through the real hooks (test/helpers/review-gate.js).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("./review-gate");

/** `ui`, `work`: config rows (uncommitted); `built: false`: nothing committed or built yet; `p.ship()` commits the screen file and builds */
function designScreen(t, { template, work, built = true } = {}) {
  const p = gating(t, { template });
  const config = path.join(p.main, "trickster.config.json");
  const was = JSON.parse(fs.readFileSync(config, "utf8"));
  fs.writeFileSync(config, JSON.stringify({ ...was, ui: { files: ["**/*.html"], uxReviewer: true }, ...(work ? { work } : {}) }, null, 2));
  p.ship = (html = "<p>é</p>") => {
    p.commit("web/page.html", html);
    const png = path.join(p.dir, "after é.png");
    fs.writeFileSync(png, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]));
    assert.equal(p.story(["picture", "1", png, "--label", "After: Board 1440"]).status, 0);
    assert.equal(p.build().status, 0);
  };
  if (built) p.ship();
  return p;
}

module.exports = { designScreen };
