import { useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { keepFold } from "../shared/keep.js";
import { Copy, WARNING } from "../shared/Copy.jsx";
import { ago } from "../shared/words.js";
import { Head } from "../shared/Head.jsx";

function File({ file, n, id }) {
  const [text, setText] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const slash = file.path.lastIndexOf("/") + 1;
  const load = async () => {
    if (text !== null || busy) return;
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/codex/${id}/diff?file=${n}`), data = await res.json();
      if (!res.ok) throw new Error(data.error || "The diff could not be read.");
      setText(data.text);
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  };
  return <details data-file={n} data-fold={`story:${id}:file:${n}`} ref={(el) => { keepFold(el); if (el?.open && text === null && !error) load(); }} onToggle={(event) => { if (event.currentTarget.open) load(); }}>
    <summary onClick={() => load()}><span class="file-chevron">›</span><span class="file-name" title={file.path}><span>{file.path.slice(0, slash)}</span>{file.path.slice(slash)}</span><small>{file.kind === "changed" ? "" : file.kind}</small><span class="plus">{file.added ? `+${file.added}` : ""}</span><span class="minus">{file.removed ? `−${file.removed}` : ""}</span></summary>
    {error ? <div class="err" role="alert">{error}<button type="button" class="btn" onClick={load}>Try again</button></div> : <pre class="story-diff" data-diff>{text === null ? "Reading the change…" : text.split("\n").map((line, at) => <span key={at} data-diff-line={line.startsWith("@@") || /^(diff |index |--- |\+\+\+ )/.test(line) ? "hunk" : line.startsWith("+") ? "added" : line.startsWith("-") ? "removed" : "context"}>{line}{"\n"}</span>)}</pre>}
  </details>;
}
export function Codex({ job, id, reload, now }) {
  const [all, setAll] = useState(false);
  if (!job) return null;
  const files = job.files || [], count = (key) => files.reduce((sum, one) => sum + one[key], 0);
  return <section class="story-card" data-codex={job.state}>
    <Head icon="agent" title="Codex job">{job.state === "done" && files.length > 0 && <><span>{files.length} files</span><span class="plus">+{count("added")}</span><span class="minus">−{count("removed")}</span><a class="lk" href={`/codex/${id}/changes`} target="_blank" rel="noopener">Full change ↗</a></>}</Head>
    {job.state === "running" && <div class="story-box"><p>Codex is changing the code. Its changes show here when it finishes.</p><time>Started {ago(job.startedAt, now)}</time></div>}
    {job.state === "done" && (files.length ? <><div class="story-files">{(all ? files : files.slice(0, 6)).map((file, n) => <File key={`${job.finishedAt}:${n}`} file={file} n={n} id={id} />)}{files.length > 6 && <button class="morefiles" type="button" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${files.length - 6} more files`}</button>}</div><Copy text={`trickster codex collect ${id}`} hint={WARNING} /></> : <div class="story-box">Codex finished and changed no file.</div>)}
    {job.state === "red" && <><p class="err">{job.reason}</p><Copy text={`trickster codex run ${id}`} hint="Runs the job again. It replaces this change." /></>}
    {job.state === "collected" && <div class="story-box">Collected, then its checks ran <time>{ago(job.collectedAt || job.finishedAt, now)}</time></div>}
    {job.state === "unreadable" && <><p class="err">{job.reason}</p><Button control="codex-retry" onClick={reload} /></>}
  </section>;
}
