// The earlier days of the Done section (docs/specs/board-hotfix.md, values 7 and 8): one row a day, one of them open in place. A day's
// line says what came in it (Names). Every text is a string of the page.
import { Group } from "../Group.jsx";
import { plural } from "../../shared/words.js";
import { useOpen } from "../../shared/motion.js";
import { Closed, Names, Open, Rest, StoryRow } from "./Rows.jsx";
import { dayName } from "./words.js";

function Day({ day, open, onDay, lists, shown, toggle, more, now, onLook }) {
  const name = dayName(day.day, now), left = day.left || 0, all = day.merged + left, count = all ? `${all} merged` : "none merged";
  const merged = `merged&day=${day.day}`, closed = `closed&day=${day.day}`, named = !open && day.what.length > 0;
  const rest = day.day === "none" ? "with no date" : `on ${name.split(" ")[0]}`;
  const box = useOpen(open ? `${lists[merged]?.rows.length}:${lists[closed]?.rows.length}:${Boolean(shown[closed])}` : "closed"); // its rows slide open (#1316)
  return <div class="done-day row-line" ref={box} data-day={day.day} data-open={open ? "" : undefined}>
    <div class="done-r done-fold done-day-head" data-of="days">
      <Open open={open} onClick={onDay}><b>{name}</b></Open>
      <span class="done-names">
        <span class="done-day-count">{count}{left > 0 && <>, {left} of them <i class="wide">at the left</i><i class="slim">above</i></>}{named && ": "}</span>
        {named && <Names what={day.what} count={day.merged} />}
      </span>
    </div>
    {open && lists[merged]?.rows.map((row) => <StoryRow key={row.id} kid row={row} now={now} onLook={onLook} of="open" />)}
    {open && <Rest list={lists[merged]} more={() => more(merged)} word={rest} of="open" />}
    {open && day.closed > 0 && <Closed quiet label={`${day.closed} closed without a change of their own`} count={day.closed} open={shown[closed]} toggle={toggle(closed)} list={lists[closed]} more={() => more(closed)} />}
  </div>;
}

export const Days = ({ rows, total, open, onDay, ...rest }) => <div data-done-group="earlier">
  <Group name="Earlier" count={plural(total, "day")}>
    {rows.map((day) => <Day key={day.day} day={day} open={open === day.day} onDay={onDay(day.day)} {...rest} />)}
  </Group>
</div>;
