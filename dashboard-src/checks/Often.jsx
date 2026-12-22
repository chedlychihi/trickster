import { clock } from "../shared/words.js";
import { oftenParts } from "./data.js";

export function Often({ runs, back }) {
  return <section class="checks-detail" data-often><header class="checks-detail-head"><div><h2>Parts that fail often</h2><p>The last {runs.length} checks</p></div><button type="button" class="btn" data-often-back onClick={back}>Back to the check</button></header>
    <table class="checks-often"><thead><tr><th>Part</th><th>Failed</th><th>Usual time</th></tr></thead><tbody>{oftenParts(runs).map((part) => <tr key={part.name} data-often-part={part.name}>
      <th scope="row">{part.name}</th><td><meter min="0" max={part.total || 1} value={part.failed} aria-label={`${part.name} failures`} /><span>{part.failed} of {part.total}</span></td><td>{part.usual != null ? clock(part.usual) : "Not enough runs"}</td>
    </tr>)}</tbody></table>
  </section>;
}
