import { useLayoutEffect, useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { Dot } from "../shared/Dot.jsx";
import { Fold } from "../shared/Fold.jsx";
import { Window } from "../shared/Window.jsx";
import { keyOf, LOOK, write } from "../shared/write.js";
import { Copy } from "../shared/Copy.jsx";
import { ago, clock, plural, span } from "../shared/words.js";
import { kindOf } from "../shared/kinds";
import { dotOf, fullNameOf, groupsOf, logLines, lostWords, nameOf, partTime, rerun, resultOf } from "./data.js";
import { useLog } from "./use-log.js";
import { Log } from "./Log.jsx";
const head = (lane) => lane.line || lane.reason || "The part failed without a diagnostic line.";
// the body never says the head again
const body = (lane) => (lane.tail?.length ? lane.tail.slice(-4) : lane.detail?.length ? lane.detail : lane.reason ? [lane.reason] : []).filter((text) => text.trim() !== head(lane).trim());
const TONE = { failed: "red", running: "amber", passed: "green" };

export function Detail({ run, state, store }) {
  const active = run.lanes.findIndex((part) => part.status === "running");
  const first = active >= 0 ? active : Math.max(0, run.lanes.findIndex((part) => part.status === "red"));
  const [place, setPlace] = useState(first), [full, setFull] = useState(false), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const part = run.lanes[place];
  useLayoutEffect(() => { if (!full && active >= 0 && active !== place) setPlace(active); }, [active, full]);
  const log = useLog(run.id, place, Boolean(part && (run.running || full)));
  const failed = run.lanes.filter((lane) => lane.status === "red"), passed = run.lanes.filter((lane) => lane.status === "green");
  const name = nameOf(run, state.rows), result = resultOf(run), command = rerun(failed);
  const off = Boolean(state.age) || busy || !keyOf();
  const showLog = (next = place) => { setPlace(next); setFull(true); };
  const stop = async () => {
    if (off || !run.running) return;
    setBusy(true); setError("");
    try { await write(`/api/checks/${encodeURIComponent(run.id)}/stop`, {}); setAsk(false); await store.reload(); }
    catch (reason) { setAsk(false); setError(reason.message); }
    finally { setBusy(false); }
  };
  return <section class="checks-detail" data-run-detail={run.id}>
    <header class="checks-detail-head"><div><h2 data-run-title title={fullNameOf(run, state.rows)}>{name}</h2><p><span class="chip" data-tone={TONE[result] && kindOf("chip", "tones", TONE[result])}>{result === "running" ? `Running ${span(Date.now() - Date.parse(run.at))}` : result === "lost" ? lostWords(run, Date.now()) : `${result === "failed" ? "Failed" : result === "stopped" ? "Stopped" : "Passed"} in ${clock(run.seconds || 0)}`}</span>
      {run.story && <a class="lk" href={`/story/${run.story}`}>Open story #{run.story}</a>}<span>{ago(run.at, state.now)}</span></p></div>
      {part && <Button control="full-log" onClick={() => showLog()} />}</header>
    <div class="checks-pipeline" data-many={run.lanes.length > 5 ? "true" : undefined}>{groupsOf(run.lanes).map((group, index) => <div class="checks-part-group" data-part-group key={index}>{group.map((lane) => <button type="button" class="checks-part" data-part={lane.name} data-status={lane.status} key={lane.name} onClick={() => showLog(run.lanes.indexOf(lane))} aria-label={`Read ${lane.name} log`}>
      <Dot status={dotOf(lane.status)} title={lane.status} /><div><b>{lane.name}</b><span>{partTime(lane, Date.now(), run.running)}</span>{lane.usual != null && <span class="vh" data-part-usual>Usually {clock(lane.usual)}</span>}</div>
    </button>)}</div>)}</div>
    {failed.length > 0 && <div class="checks-failed" data-failed><h3>What failed <span>{plural(failed.length, "part")}</span></h3>{failed.map((lane) => <article data-failed-part={lane.name} class="checks-failure" key={lane.name}>
      <header><span class="chip" data-tone="red">{lane.name}</span><b data-failed-line>{head(lane)}</b>{lane.seconds ? <span>{clock(lane.seconds)}</span> : null}</header>
      {body(lane).length > 0 && <pre>{body(lane).map((text, at) => <span key={at} data-decisive={/\b\w*Error\b|\bexpected\b.*\bactual\b/.test(text) ? "" : undefined}>{text}{"\n"}</span>)}</pre>}
    </article>)}</div>}
    {command && <Copy text={command} />}
    {failed.length > 0 && !command && <p class="err">A failed part has an invalid name. Check its configured name before running it again.</p>}
    {run.running && part && <div class="checks-live"><header><Dot status="running" /><b>{part.name}</b><span>what it does right now</span><Button control="stop-check" small tone="red" off={off} onClick={() => setAsk(true)} /></header>
      <pre>{logLines(log.text).slice(-4).join("\n") || part.tail?.slice(-4).join("\n") || (log.loading ? "Reading the log…" : "Nothing printed yet.")}</pre>
      {log.error && <p class="err" role="alert">{log.error} <button type="button" class="btn" onClick={log.retry}>Try again</button></p>}
    </div>}
    {run.running && !keyOf() && <p class="why" data-why>{LOOK}</p>}
    {run.running && state.age && <p class="why" data-why>Stop waits until the connection is back.</p>}
    {error && <p class="err" data-reason role="alert">{error}</p>}
    {passed.length > 0 && <Fold name={`checks-passed:${run.id}`} summary={<><Dot status="green" /><span>{plural(passed.length, "part")} passed</span><span>{passed.map((lane) => lane.name).join(", ")} ›</span></>}>
      {passed.map((lane) => <p key={lane.name}><b>{lane.name}</b> {clock(lane.seconds || 0)}{lane.usual != null ? `, usually ${clock(lane.usual)}` : ""}</p>)}
    </Fold>}
    {full && <Log key={place} {...{ run, name, place, log }} title={fullNameOf(run, state.rows)} choose={setPlace} onClose={() => setFull(false)} />}
    {ask && run.running && <Window label="Stop this check?" onClose={() => setAsk(false)}><h2>Stop this check?</h2><p>The running parts stop. Their output stays here.</p><div class="btns"><button type="button" class="btn" data-cancel onClick={() => setAsk(false)}>Keep running</button><button type="button" class="btn" data-tone="red" data-confirm ref={(el) => el?.toggleAttribute("disabled", off)} onClick={stop}>{busy ? "Stopping…" : "Stop"}</button></div></Window>}
  </section>;
}
