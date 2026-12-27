// The earlier days of the Done section (docs/specs/board-hotfix.md, values 7 and 8): one row a day, one of them open in place. A day's
// line says what came in it (Names). Every text is a string of the page.
import { Group } from "../../shared/List.jsx";
import { plural } from "../../shared/words.js";
import { Opener } from "../../shared/Opener.jsx";
import { CutList } from "../../shared/Foot.jsx";
import { Closed, Names, Open, StoryRow } from "./Rows.jsx";
import { dayName } from "./words.js";

function Day({ day, open, onDay, lists, shown, toggle, more, failed, now, onLook }) {
  const name = dayName(day.day, now), left = day.left || 0, all = day.merged + left, count = all ? `${all} merged` : "none merged";
  const merged = `merged&day=${day.day}`, closed = `closed&day=${day.day}`, named = !open && day.what.length > 0;
  return <Opener as="div" class="done-day row-line" data-day={day.day} open={open} onOpen={onDay} sign={false} headClass="done-r done-fold done-day-head" headProps={{"data-of":"days"}} head={<>
      <Open open={open} onClick={onDay}><b>{name}</b></Open>
      <span class="done-names">
        <span class="done-day-count">{count}{left > 0 && <>, {left} of them <i class="wide">at the left</i><i class="slim">above</i></>}{named && ": "}</span>
        {named && <Names what={day.what} count={day.merged} />}
      </span>
    </>}>
    <CutList all rows={20} count={lists[merged]?.rows.length || 0} total={lists[merged]?.total || day.merged} more={failed ? undefined : () => more(merged)}>{lists[merged]?.rows.map((row) => <StoryRow key={row.id} kid row={row} now={now} onLook={onLook} of="open" />)}
    </CutList>
    {day.closed > 0 && <Closed quiet label={`${day.closed} closed without a change of their own`} count={day.closed} open={shown[closed]} toggle={toggle(closed)} list={lists[closed]} more={failed ? undefined : () => more(closed)} />}
  </Opener>;
}

export const Days = ({ rows, total, open, onDay, ...rest }) => <div data-done-group="earlier">
  <Group name="Earlier" count={plural(total, "day")}>
    {rows.map((day) => <Day key={day.day} day={day} open={open === day.day} onDay={onDay(day.day)} {...rest} />)}
  </Group>
</div>;
