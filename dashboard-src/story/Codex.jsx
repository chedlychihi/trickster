import { useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { keepFold } from "../shared/keep.js";
import { Copy, WARNING } from "../shared/Copy.jsx";
import { ago, plural } from "../shared/words.js";
import { Group } from "./Group.jsx";

const SHOWN = 5;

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
  const done = job.state === "done" && files.length > 0;
  return <section class="story-card" data-codex={job.state}>
    <Group title="Codex change" action={done ? <a class="btn" data-small href={`/codex/${id}/changes`} target="_blank" rel="noopener">Full change</a> : null}>
      {done && <span>{plural(files.length, "file")}, <em class="plus">+{count("added")}</em> <em class="minus">−{count("removed")}</em></span>}</Group>
    {job.state === "running" && <p>Codex is changing the code. Its changes show here when it finishes. <time>Started {ago(job.startedAt, now)}</time></p>}
    {job.state === "done" && (done ? <><p>Finished, not taken into the branch yet.</p><div class="story-files">{(all ? files : files.slice(0, SHOWN)).map((file, n) => <File key={`${job.finishedAt}:${n}`} file={file} n={n} id={id} />)}{files.length > SHOWN && <button class="morefiles" type="button" onClick={() => setAll(!all)}>{all ? "Show fewer" : `${files.length - SHOWN} more files`}</button>}</div><Copy text={`trickster codex collect ${id}`} hint={WARNING} row /></> : <p>Codex finished and changed no file.</p>)}
    {job.state === "red" && <><p class="err">{job.reason}</p><Copy text={`trickster codex run ${id}`} hint="Runs the job again. It replaces this change." row /></>}
    {job.state === "collected" && <p>Collected, then its checks ran <time>{ago(job.collectedAt || job.finishedAt, now)}</time></p>}
    {job.state === "unreadable" && <><p class="err">{job.reason}</p><Button control="codex-retry" onClick={reload} /></>}
  </section>;
}
