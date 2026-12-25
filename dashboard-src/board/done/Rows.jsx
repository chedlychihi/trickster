// The rows of the Done section (docs/specs/board-hotfix.md, values 6 to 8): a finished story, the small fixes in one line and the closed
// ones. The story line is the shared one; every text is a string of the page.
import { Fragment } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Group } from "../Group.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { plural } from "../../shared/words.js";
import { move } from "../../shared/motion.js";
import { namesThatFit, timeWords } from "./words.js";

const OPENED = Date.now(), played = new Set();
/** The check mark of a finished story; one that finished while the page is open grows once (motion "Done") */
export function Tick({ id, at }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (id == null || played.has(id) || !(Date.parse(at) >= OPENED)) return;
    played.add(id);
    move(ref.current, "done");
  }, []);
  return <span ref={ref} class="x-m ok done-tick" role="img" aria-label="Done">✓</span>;
}
/** "PR 599", else "#12", and its time */
export const factsOf = (row, now) => [row.pr ? `PR ${row.pr}` : `#${row.id}`, row.at && timeWords(Date.parse(row.at), now)];

/** A finished story: its name over what it does, pull request over time. `kid`: a story of an open day, one line. `hour`: the time
 *  alone, under a day's name. `of`: what the footers count it as */
export function StoryRow({ row, now, onLook, kid, hour, of }) {
  const { pictures, recap } = row, own = recap?.what || row.short || row.title, gives = kid ? undefined : recap?.gives;
  const [pr, when] = factsOf(row, now);
  const time = row.at && (kid || hour ? timeWords(Date.parse(row.at), Date.parse(row.at)).slice(-5) : when);
  const look = () => onLook({ id: row.id, picture: 0, row: { id: row.id, title: row.title, short: row.short, stage: "done", finished: true, link: { pr: row.pr } } });
  const word = pictures > 0 && <button type="button" class="done-pics" data-done-pictures onClick={look}>{plural(pictures, "picture")}</button>;
  return (
    <div class={kid ? "done-r done-kid" : "done-r done-row"} data-done-card={row.id} data-of={of}>
      <StoryLine id={row.id} title={own} full={recap?.what || row.title} lead={<Tick id={row.id} at={row.at} />} facts={[gives]} tip={gives}
        end={<span class="done-end"><span>{word}{word && " · "}{pr}{kid && time && ` · ${time}`}</span>{!kid && <span>{time}</span>}</span>} />
    </div>
  );
}

/** "a · b, and 14 more": as many of the first names as fit whole, the first one cut if it must be; without a layout all of them */
export function Names({ what, count, title }) {
  const box = useRef(null), [shown, setShown] = useState(what.length);
  const words = what.map((one) => one.text.replace(/(?<!\.)\.$/, "")); // joined: no full stop before "·" or ", and"; the tooltips keep it
  const fit = () => {
    const el = box.current;
    if (!el?.clientWidth) return;
    const style = getComputedStyle(el), pen = document.createElement("canvas").getContext("2d");
    pen.font = `${style.fontSize} ${style.fontFamily}`;
    setShown(Math.max(1, namesThatFit(words, (names) => pen.measureText(`${names.join(" · ")}, and ${count - names.length} more`).width + 2 <= el.clientWidth)));
  };
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [what]);
  const rest = count - shown;
  return <span class="done-list" title={title} ref={box}>
    {what.slice(0, shown).map((one, at) => <Fragment key={one.id ?? at}>{at > 0 && <i> · </i>}{one.id ? <a href={`/story/${one.id}`} title={one.text}>{words[at]}</a> : <span>{words[at]}</span>}</Fragment>)}
    {rest > 0 && <span>, and {rest} more</span>}
  </span>;
}

export const Open = ({ open, onClick, children }) => (
  <button type="button" class="done-open" data-done-open aria-expanded={Boolean(open)} onClick={onClick}><Icon name="right" size={14} />{children}</button>
);
/** The rest of an opened list */
export const Rest = ({ list, more, word, of }) => list && list.total > list.rows.length
  ? <div class="done-r done-fold done-rest" data-of={of} data-count={list.total - list.rows.length}><button type="button" class="done-open" data-done-rest onClick={more}><Icon name="right" size={14} />{list.total - list.rows.length} more {word}</button></div> : null;

/** "7 small fixes" with its two newest names; opened, each with its row */
export function Fixes({ count, names, open, toggle, list, more, now, onLook }) {
  return <>
    <div class="done-r done-fold" data-of="fixed" data-count={open ? 0 : count}>
      <Open open={open} onClick={toggle}>{count} small {count === 1 ? "fix" : "fixes"}</Open>
      {!open && <span class="done-names"><Names title={names.join(" · ")} what={names.map((text) => ({ text }))} count={count} /></span>}
    </div>
    {open && list?.rows.map((row) => <StoryRow key={row.id} row={row} now={now} onLook={onLook} of="fixed" />)}
    {open && <Rest list={list} more={more} word="fixes" of="fixed" />}
  </>;
}

/** One line that opens; opened, where each closed one went or its reason */
export function Closed({ label, count, open, toggle, list, more, of, quiet, grouped }) {
  const body = <>
    <div class={quiet ? "done-r done-fold done-rest" : "done-r done-fold"} data-of={of} data-count={open ? 0 : count}><Open open={open} onClick={toggle}>{label}</Open></div>
    {open && list?.rows.map((row) => (
      <div class="done-r done-row done-shut" key={row.id} data-of={of}>
        <StoryLine id={row.id} title={row.short || row.title} full={row.title} lead={<span class="done-tick" />} facts={[row.why]} tip={row.why} />
      </div>))}
    {open && <Rest list={list} more={more} word="closed" of={of} />}
  </>;
  return <div class="done-closed" data-done-group="closed">{grouped ? <Group name="Closed" count={count}>{body}</Group> : body}</div>;
}
