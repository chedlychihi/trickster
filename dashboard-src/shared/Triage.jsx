// The one row for the stories in no track, in the Needs block and the Plan's tile: Triage copies the command, no page does it (#1021).
import { useState } from "preact/hooks";
import { plural } from "./words.js";

export function Homeless({ count }) {
  const [said, set] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText("/triage"); set("copied"); }
    catch { set("refused"); }
  };
  return <>
    <span class="home-text"><b>{plural(count, "story", "stories")} without a home</b><span class="vh"> · </span><span>{said === "refused" ? <>Not copied, type <code>/triage</code></> : "needs a track"}</span></span>
    <button type="button" class="btn" data-small onClick={copy}>{said === "copied" ? "Copied" : "Triage"}</button>
  </>;
}
