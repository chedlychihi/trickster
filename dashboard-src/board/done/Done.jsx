// Done under the Board (docs/specs/new-dashboard.md, value 5; dash-7, dash-28): the finished stories by day in plain words, "since you left"
// as the first choice when the browser knows when the owner last looked, and one line of numbers: finished, agent runs, problems the
// reviewers caught (the server's `numbers`). Long lists draw their first stories and "Show more".
import { useState } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { dayWords, plural, startOfDay, titleOf } from "../../shared/words.js";
import { aboutOf } from "../data.js";

const DAY = 86400000, STEP = 30;
const RANGES = [["since", "Since you left"], ["7d", "7 days"], ["all", "All"]];

/** The finished stories of a range, newest first: [[day start, [row]]] */
export function listOf(rows, range, base, now) {
  const from = range === "since" ? base : range === "7d" ? now - 7 * DAY : 0;
  const days = new Map();
  for (const row of rows.filter((one) => Date.parse(one.doneAt) > from).sort((a, b) => Date.parse(b.doneAt) - Date.parse(a.doneAt))) {
    const day = startOfDay(Date.parse(row.doneAt));
    days.set(day, [...(days.get(day) || []), row]);
  }
  return [...days];
}

export function Done({ rows, total, numbers, base, range, onRange, now, doneRef }) {
  const [shown, setShown] = useState(STEP);
  const days = listOf(rows, range, base, now), count = days.reduce((sum, [, list]) => sum + list.length, 0);
  const wide = range === "since" ? (now - base <= DAY ? "today" : now - base <= 7 * DAY ? "days7" : "days30") : "days7";
  let left = shown;
  return (
    <section class="done" data-done ref={doneRef}>
      <div class="done-h">
        <h2>Done<span>{plural(total, "story", "stories")}</span></h2>
        <div class="seg" role="group" aria-label="Range">
          {RANGES.filter(([id]) => id !== "since" || base > 0).map(([id, label]) => <button key={id} type="button" data-done-range={id} aria-pressed={range === id} onClick={() => { onRange(id); setShown(STEP); }}>{label}</button>)}
        </div>
      </div>
      <p class="sum" data-done-sum>
        <b>{count} finished</b>{range !== "all" && numbers ? <> · {numbers.runs[wide]} agent runs · {plural(numbers.caught[wide], "problem")} caught by reviewers before {numbers.caught[wide] === 1 ? "it" : "they"} reached you</> : null}
      </p>
      {count === 0 && <div class="empty"><b>{range === "since" ? "Nothing finished since you left" : "Nothing finished in this time"}</b><p>The last 7 days are one click away.</p></div>}
      {days.map(([day, list]) => {
        const words = dayWords(day, now), part = list.slice(0, Math.max(0, left));
        left -= list.length;
        return part.length > 0 && (
          <div class="day" data-day key={day}>
            <h3>{words.word} <span>{words.date}</span></h3>
            <div class="tb">
              {part.map((row) => (
                <a class="ev" data-done-item={row.id} key={row.id} href={`/story/${row.id}`}>
                  <span class="tick"><Icon name="check" size={12} /></span>
                  <span class="ev-t"><b data-done-title title={row.title}>{titleOf(row)}</b>{aboutOf(row) ? <p>{aboutOf(row)}</p> : null}</span>
                  <span class="n">#{row.id}</span><Icon name="right" size={14} />
                </a>))}
            </div>
          </div>
        );
      })}
      {count > shown && <button type="button" class="more" onClick={() => setShown(shown + STEP)}>Show more {count - shown}</button>}
    </section>
  );
}
