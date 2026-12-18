// #1002: the child of mechanical.js; stdin { root, files }; prints `done <json>` per check.
const { select, one } = require("./mechanical");
const { root, files } = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
for (const name of select(files)) process.stdout.write(`done ${JSON.stringify(one(root, name, files))}\n`);
