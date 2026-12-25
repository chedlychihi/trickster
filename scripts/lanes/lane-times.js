// How many jobs each test group gets on GitHub (docs/specs/even-test-groups.md, values 1, 2, 3 and 6, #1269): read
// from the job times of the last runs on main. Only the number is chosen here; a part's files come from its name
// (lane-parts.js). A missing answer never fails the plan.
const { ghJson } = require("../lib/gh");
const { partNames, readPart } = require("./lane-parts");

const GROUP_JOBS = 8, SYSTEM_JOBS = 20, UNTIMED_JOBS = 4, UNTIMED_FILES = 20;
const SAMPLES = 3, RUNS = 8, READ_MS = 30000, PART_MINUTES = 3, NOTICE_MINUTES = 5;
const STEP = "Check one lane";
const JOB = /^lane (.+) \((ubuntu|windows)-latest\)$/;
const SYSTEM = { ubuntu: "linux", windows: "windows" };

/** gh's JSON answer: a failed question is asked once more, and all questions share the 30 seconds */
function reader(root) {
  const end = Date.now() + READ_MS;
  return (args) => {
    for (let tries = 1; ; tries += 1) {
      const left = end - Date.now();
      try {
        if (left <= 0) throw new Error("late");
        return ghJson(args, { cwd: root, timeout: left });
      } catch (error) {
        if (Date.now() >= end) throw new Error(`no answer within ${READ_MS / 1000} seconds`);
        if (tries > 1) throw error;
      }
    }
  };
}

/** One run's jobs as Map("<group> <system>" → { seconds: the parts added up, slowest, parts, green, ended: none was stopped }) */
function runTimes(jobs, groups, lanes) {
  const found = new Map();
  for (const job of jobs) {
    const [, name, os] = JOB.exec(job.name) || [];
    const group = lanes.has(name) ? name : readPart(name || "")?.lane; // a lane's own name wins over a part's
    if (!groups.has(group)) continue;
    const step = job.steps?.find((one) => one.name === STEP);
    const seconds = (Date.parse(step?.completedAt) - Date.parse(step?.startedAt)) / 1000;
    const key = `${group} ${SYSTEM[os]}`, one = found.get(key) || { seconds: 0, slowest: 0, parts: 0, green: true, ended: true };
    found.set(key, { seconds: one.seconds + seconds, slowest: Math.max(one.slowest, seconds), parts: one.parts + 1,
      green: one.green && job.conclusion === "success" && step?.conclusion === "success" && seconds >= 0,
      ended: one.ended && ["success", "failure"].includes(step?.conclusion) && seconds >= 0 });
  }
  return found;
}

/** { times: Map(group → { seconds, slowest, parts, run }), why }: `why` says why GitHub was not read to the end */
function readTimes(root, groups, lanes, systems, base) {
  const repo = process.env.GITHUB_REPOSITORY;
  const samples = new Map([...groups].flatMap((group) => systems.map((system) => [`${group} ${system}`, []])));
  const red = new Map(); // the newest red time of a group on a system, for one with no green time
  let why;
  if ((process.env.GH_TOKEN || process.env.GITHUB_TOKEN) && /^[\w.-]+\/[\w.-]+$/.test(repo || "")) {
    const workflow = process.env.GITHUB_WORKFLOW_REF?.split("@")[0].split("/").at(-1) || "trickster-ci.yml";
    const ask = reader(root);
    let carried, read, ran; // of one event: the systems its runs had, the runs read, those with a lane job
    // a system none of three runs of this event had is not looked for in more of them: Windows may run only at night (#1276)
    const full = () => [...samples].every(([key, list]) => list.length >= SAMPLES || (ran >= SAMPLES && !carried.has(key.split(" ").at(-1))));
    try {
      for (const event of ["push", "schedule"]) {
        [carried, read, ran] = [new Set(), 0, 0];
        if (full()) break;
        const runs = ask(["run", "list", "--repo", repo, "--workflow", workflow, "--branch", base, "--event", event,
          "--status", "completed", "--limit", String(RUNS), "--json", "databaseId,event,headBranch"]);
        for (const run of runs.filter((one) => one.event === event && one.headBranch === base)) {
          if (full() || read >= RUNS) break;
          read += 1;
          const { jobs } = ask(["run", "view", String(run.databaseId), "--repo", repo, "--json", "jobs"]);
          const timesOf = runTimes(jobs, groups, lanes);
          if (timesOf.size) ran += 1;
          for (const [key, one] of timesOf) {
            const list = samples.get(key), timed = { ...one, run: run.databaseId };
            carried.add(key.split(" ").at(-1));
            if (one.green && list && list.length < SAMPLES) list.push(timed);
            else if (one.ended && !red.has(key)) red.set(key, timed);
          }
        }
      }
    } catch (error) { why = error.message.replace(/\s+/g, " "); }
  }
  const times = new Map();
  for (const group of groups) {
    for (const system of systems) {
      const list = samples.get(`${group} ${system}`).sort((a, b) => a.seconds - b.seconds);
      const middle = list[Math.floor(list.length / 2)] || red.get(`${group} ${system}`); // of three the middle, of two the longer
      if (middle && !(times.get(group)?.seconds >= middle.seconds)) times.set(group, middle);
    }
  }
  return { times, why };
}

/** Sets `jobs` on each group { name, files, set, time }: the longest job gets the next one, within the two limits */
function choose(groups, minutes) {
  for (const one of groups) one.jobs = one.set ? partNames(one.name, one.set, one.files).length : 1;
  let total = groups.reduce((sum, one) => sum + one.jobs, 0);
  const longest = (list, weight) => list.sort((a, b) => weight(b) - weight(a))[0];
  while (minutes && total < SYSTEM_JOBS) {
    const free = groups.filter((one) => !one.set && one.jobs < Math.min(GROUP_JOBS, one.files));
    // groups without a time first: a project's first run splits too
    const next = longest(free.filter((one) => !one.time && one.files > UNTIMED_FILES && one.jobs < UNTIMED_JOBS), (one) => one.files / one.jobs)
      || longest(free.filter((one) => one.time && one.time.seconds / one.jobs > minutes * 60), (one) => one.time.seconds / one.jobs);
    if (!next) break;
    next.jobs += 1;
    total += 1;
  }
}

/** The plan's job names; says on stderr (stdout is $GITHUB_OUTPUT) what was split and what was not read */
function jobNames(root, lanes, { configured, systems, base, partMinutes = PART_MINUTES, pr }) {
  const { expandLane } = require("./globs");
  const known = new Set(configured.map((lane) => lane.name)); // every lane of the config, also one this plan leaves out
  const groups = lanes.map((lane) => ({ name: lane.name, set: lane.parts, glob: Boolean(lane.testGlob),
    files: lane.testGlob ? expandLane(root, lane).count : 1 }));
  const measured = new Set(groups.filter((one) => one.glob).map((one) => one.name));
  const { times, why } = partMinutes && measured.size ? readTimes(root, measured, known, systems, base) : { times: new Map() };
  for (const one of groups) one.time = times.get(one.name);
  choose(groups, partMinutes);
  if (why) console.error(`::warning::Test times not read (${why})`);
  const limit = Math.max(NOTICE_MINUTES, partMinutes);
  for (const { name, jobs, time } of groups) {
    if (!time) continue;
    if (jobs > 1) console.error(`${name}: ${jobs} jobs, ${Math.round(time.seconds)} s, slowest part ${Math.round(time.slowest)} s (run ${time.run})`);
    if (pr && time.slowest > limit * 60) console.error(`::warning::${name}: its slowest part took over ${limit} minutes (${time.parts} ${time.parts === 1 ? "job" : "jobs"})`); // the jobs it was measured with
  }
  // a job name means exactly one job: a lane named like a part would run in that part's place
  return groups.flatMap(({ name, jobs, files }) => partNames(name, jobs, files).map((job, at) => {
    if (job !== name && known.has(job)) throw new Error(`job name ${job}: lane ${job} and part ${at + 1} of ${jobs} of lane ${name}; rename the lane ${job}`);
    return job;
  }));
}

module.exports = { jobNames };
