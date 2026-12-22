// Done under the Board (docs/specs/new-dashboard.md, value 5; dash-7, dash-28; docs/specs/keep-light.md, value 3): the finished stories
// by day in plain words, "since you left" as the first choice when the browser knows when the owner last looked, and one line of numbers:
// finished, agent runs, problems the reviewers caught (the server's `numbers`). The rows are read when Done is seen, 30 at a time.
import { useRef } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { dayWords, plural, startOfDay, titleOf } from "../../shared/words.js";
import { aboutOf } from "../data.js";
import { useDone } from "./use-done.js";

const DAY = 86400000;
const RANGES = [["since", "Since you left"], ["7d", "7 days"], ["all", "All"]];

/** The server's rows, newest first, by day: [[day start or 0 for no finish time, [row]]] */
function byDay(rows) {
  const days = new Map();
  for (const row of rows) {
    const day = row.doneAt ? startOfDay(Date.parse(row.doneAt)) : 0;
    days.set(day, [...(days.get(day) || []), row]);
  }
  return [...days];
}

const Failed = ({ more, what, retry }) => <p class="doc-failed" data-more={more || undefined} role="alert"><Icon name="alert" size={18} /> Could not load {what} · <button type="button" class="lk" data-retry onClick={retry}>Try again</button></p>;
const Waiting = ({ rows }) => <div class="day" aria-hidden="true"><div class="sk done-wait-day" /><div class="tb done-wait">{Array.from({ length: rows }, (_, n) => <div key={n} class="sk" />)}</div></div>;

export function Done({ total, numbers, base, range, onRange, now, doneRef }) {
  const own = useRef(null);
  const list = useDone(own, range, base, total);
  const wide = range === "since" ? (now - base <= DAY ? "today" : now - base <= 7 * DAY ? "days7" : "days30") : "days7";
  return (
    <section class="done" data-done ref={(el) => { own.current = el; if (doneRef) doneRef.current = el; }}>
      <div class="done-h">
        <h2>Done<span>{plural(total, "story", "stories")}</span></h2>
        <div class="seg" role="group" aria-label="Range">
          {RANGES.filter(([id]) => id !== "since" || base > 0).map(([id, label]) => <button key={id} type="button" data-done-range={id} aria-pressed={range === id} onClick={() => onRange(id)}>{label}</button>)}
        </div>
      </div>
      {list.failed && <Failed what="finished stories" retry={list.retry} />}
      {!list.rows && !list.failed && <><div class="sk done-wait-sum" aria-hidden="true" /><Waiting rows={3} /></>}
      {list.rows && <>
        <p class="sum" data-done-sum>
          <b>{list.total} finished</b>{range !== "all" && numbers ? <> · {numbers.runs[wide]} agent runs · {plural(numbers.caught[wide], "problem")} caught by reviewers before {numbers.caught[wide] === 1 ? "it" : "they"} reached you</> : null}
        </p>
        {list.total === 0 && <div class="empty"><b>{range === "since" ? "Nothing finished since you left" : "Nothing finished in this time"}</b><p>The last 7 days are one click away.</p></div>}
        {byDay(list.rows).map(([day, rows]) => {
          const words = day ? dayWords(day, now) : { word: "No date", date: "" };
          return (
            <div class="day" data-day key={day}>
              <h3>{words.word} <span>{words.date}</span></h3>
              <div class="tb">
                {rows.map((row) => (
                  <a class="ev" data-done-item={row.id} key={row.id} href={`/story/${row.id}`}>
                    <span class="tick"><Icon name="check" size={12} /></span>
                    <span class="ev-t"><b data-done-title title={row.title}>{titleOf(row)}</b>{aboutOf(row) ? <p>{aboutOf(row)}</p> : null}</span>
                    <span class="n">#{row.id}</span><Icon name="right" size={14} />
                  </a>))}
              </div>
            </div>
          );
        })}
        {list.more === "loading" && <Waiting rows={2} />}
        {list.more === "failed" && <Failed more what="more stories" retry={list.showMore} />}
        {!list.more && list.total > list.rows.length && <button type="button" class="more" onClick={list.showMore}>Show more {list.total - list.rows.length}</button>}
      </>}
    </section>
  );
}
