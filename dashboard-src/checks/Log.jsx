// Only 200 lines have DOM nodes. Spacers keep the full scroll range; find and failure navigation bring any line into that window.
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Window } from "../shared/Window.jsx";
import { Button } from "../shared/Button.jsx";
import { failedLine, logLines } from "./data.js";

const LIMIT = 200, HEIGHT = 21;
export function Log({ run, name, title, place, log, choose, onClose }) {
  const [query, setQuery] = useState(""), [current, setCurrent] = useState(null), [start, setStart] = useState(null), [copyResult, setCopyResult] = useState("");
  const box = useRef(null), scroll = useRef(false), matchAt = useRef(-1);
  const lines = useMemo(() => logLines(log.text), [log.text]);
  const failures = useMemo(() => lines.flatMap((line, at) => failedLine(line) ? [at] : []), [lines]);
  const matches = useMemo(() => query ? lines.flatMap((line, at) => line.toLowerCase().includes(query.toLowerCase()) ? [at] : []) : [], [lines, query]);
  const last = Math.max(0, lines.length - LIMIT), from = start == null ? last : Math.min(start, last), until = Math.min(lines.length, from + LIMIT);
  const jump = (at) => { scroll.current = true; setStart(Math.max(0, Math.min(last, at - 8))); };
  const failure = (direction) => {
    if (!failures.length) return;
    const now = failures.indexOf(current);
    const next = failures[(now < 0 ? direction > 0 ? 0 : failures.length - 1 : (now + direction + failures.length) % failures.length)];
    setCurrent(next); jump(next);
  };
  const find = (value) => {
    setQuery(value); matchAt.current = -1;
    if (!value) return;
    const at = lines.findIndex((line) => line.toLowerCase().includes(value.toLowerCase()));
    if (at >= 0) { matchAt.current = at; jump(at); }
  };
  const nextMatch = (event) => {
    if (event.key !== "Enter" || !matches.length) return;
    event.preventDefault();
    const next = event.shiftKey ? matches.findLast((at) => at < matchAt.current) ?? matches.at(-1) : matches.find((at) => at > matchAt.current) ?? matches[0];
    matchAt.current = next; jump(next);
  };
  useLayoutEffect(() => {
    if (!box.current) return;
    if (start == null || scroll.current) {
      box.current.scrollTop = start == null ? Math.max(0, lines.length * HEIGHT - (box.current.clientHeight || 340)) : from * HEIGHT;
      scroll.current = false;
    }
  }, [from, start, lines.length]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(log.text); setCopyResult("Copied"); }
    catch { setCopyResult("The browser did not allow copying. Select the log and press Ctrl C."); }
  };
  const total = lines.length.toLocaleString("en-US"), empty = !lines.length && !log.loading && !log.error;
  const status = current != null ? `Failure ${failures.indexOf(current) + 1} of ${failures.length}, line ${(current + 1).toLocaleString("en-US")} of ${total}` : empty ? "Nothing has printed yet" : `${total} lines${log.running ? ", live" : ""}`;
  return <Window log label={`${name} log`} onClose={onClose}>
    <header class="checks-log-head"><h2 title={title}>{name}</h2><label><span class="vh">Part</span><select aria-label="Log part" value={place} onChange={(event) => choose(Number(event.currentTarget.value))}>{run.lanes.map((part, at) => <option value={at} key={part.name}>{part.name}</option>)}</select></label>
      <label class="checks-find"><span class="vh">Find in the log</span><input data-find placeholder="Find in the log" value={query} onInput={(event) => find(event.currentTarget.value)} onKeyDown={nextMatch} /></label>
      <Button control="copy-log" off={log.loading && !log.text} onClick={copy} /><button type="button" class="btn" aria-label="Close log" onClick={onClose}>×</button></header>
    <div class="checks-log" data-log ref={box} role="log" aria-label="Part output" tabindex="0" onScroll={(event) => {
      const el = event.currentTarget;
      const at = Math.max(0, Math.floor(el.scrollTop / HEIGHT));
      setStart(el.scrollHeight - el.clientHeight - el.scrollTop < HEIGHT ? null : Math.min(last, at));
    }}>
      <div aria-hidden="true" style={{ height: `${from * HEIGHT}px` }} />
      {lines.slice(from, until).map((line, index) => { const at = from + index; return <div data-log-line data-line={at + 1} data-failure={failedLine(line) ? "" : undefined} data-match={query && line.toLowerCase().includes(query.toLowerCase()) ? "" : undefined} data-current={current === at ? "" : undefined} key={at}><span aria-hidden="true">{at + 1}</span><code>{line || " "}</code></div>; })}
      <div aria-hidden="true" style={{ height: `${(lines.length - until) * HEIGHT}px` }} />
    </div>
    {empty && <p class="hint" data-log-empty role="status">Nothing has printed yet. Lines appear here as the part writes them.</p>}
    {log.loading && !log.text && <p role="status">Reading the log…</p>}
    {log.error && <p class="err" role="alert">{log.error} <button type="button" class="btn" onClick={log.retry}>Try again</button></p>}
    {copyResult && <p class="hint" role="status">{copyResult}</p>}
    <footer class="checks-log-foot"><span data-log-status aria-live="polite">{query ? `${matches.length} matches · ` : ""}{status}</span><Button small control="prev-failure" off={!failures.length} onClick={() => failure(-1)} /><Button small control="next-failure" off={!failures.length} onClick={() => failure(1)} /></footer>
  </Window>;
}
