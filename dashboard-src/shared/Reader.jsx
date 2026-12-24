// One reader for documents and reports (value 9, #1186): it fills the window it stands in, a story's or its own. The text is
// drawn as page nodes (Markdown.jsx), never as markup; "#<id>" of a known story opens it.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { githubLink } from "./markdown.js";
import { Markdown } from "./Markdown.jsx";
import { Window } from "./Window.jsx";
import { Button } from "./Button.jsx";
import { Icon } from "./Icon.jsx";

const CHIP_WORD = /^(hand-?off|night report|spec|review|pictures)\s*[:,-]\s*/i;
const two = (n) => String(n).padStart(2, "0");
export const writtenAt = (at) => {
  const date = new Date(at);
  if (!Number.isFinite(date.getTime())) return "";
  const day = date.toDateString() === new Date().toDateString() ? "today" : `${two(date.getDate())}-${two(date.getMonth() + 1)}`;
  return `${day}, ${two(date.getHours())}:${two(date.getMinutes())}`;
};
// a spec's opening lines stand as bold paragraphs, as drawn
const labelled = (text) => text.replace(/^(Feature|Goal):/gm, "\n**$1:**");

/** `title`, or with `headed` the text's own first heading after it; `missing`: what a 404 says, with `url` on GitHub */
export function Reader({ src, title, headed, meta = [], missing, url, onBack, onClose }) {
  const [read, set] = useState({}), [turn, setTurn] = useState(0), [copied, setCopied] = useState("");
  const box = useRef(null);
  useLayoutEffect(() => {
    const behind = [...box.current.parentElement.children].filter((el) => el !== box.current && !el.hasAttribute("inert"));
    for (const el of behind) el.setAttribute("inert", "");
    const before = document.activeElement;
    box.current.querySelector("button")?.focus?.();
    return () => { for (const el of behind) el.removeAttribute("inert"); before?.focus?.(); };
  }, []);
  useLayoutEffect(() => {
    let live = true;
    set({});
    fetch(src).then(async (res) => res.ok ? { data: await res.json() } : { gone: res.status === 404 })
      .catch(() => ({})).then((next) => { if (live) set({ done: true, ...next }); });
    return () => { live = false; };
  }, [src, turn]);
  const { data, done, gone } = read;
  const head = data && /^\s*(?:<!--[\s\S]*?-->\s*)*#\s+(.+)\r?\n/.exec(data.text);
  const name = headed && head ? `${title}: ${head[1].trim().replace(CHIP_WORD, "")}` : title;
  const count = data?.text.replace(/\n$/, "").split("\n").length, lines = data && `${count} ${count === 1 ? "line" : "lines"}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(data.text); setCopied("Copied"); }
    catch { setCopied("The browser did not allow copying"); }
  };
  return <div class="reader" data-reader ref={box}>
    <header class="reader-head">
      <button type="button" class="reader-back" data-doc-close aria-label="Back" title="Back" onClick={onBack}>‹</button>
      <div><h2>{name}</h2><p>{[meta[0], lines, ...meta.slice(1)].filter(Boolean).map((one) => <span key={one}>{one}</span>)}</p></div>
      {data && <Button small onClick={copy}>{copied || "Copy text"}</Button>}
      <Button small control="close" label="Close" onClick={onClose}><Icon name="x" size={14} />Close</Button>
    </header>
    <div class="reader-body">
      {data ? <><div data-doc-text tabindex="0"><Markdown text={headed ? labelled(head ? data.text.slice(head[0].length) : data.text) : data.text} known={data.known} /></div>
        {data.truncated && <p class="hint">Cut at 200 KB</p>}</>
        : !done ? <div class="plan-skeleton" role="status" aria-label="Loading the document"><i /><i /><i /></div>
        : gone && missing ? <><p>{missing}</p>{githubLink(url) && <a class="btn" href={url} target="_blank" rel="noopener noreferrer">Open on GitHub</a>}</>
        : <><p role="alert">{gone ? "Not found: the file is gone or moved" : "The file could not be read."}</p><Button onClick={() => setTurn(turn + 1)}>Try again</Button></>}
    </div>
  </div>;
}

const KINDS = { handoff: "Hand-off", night: "Night report", review: "Review", own: "Report" };
/** A report opened from the board or from Done: the reader without a story, and its arrow closes it */
export function ReportWindow({ doc, onClose }) {
  return <Window label={doc.title} onClose={onClose} doc>
    <Reader src={`/api/reports/${doc.dir}/${encodeURIComponent(doc.name)}?text`} title={doc.title}
      meta={[KINDS[doc.kind], doc.at && `made ${writtenAt(doc.at)}`]} onBack={onClose} onClose={onClose} />
  </Window>;
}
