const fs = require("node:fs");
const path = require("node:path");

exports.read = (projectRoot) => JSON.parse(fs.readFileSync(path.join(projectRoot, "old-workflow", "state.json"), "utf8"));
