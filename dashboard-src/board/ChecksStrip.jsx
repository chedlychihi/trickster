// The running check under the needs (docs/specs/new-dashboard.md, values 4 and 11; dash-1, dash-5, dash-8): one line that says which parts
// passed and which runs now, with one time ("running 3 min, usually 18"); open, its parts side by side where they run together, what the
// running part says right now and Stop, which asks first. No check running: the newest one's result. The log of a part is read by the
// Checks page (#942); "Full log" leads to the old runs page until then.
import { useState } from "preact/hooks";
import { Strip } from "../shared/Strip.jsx";
import { Button } from "../shared/Button.jsx";
import { Dot } from "../shared/Dot.jsx";
import { Window } from "../shared/Window.jsx";
import { kindOf } from "../shared/kinds.js";
import { write } from "../shared/write.js";
import { titleOf, plural, span, clock } from "./words.js";

const dotOf = (lane) => { try { return kindOf("dot", "statuses", lane.status); } catch { return "waiting"; } }; // a part not started has no dot of its own: it waits
const nameOf = (run, rows) => { const row = run.story != null ? rows[run.story] : Object.values(rows).find((one) => run.branch && one.link?.branch === run.branch); return row ? titleOf(row) : run.branch || "Check"; };
/** The parts in the order they run: those that run together (one batch) stand in one group */
const groupsOf = (lanes) => lanes.reduce((groups, lane) => { const last = groups.at(-1); if (last && lane.batch != null && last[0].batch === lane.batch) last.push(lane); else groups.push([lane]); return groups; }, []);
const usualOf = (lanes) => (lanes.every((lane) => lane.usual) ? groupsOf(lanes).reduce((sum, group) => sum + Math.max(...group.map((lane) => lane.usual)), 0) : 0);
const resultOf = (run) => (run.lanes.some((lane) => lane.status === "stopped") ? "Stopped" : run.lanes.some((lane) => lane.status === "red") ? `${run.lanes.filter((lane) => lane.status === "red").length} of ${plural(run.lanes.length, "part")} failed` : "Passed");

function Lane({ lane }) {
  const time = lane.status === "green" ? clock(lane.seconds) : lane.status === "running" ? `${clock((Date.now() - (Date.parse(lane.startedAt) || Date.now())) / 1000)}${lane.usual ? ` / ~${clock(lane.usual)}` : ""}` : lane.status === "red" ? "failed" : lane.status === "stopped" ? "stopped" : "waits";
  return <div class="lane" data-lane={lane.name} data-status={lane.status}><Dot status={dotOf(lane)} title={lane.status} /><div><b>{lane.name}</b><span>{time}</span></div></div>;
}

export function ChecksStrip({ checks, rows, store, off }) {
  const [ask, setAsk] = useState(false), [error, setError] = useState("");
  const run = checks.find((one) => one.running), last = checks.filter((one) => !one.running);
  const before = (run ? last : last.slice(1)).slice(0, 3);
  const stop = async () => { setAsk(false); try { await write(`/api/checks/${run.id}/stop`, {}); setError(""); store.reload(); } catch (failed) { setError(failed.message); } };
  const history = before.length > 0 && (
    <div class="before"><h3>{run ? "Before this one" : "Earlier"}</h3>{before.map((one) => (
      <div class="past" key={one.id}><Dot status={one.lanes.some((lane) => lane.status === "red") ? "red" : one.lanes.some((lane) => lane.status === "stopped") ? "stopped" : "green"} /><b>{nameOf(one, rows)}</b><span>{resultOf(one)}, {span(Date.now() - Date.parse(one.at))} ago</span></div>))}</div>
  );
  if (!run) {
    const newest = last[0];
    return (
      <Strip name="Checks" plain={!history} lead="No check is running" time={newest ? `Last one ${resultOf(newest).toLowerCase()} ${span(Date.now() - Date.parse(newest.at))} ago` : ""}>{history}</Strip>
    );
  }
  const passed = run.lanes.filter((lane) => lane.status === "green").length, now = run.lanes.find((lane) => lane.status === "running");
  const usual = usualOf(run.lanes);
  const segments = run.lanes.map((lane) => (lane.status === "green" ? "green" : lane.status === "running" ? "amber" : lane.status === "red" ? "red" : null));
  return (
    <Strip name="Checks" segments={segments} said={<><b>{nameOf(run, rows)}</b><span class="soft">{passed} of {run.lanes.length} parts passed{now ? `, now the ${now.name} part` : ""}</span></>} time={`running ${span(Date.now() - Date.parse(run.at))}${usual ? `, usually ${span(usual * 1000)}` : ""}`}>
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
    </Strip>
  );
}
