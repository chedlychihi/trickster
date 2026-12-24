// The Checks section (docs/specs/board-agents-checks.md, "Checks"): the running and red checks of this PC and of GitHub, red first. A row's
// title opens the story, the rest of the line the check: its parts at the left, the lines of the chosen part at the right. One row is open at
// a time and stays so over a reload. A check's name and address come from GitHub: names are text, only a github.com address is a link.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Section, Segments } from "../Section.jsx";
import { CutList } from "../ListFoot.jsx";
import { useRows, shownOf } from "../sizes.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Lines } from "../../shared/Lines.jsx";
import { Button } from "../../shared/Button.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { Window } from "../../shared/Window.jsx";
import { write } from "../../shared/write.js";
import { useDone } from "../../shared/motion.js";
import { plural, span, titleOf } from "../../shared/words.js";
import { cutTitle } from "../../shared/title.js";

const ROW = 51, MANY = 5;
const TONE = { red: "red", running: "work", green: "green" };
const MARK = { red: ["bad", "✕", "Failed"], running: ["work", "", "Running"], green: ["ok", "✓", "Passed"] };
const Mark = ({ state }) => { const done = useDone(state === "green"), [kind, sign, word] = MARK[state] || ["todo", "", state === "skipped" ? "Skipped" : "Not run"]; return <span ref={done} class={`x-m ${kind}`} role="img" aria-label={word} title={word}>{sign}</span>; };
const since = (iso) => Math.max(0, Date.now() - (Date.parse(iso) || Date.now()));
const link = (url) => { try { const at = new URL(url); return at.protocol === "https:" && at.host === "github.com" ? url : null; } catch { return null; } };
const hhmm = (iso) => { const at = new Date(iso); return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`; };
const nameOf = (one) => titleOf(one.title ? one : null) || cutTitle(one.branch) || "Check";
const fullOf = (one) => one.title || one.branch || "Check";

const stateOfLane = (lane, running) => (lane.status === "waiting" || (!running && lane.status === "running") ? "waiting" : lane.status);
/** This PC's and GitHub's checks in one shape, red first, then the newest */
function rowsOf(meta) {
  const local = (meta.boardChecks || []).map((run) => {
    const parts = run.lanes.map((lane) => ({ ...lane, state: stateOfLane(lane, run.running) }));
    return { ...run, key: `pc-${run.id}`, source: "This PC", parts, state: !run.running && parts.some((part) => part.state === "red") ? "red" : "running", startedAt: run.at };
  });
  const github = (meta.prChecks?.rows || []).map((row) => ({ ...row, key: `pr-${row.pr}`, source: "GitHub" }));
  return [...local, ...github].sort((a, b) => (b.state === "red") - (a.state === "red") || (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0));
}

function progressOf(row) {
  const count = (state) => row.parts.filter((part) => part.state === state).length, all = row.parts.length;
  if (row.state === "red") return `${count("red")} of ${all} failed`;
  const now = row.parts.find((part) => part.state === "running");
  return `${count("green") + count("skipped")} of ${all} passed${now ? `, now: ${now.name}` : ""}`;
}
const timeOf = (row) => (row.state === "red" ? `${span(since(row.endedAt || row.startedAt))} ago`
  : row.usual ? `${Math.floor(since(row.startedAt) / 60000)} of ~${Math.max(1, Math.round(row.usual / 60))} min` : span(since(row.startedAt)));
const partTime = (part) => (part.state === "running" ? span(since(part.startedAt)) : part.state === "waiting" ? "waits" : part.state === "stopped" ? "stopped" : part.seconds ? span(part.seconds * 1000) : "");

/** What the head line says and the lines under it */
function viewOf(row, part) {
  if (part.state === "running") {
    if (row.source === "GitHub") return { say: "GitHub gives the lines when the part ends." };
    return part.tail?.length ? { say: "Newest lines of the log", lines: part.tail, running: true } : { say: "Nothing printed yet." };
  }
  if (part.state !== "red") return { say: part.state === "green" ? `Passed${part.seconds ? ` in ${partTime(part)}` : ""}` : part.state === "skipped" ? "Skipped." : "Not run yet." };
  const got = row.source === "GitHub" ? (part.name === row.failed ? row.lines : null) : part.lines;
  if (got === undefined && row.source === "GitHub" && link(row.url)?.includes("/job/")) return { say: "Reading its lines" };
  if (!got?.lines.length) return { say: `${part.name}: its lines could not be read.`, again: got === null && row.source === "GitHub" && part.name === row.failed };
  const failed = got.failed || (got.test ? 1 : 0);
  const say = failed ? <><span class="t-bad">{plural(failed, "test")} failed</span>{got.passed !== undefined && `, ${got.passed} passed`}</> : "The last lines of the log";
  return { say, lines: got.lines, test: got.test };
}

function Panel({ row, off, stop, reread, onHeight }) {
  const start = row.parts.find((part) => part.state === "red" && part.name === row.failed) || row.parts.find((part) => part.state === "red") || row.parts.find((part) => part.state === "running") || row.parts[0];
  const [chosen, setChosen] = useState(null), [all, setAll] = useState(false), [copied, setCopied] = useState(""), box = useRef(null);
  const part = row.parts.find((one) => one.name === chosen) || start;
  useLayoutEffect(() => { onHeight(box.current?.offsetHeight ? box.current.offsetHeight + 18 : 0); }); // 18: the open row's margins and outline
  if (!part) return <div class="pn" ref={box} />;
  const first = (one) => (one.state === "red" ? 0 : one.state === "running" ? 1 : 2);
  const many = row.parts.length > MANY && !all;
  const shown = many ? [...row.parts].sort((a, b) => first(a) - first(b)).filter((one) => first(one) < 2 || one === part) : row.parts;
  const rest = row.parts.filter((one) => !shown.includes(one));
  const words = [["green", "passed"], ["skipped", "skipped"], ["waiting", "waiting"], ["stopped", "stopped"]].map(([state, word]) => [rest.filter((one) => one.state === state).length, word]).filter(([n]) => n).map(([n, word]) => `${n} ${word}`);
  const move = (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const next = step && shown[shown.indexOf(part) + step];
    if (!next) return;
    event.preventDefault();
    setChosen(next.name);
    event.currentTarget.querySelectorAll("button")[shown.indexOf(next)]?.focus();
  };
  const { again, ...view } = viewOf(row, part), url = link(part.url || row.url);
  const copy = async () => { try { await navigator.clipboard.writeText(view.lines.join("\n")); setCopied("Copied"); } catch { setCopied("Not copied"); } };
  const acts = <>
    {again && <button type="button" class="btn" data-small onClick={reread}>Try again</button>}
    {view.lines && <Button small control="copy-log" onClick={copy}><Icon name="copy" size={12} /> <span role="status">{copied || "Copy"}</span></Button>}
    {row.source === "GitHub" ? url && <a class="btn" data-small href={url} target="_blank" rel="noreferrer">Open on GitHub</a>
      : <><a class="btn" data-small href={`/checks?run=${encodeURIComponent(row.id)}`}>Full log</a>{row.state === "running" && <Button control="stop-check" small tone="red" off={off} onClick={() => stop(row.id)} />}</>}
  </>;
  return <div class="pn" ref={box}>
    <ul onKeyDown={move}>
      {shown.map((one, at) => <li key={`${one.name} ${at}`}><button type="button" data-lane={one.name} data-status={one.state} aria-pressed={one === part} onClick={() => setChosen(one.name)}><Mark state={one.state} /><span title={one.name}>{one.name}</span><small>{partTime(one)}</small></button></li>)}
      {words.length > 0 && <li><button type="button" class="rest" onClick={() => setAll(true)}><Icon name="right" size={12} /><span>{words.join(", ")}</span></button></li>}
    </ul>
    <Lines key={part.name} {...view} acts={acts} />
  </div>;
}

function Row({ row, open, toggle, off, stop, reread, onHeight }) {
  const text = progressOf(row);
  return <details class="c-ck" data-check={row.key} open={open}>
    <summary onClick={(event) => { if (event.target.closest?.("a")) return; event.preventDefault(); toggle(); }}>
      <StoryLine id={row.story ?? null} title={nameOf(row)} full={fullOf(row)} lead={<span class="ck-tile" data-state={row.state}><Mark state={row.state} /></span>} facts={[row.story && `#${row.story}`]} />
      <span class="prog"><span class="segs" role="img" aria-label={text}>{row.parts.map((part, at) => <i key={at} data-tone={TONE[part.state]} />)}</span><span class={row.state === "red" ? "t-bad" : undefined}>{text}</span></span>
      <span class="src"><span class="ck-src"><Icon name={row.source === "GitHub" ? "branch" : "activity"} size={15} /></span><span class="b"><span>{row.source}</span><span>{timeOf(row)}</span></span></span>
      <span class="chev"><Icon name="right" size={14} /></span>
    </summary>
    {open && <Panel row={row} off={off} stop={stop} reread={reread} onHeight={onHeight} />}
  </details>;
}

const openKey = () => `trickster-check-open:${document.getElementById("app")?.getAttribute("data-project") ?? ""}`;
function useOpenRow() {
  const [open, set] = useState(() => { try { return localStorage.getItem(openKey()); } catch { return null; } });
  return [open, (key) => { set(key); try { localStorage.setItem(openKey(), key ?? ""); } catch { /* no storage: it lasts until the page closes */ } }];
}

export function ChecksStrip({ meta, store, off }) {
  const rows = rowsOf(meta), size = useRows("checks", rows.length);
  const [open, setOpen] = useOpenRow(), [height, setHeight] = useState(0);
  const [ask, setAsk] = useState(null), [error, setError] = useState("");
  const stop = async () => { const id = ask; setAsk(null); try { await write(`/api/checks/${id}/stop`, {}); setError(""); store.reload(); } catch (failed) { setError(failed.message); } };
  // a fresh read of GitHub, then of the state; a failure leaves what is shown
  const reread = async () => { try { await fetch("/api/state?reread=checks"); } catch { return; } store.reload(); };

  const unread = meta.prChecks?.failed, reds = rows.filter((row) => row.state === "red").length, running = rows.length - reds;
  const passed = meta.passedToday || {}, first = rows[0], last = !first && passed.last;
  const notRead = unread && <span>GitHub not read{meta.prChecks.readAt ? ` since ${hhmm(meta.prChecks.readAt)}` : ""}</span>;
  const words = [reds > 0 && <span class="t-bad">{reds} red</span>, running > 0 && <span>{running} running</span>, notRead].filter(Boolean);
  const answer = words.length ? words.map((word, at) => <>{at > 0 && ", "}{word}</>) : passed.last ? "All green" : "Nothing running";
  const where = ["GitHub", "This PC"].map((source) => [rows.filter((row) => row.source === source).length, source]).filter(([n]) => n)
    .map(([n, source]) => `${n} on ${source === "GitHub" ? source : "this PC"}`).join(", ");
  const caption = where || (passed.last ? `${passed.count} passed today` : undefined);
  const said = first && (first.state === "red" ? `red for ${span(since(first.endedAt || first.startedAt))}` : `running ${span(since(first.startedAt))}`);
  const lead = (first || last) && <StoryLine line={false} id={(first || last).story ?? null} title={nameOf(first || last)} full={fullOf(first || last)} lead={<Mark state={first ? first.state : "green"} />}
    facts={[(first || last).story && `#${(first || last).story}`, first ? <span class={first.state === "red" ? "t-bad" : undefined}>{said}</span> : `passed ${span(since(last.at))} ago`]} />;

  return (
    <Section name="checks" title="Checks" strip red={reds > 0} inert={!rows.length} answer={answer} bar={rows.length > 0 && <Segments tones={rows.map((row) => TONE[row.state])} />}
      caption={caption} lead={{ closed: lead }} size={rows.length ? size : null} sizeSay={`${shownOf(rows.length, size.value)} of ${rows.length} rows`}>
      {rows.length > 0 && <CutList count={rows.length} rows={size.value} row={ROW} extra={rows.some((row) => row.key === open) ? height : 0}>
        {rows.map((row) => <Row key={row.key} row={row} open={row.key === open} toggle={() => setOpen(row.key === open ? null : row.key)} off={off} stop={setAsk} reread={reread} onHeight={setHeight} />)}
      </CutList>}
      {error ? <p class="err" data-reason>{error}</p> : null}
      {ask && (
        <Window label="Stop this check?" onClose={() => setAsk(null)}>
          <h2 class="dialog-h">Stop this check?</h2>
          <p>The parts that run now stop. Nothing already finished is lost.</p>
          <div class="btns"><button type="button" class="btn" data-cancel onClick={() => setAsk(null)}>Keep it running</button><button type="button" class="btn" data-tone="red" data-confirm onClick={stop}>Stop the check</button></div>
        </Window>
      )}
    </Section>
  );
}
