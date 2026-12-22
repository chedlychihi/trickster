// What the story has: its spec and the spec's text, branch, PR and job card.
import { useLayoutEffect, useState } from "preact/hooks";
import { Head } from "../shared/Head.jsx";
import { Copy } from "../shared/Copy.jsx";

export const docRows = (docs = {}) => [docs.spec, docs.branch, docs.pr, docs.card].filter(Boolean).length;
function SpecText({ name }) {
  const [spec, setSpec] = useState(null);
  useLayoutEffect(() => {
    let live = true;
    setSpec(null);
    fetch(`/api/reports/spec/${encodeURIComponent(name)}?text`)
      .then(async (res) => res.ok ? res.json() : { error: res.status === 404 ? "Not in this checkout yet" : "The spec could not be read." })
      .catch(() => ({ error: "The spec could not be read." }))
      .then((body) => { if (live) setSpec(body); });
    return () => { live = false; };
  }, [name]);
  return <section class="story-card"><Head title="Spec text" />
    {!spec ? <p class="hint">Reading the spec…</p> : spec.error ? <p class="hint">{spec.error}</p>
      : <><pre class="story-spec" data-spec-text tabindex="0">{spec.text}</pre>{spec.truncated && <p class="hint">Cut at 200 KB</p>}</>}
  </section>;
}
export function Docs({ id, docs = {} }) {
  const count = docRows(docs);
  const card = `trickster story card brief ${id}`;
  return <div class="story-panel">
    <section class="story-card"><Head title="Documents" count={count} />
      {!count && <p class="hint" data-empty>No spec yet</p>}
      {docs.spec && <div class="story-doc" data-doc="spec"><span>Spec</span><code>docs/specs/{docs.spec}</code></div>}
      {docs.branch && <div class="story-doc" data-doc="branch"><span>Branch</span><code>{docs.branch}</code></div>}
      {docs.pr && <div class="story-doc" data-doc="pr"><span>PR</span>{docs.pr.url ? <a class="lk" href={docs.pr.url} target="_blank" rel="noopener">#{docs.pr.number}</a> : <code>#{String(docs.pr.number)}</code>}</div>}
      {docs.card && <div class="story-doc" data-doc="card"><span>Job card</span><Copy text={card} plain /></div>}
    </section>
    {docs.spec && <SpecText name={docs.spec} />}
  </div>;
}
