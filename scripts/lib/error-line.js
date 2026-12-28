// #1204: the one way a script reaches the cleaner of error lines (errorLine, checks/secrets.js). A cleaner that cannot
// load or throws never takes the caller's answer with it: a finished refusal stays one.
module.exports = (error) => {
  try { return require("../checks/secrets").errorLine(error); } catch { return "cause hidden: the cleaner failed"; }
};
