import { useState } from "preact/hooks";
import { span } from "../shared/words.js";
import { Dot } from "../shared/Dot.jsx";
import { Head } from "../shared/Head.jsx";
export const time = (at) => Number.isFinite(Date.parse(at)) ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";
const tokens = (n) => n == null ? "–" : n >= 1000000 ? `${Number((n / 1000000).toFixed(1))}M` : n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : String(n);
export function Runs({ rows = [] }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const recorded = rows.filter((row) => row.written != null);
  return <section class="story-card" data-runs><Head icon="agent" title="Agent runs" count={rows.length}><span class="run-total">{tokens(recorded.length ? recorded.reduce((sum, row) => sum + row.written, 0) : null)} tokens written</span></Head>
    <div class="story-runs"><div><span></span><span>Agent</span><span>Took</span><span title="Input plus cache write tokens">Read</span><span title="Output tokens">Written</span></div>
      {(all ? rows : rows.slice(0, 5)).map((row, i) => <div data-run={row.role} data-outcome={row.outcome} key={`${row.role}:${row.at}:${i}`} title={`${row.role}, ${row.outcome}`}>
        <Dot status={row.outcome === "running" ? "running" : row.outcome === "done" ? "green" : "red"} /><span class="run-agent">{row.role}<small>{time(row.at)} · {row.outcome}</small></span><span>{row.seconds == null ? "–" : span(row.seconds * 1000)}</span><span data-run-read title={row.read == null ? "Not recorded" : String(row.read)}>{tokens(row.read)}</span><span data-run-written title={row.written == null ? "Not recorded" : String(row.written)}>{tokens(row.written)}</span>
      </div>)}
      {rows.length > 5 && <button type="button" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${rows.length - 5} earlier runs`}</button>}
    </div>
  </section>;
}
