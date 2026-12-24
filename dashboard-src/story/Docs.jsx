// What the story has written (value 8, #1186): its documents as titles that open in the reader, then where the work is.
import { useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { Icon } from "../shared/Icon.jsx";
import { writtenAt } from "../shared/Reader.jsx";
import { Group } from "./Group.jsx";

export function Docs({ documents = [], docs = {}, merged, onOpen }) {
  const [copied, setCopied] = useState("");
  const { branch, pr } = docs;
  const copy = async () => {
    try { await navigator.clipboard.writeText(branch); setCopied("Copied"); }
    catch { setCopied("The browser did not allow copying"); }
  };
  return <div class="story-panel">
    <section class="story-card"><Group title="Documents" count={documents.length || null} />
      {!documents.length && <p class="hint" data-empty>Nothing written yet. The spec comes first.</p>}
      {documents.map((doc) => <div class="story-docrow" key={`${doc.dir}/${doc.name}`} data-doc-row data-kind={doc.kind}>
        <button type="button" data-doc-open onClick={() => onOpen(doc)}><Icon name="file" size={14} />
          <span><b>{doc.title}</b>{doc.state && <small>{doc.state}</small>}</span>{doc.at && <small>{writtenAt(doc.at)}</small>}<i aria-hidden="true">›</i></button>
      </div>)}
    </section>
    {(branch || pr) && <section class="story-card"><Group title="Where the work is" />
      {branch && <div class="story-where"><span><code>{branch}</code><small>Branch</small></span><Button small onClick={copy}>{copied || "Copy"}</Button></div>}
      {pr && <div class="story-where"><span><b>PR #{pr.number}</b><small>Pull request{merged ? ", merged" : ""}</small></span>{pr.url && <a class="btn" data-small href={pr.url} target="_blank" rel="noopener noreferrer">Open on GitHub</a>}</div>}
    </section>}
  </div>;
}
