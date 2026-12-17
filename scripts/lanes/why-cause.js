// #916: the choice of cause and the lane's time limit, apart from why.js so why-run.js needs no cycle.
const limitMs = (lane) => (lane.timeoutMinutes ?? 15) * 60000;

function chooseCause({ ms, tests, gitMs, commands, testMs = ms }) {
  const longest = [...tests].sort((a, b) => b.ms - a.ms)[0];
  if (longest?.ms > ms / 2) return { cause: "test", name: longest.name, fix: "look at this test first" };
  if (gitMs > testMs * 0.4) { // git's share excludes Node startup; a short file still gets a useful diagnosis
    const counts = new Map();
    for (const command of commands) counts.set(command, (counts.get(command) || 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
    const copies = (counts.get("init") || 0) + (counts.get("clone") || 0) > 2;
    return { cause: "git", top, fix: copies ? "build the sample repository once per file and copy it" : "ask git less often" };
  }
  if (tests.length > 10 && tests.every((one) => one.ms <= ms / 4)) return { cause: "split", fix: "split the file" };
  return { cause: "none", fix: "no clear cause" };
}

module.exports = { chooseCause, limitMs };
