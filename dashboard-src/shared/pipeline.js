// What waits for the owner, read from the one needs list of /api/state.
/** The needs kinds that mean the story waits for the owner; a drift, codex or check row does not */
export const WAITS = ["question", "blocker", "round cap", "look", "merge", "proposal"];
/** The one list of what waits for the owner (#1096): every needs row but drift */
export const waitingOf = (needsList = []) => needsList.filter((one) => one.kind !== "drift");
/** The drift rows the Plan's Drift list draws; a story can have two */
export const gapsOf = (needsList = []) => needsList.filter((one) => one.kind === "drift");
