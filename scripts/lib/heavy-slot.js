// Machine-wide concurrency for expensive jobs, shared by every clone of every repository for this user.
const path = require("node:path");
const { tryMachineLock, lockFolder, pauseAsync } = require("./artifacts");

async function acquireHeavy({ mode, job, story, onWait = console.log }) {
  const slots = ["Light", "Night"].includes(mode) ? 1 : 2;
  const folder = lockFolder();
  let nextNotice = 0;
  // onLive prints before the holder's start query is awaited (seconds under load, #281), as acquireLane does
  const notice = (held) => { if (Date.now() >= nextNotice) { onWait(`waiting for a heavy-job slot (held by ${held.job} #${held.story}, since ${held.startedAt})`); nextNotice = Date.now() + 60000; } };
  for (;;) {
    const holders = [];
    for (let n = 1; n <= slots; n += 1) {
      const result = await tryMachineLock(path.join(folder, `heavy-${n}.json`), { job, story }, notice);
      if (result.release) return { release: result.release };
      if (result.again) { n -= 1; continue; }
      if (result.holder) holders.push(result.holder);
    }
    if (holders.length) notice(holders[0]);
    await pauseAsync(100);
  }
}

module.exports = { acquireHeavy };
