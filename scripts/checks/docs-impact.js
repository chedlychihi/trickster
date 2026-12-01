// Docs impact check: changed code files whose mapped docs (runtime.docsMap) were not changed too.
const { under, slash, changedFiles } = require("./files");

function docsImpact(files, docsMap) {
  const changed = files.map(slash);
  return Object.entries(docsMap).filter(([folder, doc]) => changed.some((file) => under(file, folder)) && !changed.includes(slash(doc)))
    .map(([folder, doc]) => `${folder} changed; update ${doc} in this branch`);
}

const inspectDocsImpact = (root, config, base = config.branches.base) => docsImpact(changedFiles(root, base), config.runtime.docsMap);

module.exports = { docsImpact, inspectDocsImpact };
