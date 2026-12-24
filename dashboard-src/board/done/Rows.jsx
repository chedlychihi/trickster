// The rows of the Done section (docs/specs/done-section-look.md, part 3): a finished story, the small fixes in one line and the closed
// ones. The story line is the shared one; every text is a string of the page.
import { Fragment } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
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

/** A finished story; with a recap line what it is and what it does for you, else its own title on one line */
export function StoryRow({ row, now, onLook, brief }) {
  const recap = brief ? undefined : row.recap, { pictures } = row, own = row.recap?.what || row.short || row.title;
  const [pr, when] = factsOf(row, now);
  const look = () => onLook({ id: row.id, picture: 0, row: { id: row.id, title: row.title, short: row.short, stage: "done", finished: true, link: { pr: row.pr } } });
  // Space on the focused row; an open Quick look keeps its own Space
  const space = (event) => {
    if (!pictures || event.key !== " " || event.target.closest?.("button") || document.querySelector("[data-look]")) return;
    event.preventDefault();
    look();
  };
  const word = pictures > 0 && <button type="button" class="done-pics" data-done-pictures onClick={look}>{plural(pictures, "picture")}</button>;
  return (
    <div class={recap ? "done-r done-row" : "done-r done-one"} data-done-card={row.id} onKeyDown={space}>
      <StoryLine id={row.id} title={recap ? recap.what : own} full={recap ? recap.what : row.recap?.what || row.title} lead={<Tick id={row.id} at={row.at} />}
        facts={[<span>{pr}</span>, brief && row.at ? timeWords(Date.parse(row.at), Date.parse(row.at)).slice(-5) : when && <span>{when}</span>, word]} end={recap && <span class="done-gives" title={recap.gives}>{recap.gives}</span>} />
    </div>
  );
}

/** "a · b, and 14 more": as many of the first names as fit whole; without a layout all of them */
export function Names({ what, count, class: cls, title }) {
  const box = useRef(null), [shown, setShown] = useState(what.length);
  const words = what.map((one) => one.text.replace(/(?<!\.)\.$/, "")); // joined: no full stop before "·" or ", and"; the tooltips keep it
  const fit = () => {
    const el = box.current;
    if (!el?.clientWidth) return;
    const style = getComputedStyle(el), pen = document.createElement("canvas").getContext("2d");
    pen.font = `${style.fontSize} ${style.fontFamily}`;
    const stacked = style.whiteSpace === "normal"; // a narrow section: each name on its own line
    setShown(namesThatFit(words, (names) => stacked || pen.measureText(`${names.join(" · ")}, and ${count - names.length} more`).width + 2 <= el.clientWidth));
  };
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [what]);
  const rest = count - shown;
  return <span class={cls} title={title} ref={box}>
    {what.slice(0, shown).map((one, at) => <Fragment key={one.id ?? at}>{at > 0 && <i> · </i>}{one.id ? <a href={`/story/${one.id}`} title={one.text}>{words[at]}</a> : <span>{words[at]}</span>}</Fragment>)}
    {shown > 0 && rest > 0 && <><i>, </i>and {rest} more</>}
  </span>;
}

export const Open = ({ open, onClick, children }) => (
  <button type="button" class="done-open" data-done-open aria-expanded={Boolean(open)} onClick={onClick}><Icon name="right" size={14} />{children}</button>
);
/** The rest of an opened list */
export const Rest = ({ list, more, word }) => list && list.total > list.rows.length
  ? <div class="done-r done-rest" data-count={list.total - list.rows.length}><button type="button" class="done-open" data-done-rest onClick={more}><Icon name="right" size={14} />{list.total - list.rows.length} more {word}</button></div> : null;

/** "7 small fixes" with its two newest names; opened, each with its row */
export function Fixes({ count, names, open, toggle, list, more, now, onLook }) {
  return <>
    <div class="done-r done-fold" data-count={open ? 0 : count}>
      <Open open={open} onClick={toggle}>{count} small {count === 1 ? "fix" : "fixes"}</Open>
      {!open && <Names class="done-names" title={names.join(" · ")} what={names.map((text) => ({ text }))} count={count} />}
    </div>
    {open && list?.rows.map((row) => <StoryRow key={row.id} row={row} now={now} onLook={onLook} />)}
    {open && <Rest list={list} more={more} word="fixes" />}
  </>;
}

/** A number only; opened, where each went or its reason */
export function Closed({ count, open, toggle, list, more }) {
  return <div class="done-closed" data-done-group="closed">
    <div class="done-r done-fold" data-count={open ? 0 : count}><Open open={open} onClick={toggle}>{count} closed without a change of their own</Open></div>
    {open && list?.rows.map((row) => (
      <div class="done-r done-shut" key={row.id}>
        <StoryLine id={row.id} title={row.short || row.title} full={row.title} end={<span class="done-why" title={row.why}>{row.why}</span>} />
      </div>))}
    {open && <Rest list={list} more={more} word="closed" />}
  </div>;
}
