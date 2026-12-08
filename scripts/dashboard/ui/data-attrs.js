// data-* attributes for a component's `data` object (#406 part 5): full attribute names only, a component's own attributes are never overwritten.
// `bare`: an empty value is drawn as a bare attribute (`data-main-label`), the form the Board's hooks have always had.
const { esc } = require("../html");

const dataAttrs = (data, bare = false, own = /^data-(ui|tone|kind|small|icon|status|look)$/) => Object.entries(data && typeof data === "object" ? data : {})
  .filter(([name]) => /^data-[a-z0-9-]+$/.test(name) && !own.test(name))
  .map(([name, value]) => (bare && value === "" ? ` ${name}` : ` ${name}="${esc(value)}"`)).join("");

module.exports = { dataAttrs };
