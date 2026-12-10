// The one proof switch (#870, docs/specs/profile-proof.md, values 2 to 4): a PR is proven by exactly one reader.
// `ci` reads the required runs, `local` one full local run of every lane, `train` the train's run on the group's tip.
// A fourth mode adds one reader and one enum value. `settle` (pure) works out the effective proof and shape; the merge
// path (`mergePr`, never `ready()`: the train shares that) calls `refuseByHand` and `reader`.
const MODES = ["local", "train", "ci"]; // the forced order: local < train < ci
const RUN_OF = { linux: "check (ubuntu-latest)", windows: "check (windows-latest)" };
const stricter = (a, b) => (MODES.indexOf(a) >= MODES.indexOf(b) ? a : b);

/**
 * The profile's proof and shape with where each came from. `chosen` is the user's profile, `done` the one gates apply
 * (strict when forced); `overrides` the clone's or story's `{ proof?, parallel? }`; `gate` the base's prGate (null: unread).
 * Forced strict raises `proof` only (D3, O6), never `parallel`. → { proof, proofWhy, parallel, parallelWhy }
 */
function settle({ gate, table, chosen, done, overrides = {} }) {
  let proof = overrides.proof ?? table[chosen].proof, proofWhy = overrides.proof ? "override" : "profile";
  if (done !== chosen && stricter(table[done].proof, proof) !== proof) { proof = table[done].proof; proofWhy = "forced"; }
  if (gate?.ci === "local") { proof = "local"; proofWhy = "route local"; }
  else if (gate && proof !== "ci") {
    const named = table[done].ci.required.map((one) => RUN_OF[one]).find((name) => (gate.requiredChecks || []).includes(name));
    if (named) { proof = "ci"; proofWhy = `requiredChecks names ${named}`; }
  }
  const parallel = overrides.parallel ?? table[chosen].ci.parallel;
  return { proof, proofWhy, parallel, parallelWhy: overrides.parallel === undefined ? "profile" : "override" };
}

/** `merge <pr>` by hand never proves a `train` PR: only `merge --train` runs the group's gate */
function refuseByHand(profile) {
  if (profile.proof === "train") throw new Error("this PR's proof is train: merge it with trickster merge --train");
}

/** Which reader the merge uses for this proof: "ci" (required runs), "local" (one full local run, no CI read) */
const reader = (profile) => (profile.proof === "ci" ? "ci" : "local");

module.exports = { MODES, RUN_OF, stricter, settle, refuseByHand, reader };
