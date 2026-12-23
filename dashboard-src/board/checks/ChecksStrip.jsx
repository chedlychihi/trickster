// The running check under the needs (docs/specs/new-dashboard.md, values 4 and 11; dash-1, dash-5, dash-8): one line that says which parts
// passed and which runs now, with one time ("running 3 min, usually 18"); open, its parts side by side where they run together, what the
// running part says right now and Stop, which asks first. No check running: the newest one's result. The log of a part is read by the
// Checks page (#942); "Full log" leads to the old runs page until then.
import { useState } from "preact/hooks";
import { Section, Segments } from "../Section.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Button } from "../../shared/Button.jsx";
import { Dot } from "../../shared/Dot.jsx";
import { Window } from "../../shared/Window.jsx";
import { kindOf } from "../../shared/kinds";
import { write } from "../../shared/write.js";
import { plural, span, clock, titleOf } from "../../shared/words.js";
import { nameOf, fullNameOf } from "../../checks/data.js";

const dotOf = (lane) => { try { return kindOf("dot", "statuses", lane.status); } catch { return "waiting"; } }; // a part not started has no dot of its own: it waits
/** The parts in the order they run: those that run together (one batch) stand in one group */
const groupsOf = (lanes) => lanes.reduce((groups, lane) => { const last = groups.at(-1); if (last && lane.batch != null && last[0].batch === lane.batch) last.push(lane); else groups.push([lane]); return groups; }, []);
const usualOf = (lanes) => (lanes.every((lane) => lane.usual) ? groupsOf(lanes).reduce((sum, group) => sum + Math.max(...group.map((lane) => lane.usual)), 0) : 0);
const resultOf = (run) => (run.lanes.some((lane) => lane.status === "stopped") ? "Stopped" : run.lanes.some((lane) => lane.status === "red") ? `${run.lanes.filter((lane) => lane.status === "red").length} of ${plural(run.lanes.length, "part")} failed` : "Passed");

function Lane({ lane }) {
  const time = lane.status === "green" ? clock(lane.seconds) : lane.status === "running" ? `${clock((Date.now() - (Date.parse(lane.startedAt) || Date.now())) / 1000)}${lane.usual ? ` / ~${clock(lane.usual)}` : ""}` : lane.status === "red" ? "failed" : lane.status === "stopped" ? "stopped" : "waits";
  return <div class="lane" data-lane={lane.name} data-status={lane.status}><Dot status={dotOf(lane)} title={lane.status} /><div><b>{lane.name}</b><span>{time}</span></div></div>;
}

const redOf = (run) => !run.running && run.lanes.some((lane) => lane.status === "red");
/** The header from the newest run of each branch: red first, then running; with neither, how the last one ended */
function headerOf(checks, rows) {
  const branchOf = (run) => run.branch || run.id;
  const newest = checks.filter((run, at) => checks.findIndex((one) => branchOf(one) === branchOf(run)) === at);
  const open = new Set(Object.values(rows).map((row) => row.link?.branch).filter(Boolean));
  const red = newest.filter((run) => redOf(run) && (run === checks[0] || open.has(run.branch))), running = checks.filter((run) => run.running);
  const shown = red[0] || running[0] || checks[0];
  const row = shown && Object.values(rows).find((one) => one.link?.branch && one.link.branch === shown.branch);
  const said = shown && (red[0] ? `red for ${span(Date.now() - Date.parse(shown.at))}` : shown.running ? `running ${span(Date.now() - Date.parse(shown.at))}` : `${resultOf(shown).toLowerCase()} ${span(Date.now() - Date.parse(shown.at))} ago`);
  const sign = shown && (red[0] ? <span class="x-m bad">✕</span> : shown.running ? <span class="x-m work" /> : redOf(shown) ? <span class="x-m bad">✕</span> : <span class="x-m ok">✓</span>);
  const lead = shown && <StoryLine line={false} id={row?.id ?? null} title={row ? titleOf(row) : nameOf(shown, rows)} full={fullNameOf(shown, rows)} lead={sign}
    facts={[row && `#${row.id}`, <span class={red[0] ? "t-bad" : undefined}>{said}</span>]} />;
  const words = [red.length > 0 && <span class="t-bad">{red.length} red</span>, running.length > 0 && `${running.length} running`].filter(Boolean);
  const answer = words.length ? words.map((word, at) => <>{at > 0 && ", "}{word}</>) : "None running";
  const tones = words.length ? [...red.map(() => "red"), ...running.map(() => "work")] : shown ? [redOf(shown) ? "red" : "green"] : [];
  const caption = words.length ? `${tones.length} on this PC` : shown ? `the last one ${resultOf(shown).toLowerCase() === "passed" ? "passed" : resultOf(shown) === "Stopped" ? "was stopped" : "failed"}` : undefined;
  return { red: red.length > 0, lead, answer, tones, caption };
}

export function ChecksStrip({ meta, rows, store, off }) {
  const checks = meta.checks || [];
  const [ask, setAsk] = useState(false), [error, setError] = useState("");
  const run = checks.find((one) => one.running), last = checks.filter((one) => !one.running);
  const before = last.slice(0, 3); // idle: the newest one stands first, so there is something to open
  const stop = async () => { setAsk(false); try { await write(`/api/checks/${run.id}/stop`, {}); setError(""); store.reload(); } catch (failed) { setError(failed.message); } };
  const history = before.length > 0 && (
    <div class="before"><h3>{run ? "Before this one" : "Earlier"}</h3>{before.map((one) => (
      <div class="past" key={one.id}><Dot status={one.lanes.some((lane) => lane.status === "red") ? "red" : one.lanes.some((lane) => lane.status === "stopped") ? "stopped" : "green"} /><b title={fullNameOf(one, rows)}>{nameOf(one, rows)}</b><span>{resultOf(one)}, {span(Date.now() - Date.parse(one.at))} ago</span></div>))}</div>
  );
  const { red, lead, answer, tones, caption } = headerOf(checks, rows);
  if (!run) {
    return <Section name="checks" title="Checks" strip red={red} inert={!history} answer={answer} bar={tones.length > 0 && <Segments tones={tones} />} caption={caption} lead={{ closed: lead }}>{history}</Section>;
  }
  const now = run.lanes.find((lane) => lane.status === "running");
  return (
    <Section name="checks" title="Checks" strip red={red} answer={answer} bar={<Segments tones={tones} />} caption={caption} lead={{ closed: lead }}>
      <div class="lanes">{groupsOf(run.lanes).map((group, at) => <div class="group" key={at}>{group.map((lane) => <Lane key={lane.name} lane={lane} />)}</div>)}</div>
      {now && (
        <div class="live-log">
          <div class="live-h"><Dot status="running" /><b>{now.name}</b><span>{now.line || "what it does right now"}</span>
            <a class="btn" data-small href="/runs">Full log</a><Button control="stop-check" small tone="red" off={off} onClick={() => setAsk(true)} /></div>
          <pre class="tail">{(now.tail || []).slice(-4).join("\n") || "Nothing printed yet."}</pre>
          {error ? <p class="err" data-reason>{error}</p> : null}
        </div>
      )}
      {history}
      {ask && (
        <Window label="Stop this check?" onClose={() => setAsk(false)}>
          <h2 class="dialog-h">Stop this check?</h2>
          <p>The parts that run now stop. Nothing already finished is lost.</p>
          <div class="btns"><button type="button" class="btn" data-cancel onClick={() => setAsk(false)}>Keep it running</button><button type="button" class="btn" data-tone="red" data-confirm onClick={stop}>Stop the check</button></div>
        </Window>
      )}
    </Section>
  );
}
