// One row of Now or Earlier and, open, its tries and parts (docs/specs/story-window-checks.md, values 13 to 15). The look is the board's
// check row (checks-strip.css). Part names, lines and addresses come from GitHub: text only, the server passes this repository's links.
import { useState } from "preact/hooks";
import { StoryLine } from "../shared/StoryLine.jsx";
import { Lines } from "../shared/Lines.jsx";
import { Button } from "../shared/Button.jsx";
import { Icon } from "../shared/Icon.jsx";
import { Copy } from "../shared/Copy.jsx";
import { keyOf, LOOK, write } from "../shared/write.js";
import { plural, span } from "../shared/words.js";
import { durationOf, fullOf, hhmm, nameOf, partLabel, progressOf, reasonOf, triedOf, triesWords } from "./data.js";
import { useLog } from "./use-log.js";
import { Log } from "./Log.jsx";

const MARK = { failed: ["bad", "✕", "Failed"], passed: ["ok", "✓", "Passed"], running: ["work", "", "Running"], stopped: ["todo", "", "Stopped"] };
const WORD = { red: "failed", green: "passed", running: "running" };
const TONE = { red: "red", green: "green", running: "work" };
const SIGN = { failed: "✕", passed: "■", stopped: "–" };
const Mark = ({ state }) => { const [kind, sign, word] = MARK[state] || ["todo", "", "Not run"]; return <span class={`x-m ${kind}`} role="img" aria-label={word} title={word}>{sign}</span>; };
const since = (iso) => Math.max(0, Date.now() - (Date.parse(iso) || Date.now()));
const timeOfPart = (part) => (part.status === "running" ? span(since(part.startedAt)) : part.status === "waiting" ? "waits" : part.status === "stopped" ? "stopped" : durationOf(part.seconds));

const id = (part) => `${part.source} ${part.system || ""} ${part.name}`;
/** A try's own parts; a running GitHub try adds none until a workflow ends, so the red ones known from before stay with it */
function partsOf(row, one) {
  const own = one.parts.map((part) => ({ ...part, source: one.source }));
  if (!one.running || one.source !== "github") return own;
  return [...own, ...row.all.filter((part) => part.status === "red" && !own.some((each) => id(each) === id(part))).map((part) => ({ ...part, before: true }))];
}
const OnGitHub = ({ url, says = "Open on GitHub" }) => url && <a class="btn" data-small href={url} target="_blank" rel="noreferrer">{says}</a>;

function LogWindow({ one, place, name, choose, onClose }) {
  const log = useLog(one.id, place, true);
  return <Log run={{ id: one.id, lanes: one.parts, running: one.running }} {...{ name, place, log, choose, onClose }} title={name} />;
}

/** The chosen part of the open row: its test lines, or the reason and the command */
function Said({ one, part, all, full, stop }) {
  const [copied, setCopied] = useState("");
  const pc = one.source === "pc", red = part.status === "red", running = part.status === "running";
  const lines = running ? part.tail : red ? part.got?.lines : undefined;
  const copy = async () => { try { await navigator.clipboard.writeText(lines.join("\n")); setCopied("Copied"); } catch { setCopied("Not copied"); } };
  const url = part.url || one.url;
  const open = pc ? <Button control="full-log" small onClick={() => full(part.place)} /> : <OnGitHub url={url} says={part.before ? "Open the failed run" : undefined} />;
  if (!running && !lines?.length) {
    const why = red ? reasonOf(part) : { say: part.status === "green" ? "passed." : part.status === "waiting" ? "waits to run." : "did not run." };
    return <div class="checks-said">
      <p><b>{partLabel(part, all)}</b> {why.say}</p>
      {why.command && <Copy row text={why.command} />}
      <div>{open}</div>
    </div>;
  }
  const say = running ? (pc ? `Running ${part.name}` : "GitHub gives the lines when the part ends.") : <span class="t-bad">{part.got?.test ? "Tests failed" : "The last lines of the log"}</span>;
  const acts = <>
    {lines?.length > 0 && <Button small control="copy-log" onClick={copy}><Icon name="copy" size={12} /> <span role="status">{copied || "Copy"}</span></Button>}
    {open}
    {running && pc && stop}
  </>;
  const again = red && reasonOf({ ...part, reason: undefined }).command;
  return <div>
    <Lines key={partLabel(part, all)} say={say} acts={acts} lines={lines || []} test={!running && part.got?.test} running={running} />
    {again && <Copy row text={again} />}
  </div>;
}

function Panel({ row, state, store, chosenTry }) {
  const [picked, setPicked] = useState(null), [chosen, setChosen] = useState(null), [passedOpen, setPassedOpen] = useState(false);
  const [ask, setAsk] = useState(false), [error, setError] = useState(""), [log, setLog] = useState(null);
  const live = row.tries.findLastIndex((each) => each.running); // what runs is what one came for
  const at = Math.min(picked ?? (chosenTry >= 0 ? chosenTry : live >= 0 ? live : row.tries.length - 1), row.tries.length - 1);
  const one = row.tries[at], newest = at === row.tries.length - 1;
  // the newest try shows what counts now, per part; an older one what it ran
  const parts = newest && !one.running ? row.all : partsOf(row, one);
  const onGitHub = one.running && one.source === "github";
  const first = (part) => (part.status === "red" ? 0 : part.status === "running" ? 1 : 2);
  const sorted = [...parts].sort((a, b) => first(a) - first(b));
  const shown = sorted.filter((part) => first(part) < 2), rest = sorted.filter((part) => first(part) === 2);
  const part = sorted.find((each) => id(each) === chosen) || sorted[0];
  const from = part && (row.tries.findLast((each) => each.source === part.source && each.parts.some((other) => other.name === part.name && other.system === part.system && other.status === part.status)) || one);
  const off = Boolean(state.age) || !keyOf();
  const halt = async () => {
    setAsk(false); setError("");
    try { await write(`/api/checks/${encodeURIComponent(one.id)}/stop`, {}); store.reload(); } catch (failed) { setError(failed.message); }
  };
  const stop = ask
    ? <><span>Stop this check?</span><button type="button" class="btn" data-small data-tone="red" data-confirm onClick={halt}>Stop</button><button type="button" class="btn" data-small data-cancel onClick={() => setAsk(false)}>Keep running</button></>
    : <Button control="stop-check" small tone="red" off={off} onClick={() => setAsk(true)} />;
  const item = (each) => <li key={id(each)}><button type="button" data-failed-part={each.status === "red" ? each.name : undefined} data-status={each.status} aria-pressed={each === part} onClick={() => setChosen(id(each))}>
    <Mark state={WORD[each.status]} /><span title={each.name}>{partLabel(each, parts)}</span><small>{timeOfPart(each)}</small></button></li>;
  const passed = rest.filter((each) => each.status === "green").length;
  return <div class="checks-open" data-row-open>
    {row.tries.length > 1 && <div class="checks-try"><span>Try {at + 1} of {row.tries.length}, {hhmm(one.at)}</span>
      <button type="button" class="btn" data-small data-try aria-label="Earlier try" disabled={at === 0} onClick={() => setPicked(at - 1)}>‹</button>
      <button type="button" class="btn" data-small data-try aria-label="Later try" disabled={newest} onClick={() => setPicked(at + 1)}>›</button></div>}
    {onGitHub && <div class="checks-said"><p>Running on GitHub.</p><div><OnGitHub url={one.url} /></div></div>}
    {part ? <div class="pn" data-alone={parts.length === 1 ? "" : undefined}>
      {parts.length > 1 && <ul>
        {shown.map(item)}
        {rest.length > 0 && <li><button type="button" class="checks-rest" data-passed aria-expanded={passedOpen} onClick={() => setPassedOpen(!passedOpen)}><Icon name="right" size={12} /><span>{passed === rest.length ? `${passed} passed` : `${passed} passed, ${one.running ? `${rest.length - passed} to go` : plural(rest.length - passed, "other")}`}</span></button></li>}
        {(passedOpen || !shown.length) && rest.map(item)}
      </ul>}
      <div data-failed-part={parts.length === 1 && part.status === "red" ? part.name : undefined}><Said one={from} part={part} all={parts} full={(place) => setLog({ one: from, place })} stop={stop} /></div>
    </div> : !onGitHub && <div class="checks-said"><p>No part ran to an end.</p>{one.source === "github" && <div><OnGitHub url={one.url} /></div>}</div>}
    {one.running && one.source === "pc" && part?.status !== "running" && <div class="checks-said"><div>{stop}</div></div>}
    {one.running && one.source === "pc" && !keyOf() && <p class="why" data-why>{LOOK}</p>}
    {one.running && state.age && <p class="why" data-why>Stop waits until the connection is back.</p>}
    {error && <p class="err" data-reason role="alert">{error}</p>}
    {log && <LogWindow {...log} name={log.one.parts[log.place].name} choose={(place) => setLog({ ...log, place })} onClose={() => setLog(null)} />}
  </div>;
}

/** `now`: a row of Now, else of Earlier */
export function Row({ row, now, open, toggle, state, store, chosenRun }) {
  const running = row.tries.findLast((one) => one.running);
  const parts = running ? partsOf(row, running) : row.all;
  const one = running || row.tries.at(-1);
  const result = running ? "running" : row.result;
  const marks = row.tries.filter((each) => !each.running);
  const text = progressOf({ ...row, running: Boolean(running) }, parts);
  const facts = [
    row.story ? `#${row.story}` : row.main ? undefined : "no story",
    now && row.result === "failed" && row.since ? `red since ${hhmm(row.since)}` : undefined,
    row.pr ? `PR ${row.pr}` : undefined,
    row.older ? "older commit" : undefined,
    !row.main && triesWords(row.tries) && <>{triesWords(row.tries)} <span class="checks-marks" aria-hidden="true">{marks.map((each) => <i key={each.id} data-result={triedOf(each)}>{SIGN[triedOf(each)]}</i>)}</span></>,
  ];
  const mark = { "data-story": row.story, "data-branch": row.story ? undefined : row.branch, "data-result": result, ...(now ? { "data-now-row": "" } : { "data-check-row": "" }) };
  const time = running ? `since ${hhmm(one.at)}` : [hhmm(one.at), now ? durationOf(one.seconds) : ""].filter(Boolean).join(" · ");
  return <details {...mark} data-glide class="c-ck row-line" open={open}>
    <summary data-row-toggle onClick={(event) => { if (event.target.closest?.("a")) return; event.preventDefault(); toggle(); }}>
      <StoryLine own line={false} id={row.story ?? null} title={nameOf(row)} full={fullOf(row)} lead={<span class="ck-tile" data-state={result === "failed" ? "red" : undefined}><Mark state={result} /></span>} facts={facts} />
      <span class="prog"><span class="segs" role="img" aria-label={text}>{parts.map((part, at) => <i key={at} data-tone={TONE[part.status]} />)}</span><span class={result === "failed" ? "t-bad" : undefined} title={text}>{text}</span></span>
      <span class="src"><span class="ck-src"><Icon name={one.source === "github" ? "branch" : "activity"} size={15} /></span><span class="b"><span>{one.source === "github" ? "GitHub" : "This PC"}</span><span>{time}</span></span></span>
      <span class="chev"><Icon name="right" size={14} /></span>
    </summary>
    {open && <Panel row={row} state={state} store={store} chosenTry={chosenRun ? row.tries.findIndex((each) => each.ids.includes(chosenRun)) : -1} />}
  </details>;
}
